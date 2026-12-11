// O motor do desenho: pixel art isométrica, sem imagem nenhuma. Cada peça é um sólido simples e o motor acha, ponto a
// ponto, o que fica na frente. No fim, passa o contorno escuro e o brilho das quinas.
//
// Medidas em "u": x cresce para a direita e para baixo na tela, y para a esquerda e para baixo, z para cima.
// Um ponto (x, y, z) aparece em (ox + x - y, oy + (x + y) / 2 - z). Um quadrado do piso tem 16 u, ou 32 x 16 pontos.
(function (root) {
  const junta = (r, g, b) => (255 << 24 | b << 16 | g << 8 | r) >>> 0;
  const lidas = new Map();
  function cor(v) {
    if (typeof v === 'number') return v;
    let c = lidas.get(v);
    if (c === undefined) { const n = parseInt(v.slice(1), 16); lidas.set(v, c = junta(n >> 16, n >> 8 & 255, n & 255)); }
    return c;
  }
  // k < 1 escurece, puxando para o roxo; k > 1 clareia, puxando para o creme.
  function tom(v, k) {
    const c = cor(v); let r = c & 255, g = c >> 8 & 255, b = c >> 16 & 255;
    if (k < 1) { r *= k; g *= k * 0.97; b = Math.min(255, b * k * 1.07); }
    else { const m = Math.min(1, k - 1); r += (255 - r) * m; g += (252 - g) * m; b += (238 - b) * m; }
    return junta(r, g, b);
  }
  const mistura = (a, b, k) => { a = cor(a); b = cor(b); const m = s => (a >> s & 255) + ((b >> s & 255) - (a >> s & 255)) * k; return junta(m(0), m(8), m(16)); };
  // Sorteio que dá sempre o mesmo resultado para o mesmo número: o escritório não muda a cada pintura.
  const sorte = n => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

  /* ---------- figuras planas ---------- */
  // linhas: um caractere por ponto; ponto ou espaço é transparente. paleta: { letra: cor }
  function figura(linhas, paleta) {
    const l = Math.max(...linhas.map(x => x.length)), a = linhas.length, px = new Uint32Array(l * a);
    linhas.forEach((linha, y) => { for (let x = 0; x < linha.length; x++) { const c = paleta[linha[x]]; if (c !== undefined) px[y * l + x] = cor(c); } });
    return { l, a, px };
  }
  const espelho = f => { const px = new Uint32Array(f.l * f.a); for (let y = 0; y < f.a; y++) for (let x = 0; x < f.l; x++) px[y * f.l + x] = f.px[y * f.l + f.l - 1 - x]; return { ...f, px }; };
  // Folhas de planta: cada uma é [x, y, comprimento, largura, ângulo em graus, cor, formato]. As do fim ficam na frente.
  function folhagem(l, a, folhas) {
    const px = new Uint32Array(l * a);
    for (const [cx, cy, comp, larg, graus, tinta, ponta] of folhas) {
      const r = graus * Math.PI / 180, co = Math.cos(r), se = Math.sin(r), escuro = tom(tinta, 0.36), claro = tom(tinta, 1.28);
      const dentro = (u, v, f) => ponta ? Math.abs(u) < comp + f && Math.abs(v) < larg * (1 - (u / (comp + f)) ** 2) + f * 0.8 : (u / (comp + f)) ** 2 + (v / (larg + f)) ** 2 < 1;
      for (let y = 0; y < a; y++) for (let x = 0; x < l; x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy, u = dx * co + dy * se, v = -dx * se + dy * co;
        if (dentro(u, v, 0)) px[y * l + x] = Math.abs(v) < 0.55 && u < comp * 0.6 ? tom(tinta, 0.72) : v * (co >= 0 ? 1 : -1) < 0 ? claro : cor(tinta);
        else if (dentro(u, v, 1)) px[y * l + x] = escuro;
      }
    }
    return { l, a, px };
  }

  /* ---------- a tela ---------- */
  const TOPO = 1, ESQ = 2, DIR = 3; // a face de cima, a que olha para y e a que olha para x
  class Tela {
    constructor(l, a, ox, oy) {
      Object.assign(this, { l, a, ox, oy, g: 0, n: 0, contornos: [0] });
      const t = l * a;
      this.px = new Uint32Array(t);               // cor
      this.t = new Float32Array(t).fill(-1e6);    // altura do que está visível: no mesmo ponto, o mais alto é o da frente
      this.grupo = new Uint16Array(t);            // a qual objeto o ponto pertence
      this.peca = new Uint16Array(t);
      this.face = new Uint8Array(t);
      this.luz = new Uint8Array(t);               // 1: brilha no escuro
    }
    // Uma cópia independente, para desenhar por cima sem refazer o que já está pronto.
    copia() {
      const c = Object.assign(Object.create(Tela.prototype), this);
      for (const k of ['px', 't', 'grupo', 'peca', 'face', 'luz', 'contornos']) c[k] = this[k].slice();
      return c;
    }
    // Começa um objeto. contorno: 2 contorna contra tudo, 1 só contra o terreno, 0 não contorna, -1 é o próprio terreno.
    objeto(contorno = 2) { this.contornos[++this.g] = contorno; return this.g; }
    varre(x0, y0, x1, y1, faz) {
      x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(this.l - 1, Math.ceil(x1)); y1 = Math.min(this.a - 1, Math.ceil(y1));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const X = x + 0.5 - this.ox, Y = y + 0.5 - this.oy; faz(y * this.l + x, Y + X / 2, Y - X / 2, x, y); }
    }
    poe(i, t, c, face, luz) {
      if (t < this.t[i] - 1e-3) return;
      this.px[i] = c; this.t[i] = t; this.grupo[i] = this.g; this.peca[i] = this.n; this.face[i] = face; this.luz[i] = luz ? 1 : 0;
    }
    // Bloco. op.tex(face, a, b) troca a cor de um ponto da face (null deixa transparente); op.luz faz brilhar.
    caixa(x, y, z, l, p, a, tinta, op = {}) {
      this.n++;
      const { tex, luz } = op, cores = [0, tom(tinta, op.topo ?? 1.22), cor(tinta), tom(tinta, op.lado ?? 0.8)], X1 = x + l, Y1 = y + p, Z1 = z + a;
      this.varre(this.ox + x - Y1, this.oy + (x + y) / 2 - Z1, this.ox + X1 - y, this.oy + (X1 + Y1) / 2 - z, (i, bx, by) => {
        const tx = X1 - bx, ty = Y1 - by, t = Math.min(tx, ty, Z1);
        if (t < Math.max(x - bx, y - by, z) - 1e-6) return;
        const face = t === Z1 ? TOPO : t === ty ? ESQ : DIR;
        let c = cores[face], a = 0, b = 0;
        if (tex || typeof luz === 'function') { a = Math.floor(face === DIR ? by + t - y : bx + t - x); b = Math.floor(face === TOPO ? by + t - y : t - z); }
        if (tex) {
          const m = tex(face, a, b);
          if (m === null) return;
          if (m !== undefined) c = face === DIR && !op.reto ? tom(m, 0.86) : cor(m);
        }
        this.poe(i, t, c, face, typeof luz === 'function' ? luz(face, a, b) : luz);
      });
      return this;
    }
    cilindro(cx, cy, z, r, a, tinta, op = {}) {
      this.n++;
      const r2 = op.r2 ?? r, R = Math.max(r, r2), topo = tom(op.tampa ?? tinta, op.tampa ? 1 : 1.22), lados = [1.12, 1, 0.88, 0.74].map(k => tom(tinta, k));
      this.varre(this.ox + cx - cy - R * 1.5, this.oy + (cx + cy) / 2 - z - a - R, this.ox + cx - cy + R * 1.5, this.oy + (cx + cy) / 2 - z + R, (i, bx, by) => {
        const ux = bx - cx, uy = by - cy;
        // com a boca mais larga que o pé, desce de ponto em ponto até achar a parede
        for (let t = z + a; t >= z; t -= 0.5) {
          const raio = r + (r2 - r) * (t - z) / a, dx = ux + t, dy = uy + t;
          if (dx * dx + dy * dy > raio * raio) continue;
          if (t === z + a) return this.poe(i, t, op.furo && Math.hypot(dx, dy) < raio - 1.4 ? cor(op.furo) : topo, TOPO, op.luz);
          const k = (dx - dy) / raio;
          return this.poe(i, t, lados[k < -0.75 ? 0 : k < 0.35 ? 1 : k < 1 ? 2 : 3], ESQ, op.luz);
        }
      });
      return this;
    }
    bola(cx, cy, cz, rx, ry, rz, tinta, op = {}) {
      this.n++;
      const tons = [1.3, 1.1, 1, 0.86, 0.7].map(k => tom(tinta, k)), q = v => v * v;
      this.varre(this.ox + cx - cy - rx - ry, this.oy + (cx + cy) / 2 - cz - rz - (rx + ry) / 2, this.ox + cx - cy + rx + ry, this.oy + (cx + cy) / 2 - cz + rz + (rx + ry) / 2, (i, bx, by) => {
        const ux = bx - cx, uy = by - cy, A = 1 / q(rx) + 1 / q(ry) + 1 / q(rz), B = 2 * (ux / q(rx) + uy / q(ry) - cz / q(rz)), C = q(ux / rx) + q(uy / ry) + q(cz / rz) - 1, D = B * B - 4 * A * C;
        if (D < 0) return;
        const t = (-B + Math.sqrt(D)) / (2 * A); if (t < (op.chao ?? -1e9)) return;
        let nx = (ux + t) / q(rx), ny = (uy + t) / q(ry), nz = (t - cz) / q(rz); const m = Math.hypot(nx, ny, nz);
        const k = (nz * 0.8 + ny * 0.25 - nx * 0.45) / m;
        this.poe(i, t, tons[k > 0.72 ? 0 : k > 0.45 ? 1 : k > 0.1 ? 2 : k > -0.25 ? 3 : 4], TOPO, op.luz);
      });
      return this;
    }
    // Figura plana em pé no ponto (x, y, z), centrada.
    placa(f, x, y, z, op = {}) {
      this.n++;
      const x0 = Math.round(this.ox + x - y - f.l / 2), base = this.oy + (x + y) / 2, y0 = Math.round(base - z - f.a);
      for (let j = 0; j < f.a; j++) for (let i = 0; i < f.l; i++) {
        const c = f.px[j * f.l + i], X = x0 + i, Y = y0 + j;
        if (c && X >= 0 && Y >= 0 && X < this.l && Y < this.a) this.poe(Y * this.l + X, base - Y - 0.5 + (op.frente ?? 0), c, ESQ, op.luz);
      }
      return this;
    }
    // Pinta sobre o chão já desenhado. f(x, y, cor atual) devolve a cor nova.
    tapete(piso, x, y, l, p, f) {
      this.varre(this.ox + x - y - p, this.oy + (x + y) / 2, this.ox + x + l - y, this.oy + (x + y + l + p) / 2, (i, bx, by) => {
        if (this.grupo[i] !== piso || this.face[i] !== TOPO || bx < x || by < y || bx >= x + l || by >= y + p) return;
        const c = f(bx - x, by - y, this.px[i]); if (c !== undefined && c !== null) this.px[i] = cor(c);
      });
    }
    // Contornos, quinas e a luz da noite. Só depois que todos os objetos estão no lugar.
    fecha(noite) {
      const { l, a, px, t, grupo, peca, face, contornos } = this, sai = new Uint32Array(px);
      const fundura = i => t[i] < -1e5 ? -1e6 : 2 * Math.floor(i / l) + 3 * t[i];
      for (let i = 0; i < px.length; i++) {
        const g = grupo[i], modo = contornos[g]; if (!g || modo < 1) continue;
        const x = i % l, d = fundura(i);
        const viz = [x > 0 ? i - 1 : -1, x < l - 1 ? i + 1 : -1, i - l, i + l < px.length ? i + l : -1];
        let borda = false, dobra = false;
        for (const v of viz) {
          const gv = v < 0 ? 0 : grupo[v];
          if (gv !== g) { if (!gv || contornos[gv] < 0 || (modo === 2 && (contornos[gv] < 2 || fundura(v) < d))) borda = true; }
          else if (modo === 2 && peca[v] !== peca[i] && d - fundura(v) > 5) dobra = true;
        }
        if (borda) sai[i] = tom(px[i], 0.3);
        else if (dobra) sai[i] = tom(px[i], 0.66);
        else if (modo === 2 && face[i] === TOPO && viz[3] >= 0 && grupo[viz[3]] === g && peca[viz[3]] === peca[i] && face[viz[3]] !== TOPO) sai[i] = tom(px[i], 1.25);
      }
      if (noite) for (let i = 0; i < sai.length; i++) if (sai[i] && !this.luz[i]) { const c = sai[i]; sai[i] = junta((c & 255) * 0.56, (c >> 8 & 255) * 0.57, Math.min(255, (c >> 16 & 255) * 0.7 + 10)); }
      this.pronta = sai;
      return this;
    }
  }

  // Cola uma figura na cena pronta. t: altura no ponto da base (para passar por trás dos móveis); sem t, fica por cima.
  function cola(saida, tela, f, x, y, base) {
    for (let j = 0; j < f.a; j++) {
      const Y = y + j; if (Y < 0 || Y >= tela.a) continue;
      for (let i = 0; i < f.l; i++) {
        const c = f.px[j * f.l + i], X = x + i; if (!c || X < 0 || X >= tela.l) continue;
        const k = Y * tela.l + X; if (base === undefined || base - Y - 0.5 >= tela.t[k] - 1e-3) saida[k] = c;
      }
    }
  }

  root.Pixel = { Tela, TOPO, ESQ, DIR, cor, tom, mistura, sorte, figura, espelho, folhagem, cola };
})(globalThis);
