// O bairro em volta do escritório: grama, rua, lago, casas, árvores e os carros que passam.
// Aqui z = Z é o nível da rua; o piso do escritório fica em z = 0.
(function (root) {
  const { Tela, TOPO, ESQ, DIR, cor, tom, mistura, sorte, cola } = root.Pixel;
  const Z = -10, RUA = [200, 252], LAGO = { x: 274, y: 60, rx: 42, ry: 54 }, PORTA = [112, 134];
  // Cada tema tem a sua estação do ano.
  const ESTACAO = {
    classico: { grama: '#93CF66', copas: ['#4FA34B', '#63B356', '#3F9150'], flores: ['#FFFFFF', '#FFD35C', '#F59BC0'] },
    verde: { grama: '#82C860', copas: ['#3F9145', '#57A64F', '#2F8048'], flores: ['#FFFFFF', '#FFE27A'] },
    rosa: { grama: '#A5D37F', copas: ['#F59BC0', '#F9B9D3', '#EB82B0'], flores: ['#FFFFFF', '#F7B5D0', '#EB82B0'] },
    laranja: { grama: '#C9C267', copas: ['#E8892F', '#D9602B', '#F0B13A'], flores: ['#FFFFFF', '#F0B13A', '#D9602B'] }
  };
  ESTACAO.noite = ESTACAO.classico;
  const resto = (a, n) => ((a % n) + n) % n;
  const noLago = (x, y) => { const dx = (x - LAGO.x) / LAGO.rx, dy = (y - LAGO.y) / LAGO.ry; return dx * dx + dy * dy + 0.07 * Math.sin(Math.atan2(dy, dx) * 5); };

  /* ---------- o chão ---------- */
  function terreno(T, est) {
    const t = (c, ks) => ks.map(k => tom(c, k));
    const grama = t(est.grama, [1, 1.1, 0.88, 0.94]), calcada = t('#DAD5CA', [1, 0.86, 1.2, 0.72]), asfalto = t('#757C8C', [1, 0.95, 1.06]), agua = t('#58BEE6', [1, 1.35, 0.86, 1.7]), pedra = t('#A9AFBA', [1, 1.25, 0.82, 0.6]), trilha = t('#DDC79B', [1, 0.88, 1.15]), amarela = cor('#FFE08A'), branca = cor('#F3F1EC'), flores = est.flores.map(cor);
    const pinta = (x, y, i) => {
      if (y > RUA[0] - 10 && y < RUA[1] + 10) {
        if (y < RUA[0] || y > RUA[1]) return y < RUA[0] && y > RUA[0] - 2 || y > RUA[1] && y < RUA[1] + 2 ? calcada[3] : calcada[resto(x, 18) < 1 ? 1 : 0];
        if (x > 72 && x < 98 && y > RUA[0] + 3 && y < RUA[1] - 3) return resto(y, 8) < 4.5 ? branca : asfalto[0];
        if (Math.abs(y - (RUA[0] + RUA[1]) / 2) < 1 && resto(x, 22) < 12) return amarela;
        return asfalto[sorte(Math.floor(x / 2) * 3.7 + Math.floor(y / 2) * 91.3) < 0.1 ? 1 : 0];
      }
      if (x > -22 && x < 193 && y > -22 && y < 161 || x > 76 && x < 94 && y >= 161 && y <= RUA[0] - 10) return x < -20 || x > 191 || y < -20 || (y > 159 && y < 161 && !(x > 77 && x < 93)) ? calcada[1] : calcada[resto(x, 18) < 1 || resto(y, 18) < 1 ? 1 : sorte(Math.floor(x / 18) * 7 + Math.floor(y / 18) * 31) < 0.25 ? 2 : 0];
      if (x <= -22 && y > PORTA[0] + 2 && y < PORTA[1] - 2) { const n = sorte(Math.floor(x / 7) * 5 + Math.floor((y + Math.floor(x / 7) % 2 * 4) / 8) * 17); return resto(x, 7) < 1 ? trilha[1] : trilha[n < 0.3 ? 2 : 0]; }
      const d = noLago(x, y);
      if (d < 1) { T.agua.push(i); return d > 0.86 ? agua[1] : Math.sin(x * 0.21 + y * 0.34 + Math.sin(x * 0.1) * 2) > 0.94 ? agua[1] : d < 0.35 ? agua[2] : agua[0]; }
      if (d < 1.26) { const n = Math.floor(Math.atan2((y - LAGO.y) / LAGO.ry, (x - LAGO.x) / LAGO.rx) * 9), f = resto(Math.atan2((y - LAGO.y) / LAGO.ry, (x - LAGO.x) / LAGO.rx) * 9, 1); return f < 0.1 || d > 1.21 ? pedra[3] : pedra[[0, 1, 2][Math.floor(sorte(n + 40) * 3)]]; }
      const n = sorte(Math.floor(x / 3) * 13.7 + Math.floor(y / 3) * 71.3);
      if (n < 0.028) return grama[2];
      if (n > 0.994 && resto(x, 3) < 2 && resto(y, 3) < 2) return flores[Math.floor(sorte(n * 999) * flores.length)];
      return grama[(Math.floor(x / 32) + Math.floor(y / 32)) & 1];
    };
    T.agua = []; T.chao = T.objeto(-1);
    T.varre(0, 0, T.l, T.a, (i, bx, by) => T.poe(i, Z, pinta(bx - Z * -1, by - Z * -1, i), TOPO));
  }
  // Escurece (ou ilumina) um redondo no chão.
  function mancha(T, x, y, rx, ry, f, luz) {
    const [X, Y] = [T.ox + x - y, T.oy + (x + y) / 2 - Z], r = Math.max(rx, ry) * 1.5;
    T.varre(X - r, Y - r, X + r, Y + r, (i, bx, by) => {
      const d = ((bx + Z - x) / rx) ** 2 + ((by + Z - y) / ry) ** 2;
      if (d < 1 && T.t[i] === Z && T.contornos[T.grupo[i]] < 0) { T.px[i] = f(T.px[i], d); if (luz) T.luz[i] = 1; }
    });
  }
  const sombra = (T, x, y, r) => mancha(T, x + r * 0.35, y - r * 0.2, r, r, c => tom(c, 0.8));

  /* ---------- o que fica no bairro ---------- */
  function arvore(T, x, y, c, k = 1) {
    sombra(T, x, y, 11 * k); T.objeto();
    T.cilindro(x, y, Z, 2.2, 14 * k, '#8A5A34').bola(x, y, Z + 24 * k, 10 * k, 10 * k, 11 * k, c).bola(x - 5 * k, y + 5 * k, Z + 18 * k, 7 * k, 7 * k, 7 * k, c).bola(x + 6 * k, y - 4 * k, Z + 19 * k, 7 * k, 7 * k, 6.5 * k, c);
  }
  function pinheiro(T, x, y, c, k = 1) {
    sombra(T, x, y, 10 * k); T.objeto(); const e = tom(c, 0.86);
    T.cilindro(x, y, Z, 2, 8, '#7B4A20').cilindro(x, y, Z + 7, 9 * k, 14 * k, e, { r2: 3 }).cilindro(x, y, Z + 7 + 10 * k, 7.5 * k, 13 * k, e, { r2: 2 }).cilindro(x, y, Z + 7 + 20 * k, 5.5 * k, 13 * k, e, { r2: 0.4 });
  }
  const moita = (T, x, y, c) => { sombra(T, x, y, 7); T.objeto(); T.bola(x, y, Z + 3, 7, 7, 6, c, { chao: Z }).bola(x + 4, y + 5, Z + 2, 5, 5, 4.6, c, { chao: Z }); };
  const pedra = (T, x, y) => { sombra(T, x, y, 5); T.objeto(); T.bola(x, y, Z + 1, 5, 4, 4, '#A9AFBA', { chao: Z }); };
  function flores(T, x, y, cores) { for (let i = 0; i < 5; i++) { const a = x + sorte(x + i) * 14 - 7, b = y + sorte(y + i * 3) * 14 - 7; T.objeto(0); T.caixa(a, b, Z, 1, 1, 3, '#4FA34B').bola(a + 0.5, b + 0.5, Z + 4, 1.8, 1.8, 1.6, cores[i % cores.length]); } }
  function casa(T, x, y, l, p, h, c, telha, noite) {
    mancha(T, x + l / 2 + 6, y + p / 2 - 4, l * 0.75, p * 0.75, k => tom(k, 0.8)); T.objeto();
    const vidro = (a, b, n) => { const i = resto(a - 5, 14), j = b - 9; return i < 8 && j >= 0 && j < 10 && a > 4 && a < n - 6 ? (i === 0 || i === 7 || j === 0 || j === 9 || i === 4 ? '#FFFFFF' : noite ? '#FFDB7A' : '#9FD8F7') : undefined; };
    T.caixa(x, y, Z, l, p, h, c, { tex: (f, a, b) => f === TOPO ? undefined : b < 2 ? tom(c, 0.75) : f === ESQ && a > l / 2 - 5 && a < l / 2 + 4 && b < 16 ? (a === Math.floor(l / 2) + 2 && b === 8 ? '#FFD35C' : '#8C5528') : f === ESQ && a > l / 2 - 8 && a < l / 2 + 7 ? undefined : vidro(a, b, f === ESQ ? l : p), luz: noite ? (f, a, b) => f !== TOPO && vidro(a, b, f === ESQ ? l : p) === '#FFDB7A' && !(f === ESQ && a > l / 2 - 8 && a < l / 2 + 7) : undefined });
    const passos = Math.floor(l / 2) + 3, inclina = 0.72;
    for (let k = 0; k < passos; k++) T.caixa(x - 3 + k, y - 3, Z + h + k * inclina, l + 6 - 2 * k, p + 6, inclina, telha, { reto: true, tex: (f, a, b) => f === ESQ ? (k < 2 || a < 2 || a > l + 3 - 2 * k ? tom(telha, 0.7) : c) : (f === TOPO ? b : a) % 8 === 0 ? tom(telha, 0.84) : k % 4 === 0 ? tom(telha, 0.92) : telha });
    T.objeto(); T.caixa(x + l * 0.62, y + 8, Z + h + 8, 7, 7, 18, '#B86A4A').caixa(x + l * 0.62 - 1, y + 7, Z + h + 26, 9, 9, 2, '#E8E0D2');
  }
  function predio(T, x, y, l, p, h, c, noite) {
    mancha(T, x + l / 2 + 8, y + p / 2 - 6, l * 0.8, p * 0.8, k => tom(k, 0.8)); T.objeto();
    const jan = (a, b, n) => a > 3 && a < n - 4 && b > 14 && b < h - 5 && resto(a - 4, 9) < 6 && resto(b - 15, 11) < 7;
    const acesa = (a, b) => sorte(Math.floor((a - 4) / 9) * 7.1 + Math.floor((b - 15) / 11) * 31.7 + x) < 0.5;
    T.caixa(x, y, Z, l, p, h, c, { tex: (f, a, b) => { const n = f === ESQ ? l : p; if (f === TOPO) return a < 2 || b < 2 || a > l - 3 || b > p - 3 ? tom(c, 1.3) : tom(c, 0.9); if (b < 12) return b > 10 ? tom(c, 0.7) : a % 12 < 9 && b > 1 ? (noite ? '#FFDB7A' : '#BFE4FA') : tom(c, 0.75); if (jan(a, b, n)) return noite ? (acesa(a, b) ? '#FFDB7A' : '#2A3658') : resto(a - 4, 9) + resto(b - 15, 11) < 4 ? '#E2F4FF' : '#8CC8F0'; }, luz: noite ? (f, a, b) => f !== TOPO && (b < 11 && b > 1 || jan(a, b, f === ESQ ? l : p) && acesa(a, b)) : undefined });
    T.objeto(); T.caixa(x + l * 0.25, y + p * 0.25, Z + h, 12, 10, 8, '#C3CBD6').caixa(x + l * 0.7, y + p * 0.6, Z + h, 1, 1, 16, '#E2574C');
  }
  function poste(T, x, y, noite) {
    if (noite) mancha(T, x, y, 30, 30, (c, d) => mistura(tom(c, d < 0.35 ? 0.8 : 0.66), '#FFC56B', d < 0.35 ? 0.26 : 0.1), true); else sombra(T, x, y, 4);
    T.objeto(); T.caixa(x - 1, y - 1, Z, 2, 2, 30, '#3A4356').caixa(x - 2, y - 2, Z, 4, 4, 3, '#3A4356').bola(x, y, Z + 33, 3.6, 3.6, 4, '#FFF0B8', { luz: true });
  }
  function cerca(T, x, y, n, emX) { // n estacas, ao longo de x ou de y
    T.objeto();
    if (emX) T.caixa(x, y + 0.5, Z + 4, n * 7, 1, 2, '#FFFFFF').caixa(x, y + 0.5, Z + 9, n * 7, 1, 2, '#FFFFFF'); else T.caixa(x + 0.5, y, Z + 4, 1, n * 7, 2, '#FFFFFF').caixa(x + 0.5, y, Z + 9, 1, n * 7, 2, '#FFFFFF');
    for (let i = 0; i < n; i++) { if (emX) T.caixa(x + i * 7, y, Z, 3, 2, 13, '#FFFFFF'); else T.caixa(x, y + i * 7, Z, 2, 3, 13, '#FFFFFF'); }
  }
  function banco(T, x, y) { mancha(T, x + 10, y + 3, 14, 7, c => tom(c, 0.82)); T.objeto(); T.caixa(x + 1, y + 1, Z, 2, 5, 6, '#3A4356').caixa(x + 17, y + 1, Z, 2, 5, 6, '#3A4356').caixa(x, y, Z + 6, 20, 7, 2, '#C9833F').caixa(x, y, Z + 9, 20, 1, 7, '#C9833F'); }
  function caixaDeCorreio(T, x, y) { sombra(T, x, y, 4); T.objeto(); T.caixa(x - 0.5, y - 0.5, Z, 1.5, 1.5, 11, '#7B4A20').caixa(x - 3, y - 4, Z + 11, 6, 9, 6, '#E2574C', { tex: (f, a, b) => f === DIR && b === 4 && a > 1 && a < 7 ? '#FFFFFF' : undefined }); }
  const vitoria = (T, x, y, flor) => { T.objeto(); T.cilindro(x, y, Z, 5, 0.8, '#5DB556'); if (flor) T.bola(x, y, Z + 2, 2, 2, 2, '#F59BC0'); };
  const pato = (T, x, y) => { T.objeto(); T.bola(x, y, Z + 2, 4.4, 3.4, 3, '#FFD23C', { chao: Z }).bola(x, y + 2, Z + 7, 2.8, 2.8, 2.8, '#FFD23C').caixa(x - 1, y + 4.4, Z + 6, 2, 2, 1.2, '#FF7A1A'); };

  /* ---------- tudo no lugar ---------- */
  const LOTES = [[66, -156, 58, 48], [176, -148, 48, 46], [-166, 10, 46, 56], [-132, -116, 48, 48], [284, -138, 50, 46], [-196, 232 + 60, 50, 48], [300, 296, 52, 50]];
  const FACHADAS = [['#F7D3A8', '#C9563F'], ['#CFE3F7', '#4A6FA5'], ['#FBEBB5', '#6E9A4A'], ['#F5C9CF', '#8A5A86'], ['#DDEBD0', '#B8643A'], ['#F7D3A8', '#4A6FA5'], ['#E4DCF5', '#C9563F']];
  const perto = (x, y, [a, b, l, p], m) => x > a - m && x < a + l + m && y > b - m && y < b + p + m;
  function monta(T, fase, tema) {
    const est = ESTACAO[tema] || ESTACAO.classico, noite = tema === 'noite', visivel = (x, y, m = 60) => { const X = T.ox + x - y, Y = T.oy + (x + y) / 2; return X > -m && X < T.l + m && Y > -m && Y < T.a + m * 1.6; };
    terreno(T, est);
    for (const [x, y] of [[66, 184], [196, 184], [-64, 184], [326, 184]]) if (visivel(x, y)) poste(T, x, y, noite);
    // casas no começo, prédios quando a agência cresce
    LOTES.forEach(([x, y, l, p], i) => { if (!visivel(x + l / 2, y + p / 2, 140)) return; const [c, telha] = FACHADAS[i]; if (fase < 2) casa(T, x, y, l, p, 26, c, telha, noite); else predio(T, x, y, l, p, [0, 0, 62, 84, 104][fase] + sorte(i + 3) * 30, fase === 2 ? c : ['#B9C6DA', '#D8CBB8', '#A9BDD6'][i % 3], noite); });
    cerca(T, -46, -46, 36, true); cerca(T, -46, -39, 21); cerca(T, -46, 138, 7);
    caixaDeCorreio(T, -36, 106); banco(T, 206, -12); banco(T, 214, 138);
    vitoria(T, 262, 34, true); vitoria(T, 284, 84); vitoria(T, 270, 92, true); pato(T, 288, 46); pato(T, 258, 62);
    moita(T, -34, 92, est.copas[1]); moita(T, -32, 152, est.copas[0]); flores(T, -34, 70, est.flores); flores(T, 208, 30, est.flores); flores(T, 130, 176, est.flores); flores(T, 24, 176, est.flores); moita(T, 206, 100, est.copas[2]); moita(T, 48, 175, est.copas[1]); moita(T, 164, 175, est.copas[0]);
    // o resto é sorteado, sempre do mesmo jeito
    const P = 42;
    for (let i = -16; i < 24; i++) for (let j = -16; j < 24; j++) {
      const n = sorte(i * 57.3 + j * 113.9), x = i * P + 6 + sorte(n * 91) * 28, y = j * P + 6 + sorte(n * 37) * 28;
      if (n > 0.66 || !visivel(x, y) || (x > -62 && x < 226 && y > -62 && y < 190) || (y > RUA[0] - 22 && y < RUA[1] + 20) || (x < -20 && y > PORTA[0] - 12 && y < PORTA[1] + 10) || noLago(x, y) < 2 || LOTES.some(q => perto(x, y, q, 14))) continue;
      const c = est.copas[Math.floor(sorte(n * 11) * 3)], k = 0.85 + sorte(n * 5) * 0.4;
      if (n < 0.27) arvore(T, x, y, c, k); else if (n < 0.4) pinheiro(T, x, y, tema === 'rosa' || tema === 'laranja' ? '#5E9A58' : c, k); else if (n < 0.5) moita(T, x, y, c); else if (n < 0.6) flores(T, x, y, est.flores); else pedra(T, x, y);
    }
  }

  /* ---------- carros ---------- */
  const carros = new Map();
  function carro(c, volta) { // uma figura de 64 x 48, com o meio do carro no chão em (32, 30)
    const chave = c + volta; if (carros.has(chave)) return carros.get(chave);
    const T = new Tela(64, 48, 32, 30), V = '#BFE4FA'; T.objeto();
    for (const [a, b] of [[-11, 5], [7, 5], [-11, -8], [7, -8]]) T.caixa(a, b, 0, 5, 3, 5, '#262B36');
    T.caixa(-17, -7, 3, 34, 14, 7, c, { tex: (f, a, b) => f === DIR && b > 2 && b < 5 && (a < 3 || a > 10) ? (volta ? '#FF6B6B' : '#FFF0B8') : f === ESQ && (a === 17 && b > 1) ? tom(c, 0.8) : undefined });
    T.caixa(volta ? -8 : -12, -6, 10, 20, 12, 7, V, { tex: (f, a) => f === TOPO ? c : f === ESQ && (a < 2 || a > 17 || a === 9) ? tom(c, 0.95) : undefined });
    const f = { l: 64, a: 48, px: T.fecha().pronta }; carros.set(chave, f); return f;
  }
  const FROTA = [['#E2574C', 222 - 9, 0, 0, 2.6], ['#FFC93C', 222 - 9, 0.55, 0, 2.6], ['#3B8BEB', 222 + 15, 0.3, 1, 2.1], ['#FFFFFF', 222 + 15, 0.82, 1, 2.1]];
  function anima(saida, T, passo, escurece) {
    for (let n = 0; n < T.agua.length * 0.006; n++) { const k = T.agua[Math.floor(sorte(n * 0.37 + Math.floor(passo / 5) * 7.3) * T.agua.length)]; if (T.t[k] === Z) saida[k] = cor('#E6F8FF'); }
    for (const [c, y, onde, volta, v] of FROTA) {
      const ini = y - T.ox - 60, volta2 = T.l + 420, anda = (passo * v + onde * volta2) % volta2, x = volta ? ini + volta2 - anda : ini + anda;
      const X = Math.round(T.ox + x - y), Y = Math.round(T.oy + (x + y) / 2 - Z);
      if (X > -40 && X < T.l + 40 && Y > -40 && Y < T.a + 40) cola(saida, T, escurece(carro(c, volta)), X - 32, Y - 30, Y + 4);
    }
  }

  root.Mundo = { monta, anima };
})(globalThis);
