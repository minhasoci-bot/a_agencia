// A cena: monta o escritório no meio do bairro, anima o que se mexe e cuida da tela cheia no navegador.
(function (root) {
  const G = root.Agencia, { PESSOAS, EQUIPE } = root.Dados, P = root.Pixel, B = root.Bonecos, M = root.Moveis, Mundo = root.Mundo;
  const { Tela, TOPO, ESQ, DIR, cor, tom, mistura, figura, cola } = P;
  const tempo = ms => { const m = Math.max(1, Math.ceil(ms / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + m % 60 + ' min' : ''}`; };
  const W = 176, D = 144, H = 64; // o tamanho da sala
  const L = 336, A = 252, MEDIDA = { l: L, a: A, ox: 153, oy: 76 }; // o menor quadro em que a sala cabe inteira
  // Onde um ponto do mundo aparece. m: quem tem a origem (ox, oy), a Tela ou uma medida.
  const ponto = (m, x, y, z = 0) => [m.ox + x - y, m.oy + (x + y) / 2 - z];

  /* ---------- o que muda a cada fase da agência ---------- */
  const quadroN = (T, x, z, l, h, moldura, arte) => { T.objeto(); T.caixa(x, 0, z, l, 1, h, moldura, { tex: (f, a, b) => f === ESQ && a > 0 && b > 0 && a < l - 1 && b < h - 1 ? arte(a - 1, h - 2 - b, l - 2, h - 2) : undefined }); };
  const quadroO = (T, y, z, l, h, moldura, arte) => { T.objeto(); T.caixa(0, y, z, 1, l, h, moldura, { tex: (f, a, b) => f === DIR && a > 0 && b > 0 && a < l - 1 && b < h - 1 ? arte(l - 2 - a, h - 2 - b, l - 2, h - 2) : undefined }); };
  const ARTE = {
    folha: (a, b) => Math.sin(a * 0.5 + Math.sin(b * 0.35) * 2) > 0.35 ? '#7FA82E' : Math.sin(a * 0.3 - b * 0.4) > 0.3 ? '#B7D64F' : '#EAF5BF',
    sol: (a, b, l, h) => (a - l / 2) ** 2 + (b - h * 0.5) ** 2 < 26 ? '#FFD23C' : b > h * 0.62 ? (b % 2 ? '#8E3B7A' : '#B24A86') : mistura('#FF8A47', '#FFC9A0', b / h),
    kanban: (a, b, l) => { const c = Math.floor(a / (l / 3)), i = a - Math.floor(c * l / 3); if (i === 0 && c) return '#D5DCE6'; if (b < 3) return ['#8CB8F0', '#FFD27A', '#93D9A8'][c]; const n = Math.floor((b - 4) / 6), j = (b - 4) % 6; return j >= 0 && j < 4 && i > 1 && i < l / 3 - 1 && n < [3, 2, 4][c] ? ['#FFE27A', '#FF9FB2', '#9FE0FF', '#FFC48A', '#C9F29B'][(c * 2 + n) % 5] : '#FBFCFE'; },
    subida: (a, b, l, h) => { const y = h - 3 - a * (h - 6) / l + Math.sin(a * 0.9) * 2; return Math.abs(b - y) < 1.1 ? '#E2574C' : a === 1 || b === h - 2 ? '#8A94A3' : '#FFFFFF'; },
    porta: (a, b, l, h) => a === 3 && Math.abs(b - h / 2) < 1.5 ? '#FFD23C' : a > 4 && a < l - 4 && (b > 4 && b < h * 0.42 || b > h * 0.52 && b < h - 4) ? '#C98A4E' : a === 4 || a === l - 4 ? '#8C5528' : '#A96D38',
    onda: (a, b) => { const v = Math.sin(a * 0.35) * 3 + b; return v < 6 ? '#8FD3FF' : v < 10 ? '#3B8FD9' : v < 14 ? '#2B5FB0' : '#1B3E86'; },
    graao: (a, b, l, h) => { const r = Math.hypot(a - l / 2 + 0.5, b - h / 2 + 0.5); return r < 2.4 ? '#FFFFFF' : r < 5.4 ? '#FF6B1A' : r < 6.6 ? '#FFC9A0' : '#FFF4E8'; }
  };
  const relogio = (T, y, z) => { T.objeto(); T.caixa(0, y, z, 1, 11, 11, '#FFFFFF', { tex: (f, a, b) => { if (f !== DIR) return; const r = Math.hypot(a - 5, b - 5); return r > 5.4 ? null : r > 4.2 ? '#E2574C' : (a === 5 && b > 4 && b < 9) || (b === 5 && a < 6 && a > 2) ? '#2A1A20' : '#FFFFFF'; } }); };
  const neon = (T, x, z, tinta = '#FF6B1A') => { T.objeto(); T.caixa(x, 0, z, M.NOME.largura + 8, 2, 14, '#4A343C', { luz: f => f === ESQ, tex: (f, a, b) => f === ESQ ? M.sinal(a, b, tinta) : undefined }); };
  const tapeteListras = (T, x, y, l, p, c1, c2) => T.tapete(T.piso, x, y, l, p, (a, b) => a < 1 || b < 1 || a > l - 1 || b > p - 1 ? tom(c1, 0.5) : a < 3 || b < 3 || a > l - 3 || b > p - 3 ? c1 : Math.floor((a + b) / 4) % 2 ? c2 : tom(c2, 1.15));
  const tapeteRedondo = (T, cx, cy, r, c1, c2) => T.tapete(T.piso, cx - r, cy - r, r * 2, r * 2, (a, b) => { const d = Math.hypot(a - r, b - r); return d > r ? null : d > r - 1 ? tom(c1, 0.5) : d > r - 3 ? c1 : Math.floor(d / 3) % 2 ? c2 : tom(c2, 1.2); });

  const luzinhas = T => { T.objeto(0); T.caixa(64, 0, 46, 110, 1, 16, '#5A4038', { reto: true, luz: true, tex: (f, a, z) => { if (f !== ESQ) return null; const fio = 12 - Math.round(Math.sin((a % 22) / 22 * Math.PI) * 5); return z === fio ? '#5A4038' : a % 5 === 2 && (z === fio - 1 || z === fio - 2) ? ['#FFD23C', '#FF6B6B', '#6BCBFF', '#8BE28B'][Math.floor(a / 5) % 4] : null; } }); };

  const FASES = [
    { // Freela no quarto
      ate: 4, piso: ['tabuas', '#C97E45'], forro: ['liso', '#DDB29B'], rodape: '#F3E3D6', base: '#7A4A35', topo: '#B9785E', tampo: M.MADC, gaveta: '#D9A869', cadeira: '#3F5F9E',
      janelas: [[26, 22, 34, 32]], moldura: '#F6EFE6',
      moveis(T) {
        quadroN(T, 70, 24, 26, 30, '#3A2B26', ARTE.sol); luzinhas(T); neon(T, 102, 26);
        M.estante(T, 68, 1, 28, 34, M.MAD, 3); M.caixas(T, 152, 4);
        quadroO(T, 18, 26, 22, 18, '#8A5A34', ARTE.onda); quadroO(T, 60, 28, 16, 20, '#FFFFFF', ARTE.graao); quadroO(T, 108, 0, 22, 42, '#7B4A20', ARTE.porta);
        M.violao(T, 12, 14); M.cama(T, 0, 40); M.aparador(T, 1, 26, 13, 12, 10, '#A9683A'); T.objeto(); M.luminaria(T, 7, 32, 12, '#FFD98A');
        M.planta(T, 8, 100, 'espada', '#E2574C', 4.2, 8); M.planta(T, 168, 34, 'costela', M.BRANCO);
        M.aparador(T, 160, 56, 15, 22, 12, '#B5713A'); T.objeto(); M.papeis(T, 163, 60, 14); T.objeto(); M.pato(T, 168, 72, 14); M.planta(T, 9, 136, 'capim', '#F0A03C', 3.4, 14); M.caixas(T, 160, 92);
        tapeteRedondo(T, 60, 129, 14, '#3F5F9E', '#8FB3E8'); M.poltrona(T, 60, 129, '#EFB31C');
      }
    },
    { // Mesa no coworking
      ate: 7, piso: ['tabuas', '#E2A860'], forro: ['tijolo', '#8FD0A0'], rodape: '#F7F3E8', base: '#A8652F', topo: '#CFF5B5', tampo: '#F4E3C3', gaveta: '#E0BE8C', cadeira: '#E0497A',
      janelas: [[48, 22, 36, 32], [92, 22, 36, 32]], moldura: '#F2D6A8',
      moveis(T) {
        M.estante(T, 8, 1, 34, 46, M.MADC, 7); M.cafe(T, 58, 1, 36); M.planta(T, 106, 8, 'moita', '#3B7BDB', 4.4, 8); M.geladeira(T, 160, 2);
        neon(T, 122, 44);
        quadroO(T, 34, 24, 38, 28, '#8A5A34', ARTE.kanban); relogio(T, 82, 38); quadroO(T, 112, 0, 22, 42, '#7B4A20', ARTE.porta);
        M.sofa(T, 2, 36, '#E0497A', 40); M.planta(T, 9, 92, 'espada', '#FFFFFF', 4.4, 8);
        M.bebedouro(T, 2, 96); M.planta(T, 168, 36, 'costela', M.BRANCO); M.aparador(T, 162, 64, 12, 26, 12, '#5FA8A0'); M.planta(T, 168, 70, 'moita', '#FFC93C', 3, 5, 14); T.objeto(); M.papeis(T, 164, 80, 14); M.planta(T, 9, 136, 'capim', '#FFFFFF', 3.4, 14);
        tapeteListras(T, 36, 119, 58, 24, '#2F9455', '#A8DCA0'); M.mesinha(T, 55, 123); M.poltrona(T, 44, 132, '#EFB31C'); M.poltrona(T, 88, 132, '#3B7BDB');
      }
    },
    { // Sala comercial
      ate: 11, piso: ['carpete', '#93A3BC'], forro: ['lambri', '#8ED0E6'], rodape: '#FFFFFF', base: '#5E7299', topo: '#E4F1FF', tampo: '#F4F1EA', gaveta: '#C9D2E0', cadeira: '#FF6B1A',
      janelas: [[20, 28, 32, 28], [58, 28, 32, 28], [96, 28, 32, 28]], moldura: '#FFFFFF',
      moveis(T) {
        M.arquivo(T, 8, 2); M.arquivo(T, 21, 2, '#7C8CA6'); M.impressora(T, 40, 1); M.cafe(T, 72, 1, 36); M.servidor(T, 136, 2, 40); M.servidor(T, 153, 2, 40);
        neon(T, 122, 47);
        quadroO(T, 22, 24, 40, 28, '#8A94A3', ARTE.kanban); quadroO(T, 70, 28, 26, 20, '#3A4356', ARTE.subida); quadroO(T, 112, 0, 22, 42, '#4B5467', ARTE.porta);
        M.recepcao(T, 4, 60, '#B5713A'); M.planta(T, 9, 40, 'costela', M.BRANCO);
        M.planta(T, 168, 36, 'costela', M.BRANCO); M.cofre(T, 160, 60); M.planta(T, 168, 98, 'moita', '#FF6B1A', 4, 8); M.bebedouro(T, 2, 98); M.planta(T, 9, 138, 'espada', M.BRANCO, 4, 8);
        tapeteListras(T, 36, 119, 58, 24, '#2B4F8F', '#7FA6E0'); M.mesinha(T, 55, 123, '#F4F1EA'); M.poltrona(T, 44, 132, '#FF6B1A'); M.poltrona(T, 88, 132, '#FF6B1A');
      }
    },
    { // Agência
      ate: 18, piso: ['taco', '#E0954F'], forro: ['listras', '#FFE3B8'], rodape: '#FF6B1A', base: '#3FA9DC', vidro: true, topo: '#FFF6E2', tampo: '#FFFFFF', gaveta: '#D8DEE8', cadeira: '#3B7BDB',
      janelas: [[52, 20, 44, 36], [102, 20, 44, 36]], moldura: '#4A3A34',
      moveis(T) {
        M.estante(T, 8, 1, 34, 44, '#8A5A34', 12); M.planta(T, 50, 9, 'palmeira', '#FFFFFF', 4.2, 8); M.cafe(T, 62, 1, 36); M.trofeus(T, 108, 1); M.servidor(T, 140, 2, 40); M.geladeira(T, 160, 2);
        neon(T, 1, 48);
        quadroO(T, 18, 22, 46, 32, '#8A5A34', ARTE.kanban); quadroO(T, 72, 24, 30, 26, '#2A1A20', ARTE.folha); relogio(T, 106, 46); quadroO(T, 114, 0, 22, 42, '#7B4A20', ARTE.porta);
        M.sofa(T, 2, 22, '#2F9455', 36); M.recepcao(T, 4, 72, '#8A5A34'); M.planta(T, 10, 64, 'costela', '#E2574C', 4, 8);
        M.fliper(T, 160, 24); M.cofre(T, 160, 62); M.planta(T, 168, 98, 'moita', '#FFFFFF', 4, 8); M.planta(T, 9, 138, 'espada', '#E2574C', 4, 8);
        tapeteListras(T, 36, 119, 60, 24, '#B0391F', '#FFB877'); M.mesinha(T, 55, 123); M.poltrona(T, 44, 132, '#8F52CC'); M.poltrona(T, 89, 132, '#2F9455');
      }
    },
    { // Holding
      ate: Infinity, piso: ['placas', '#B9C3DA'], forro: ['listras', '#2E3D70'], rodape: '#E8B93E', base: '#4FB6E8', vidro: true, topo: '#E8B93E', tampo: '#3A2B4A', gaveta: '#5B4A72', cadeira: '#D13B3B',
      janelas: [[8, 14, 50, 44], [64, 14, 50, 44], [120, 14, 50, 44]], moldura: '#E8B93E',
      moveis(T) {
        M.planta(T, 9, 9, 'palmeira', '#E8B93E'); M.aquario(T, 24, 1); M.cafe(T, 66, 1, 36); M.trofeus(T, 112, 1); M.servidor(T, 143, 2, 42); M.servidor(T, 159, 2, 42);
        quadroO(T, 16, 22, 48, 32, '#E8B93E', ARTE.kanban); quadroO(T, 74, 24, 28, 26, '#E8B93E', ARTE.sol); quadroO(T, 114, 0, 22, 42, '#7B4A20', ARTE.porta);
        M.sofa(T, 2, 20, '#D13B3B', 38); M.recepcao(T, 4, 70, '#5B4A72'); M.estatua(T, 159, 26); M.cofre(T, 160, 62); M.planta(T, 168, 98, 'moita', '#E8B93E', 4, 8); M.planta(T, 9, 138, 'espada', '#E8B93E', 4, 8);
        tapeteListras(T, 36, 119, 60, 24, '#8A1F2B', '#D9545C'); M.mesinha(T, 55, 123, '#E8B93E'); M.fliper(T, 86, 124); M.poltrona(T, 44, 132, '#E8B93E');
      }
    }
  ];
  const CAMA_DO_CAO = [136, 129];
  const faseDe = xp => FASES.findIndex(f => G.nivelDe(xp) < f.ate);

  /* ---------- estações de trabalho ---------- */
  // A fila do fundo olha para nós; a da frente olha para a fila do fundo, e vemos o que está nas telas.
  function estacao(i) {
    const x = 28 + (i % 3) * 45, frente = i < 3, y = frente ? 36 : 80;
    return { x, y, frente, gente: frente ? [x + 10, 27] : [x + 10, 105], area: frente ? [x - 4, 16, 38, 39] : [x - 4, 76, 38, 39] };
  }
  const TELA_DO_JOB = { post: 'arte', reels: 'video', news: 'texto', lp: 'pagina', trafego: 'grafico', video: 'video', marca: 'arte', lancamento: 'grafico' };
  const CANECAS = ['#FF6B1A', '#3B7BDB', '#FFC93C', '#E0497A', '#2F9455', '#FFFFFF'];
  function montaEstacao(T, i, mesa, s, est) {
    const { x, y, frente, gente: [gx, gy], area } = estacao(i);
    if (!mesa) return T.tapete(T.piso, ...area, (a, b, c) => { const [, , l, p] = area, beira = a < 1.5 || b < 1.5 || a > l - 1.5 || b > p - 1.5; return beira ? (Math.floor((a < 1.5 || a > l - 1.5 ? b : a) / 4) % 2 ? tom(c, 0.55) : c) : tom(c, 0.92); });
    const tela = s.fase === 'pronto' ? 'pronto' : s.problema ? 'problema' : s.fase === 'livre' ? 'parada' : TELA_DO_JOB[mesa.job];
    M.cadeira(T, gx, gy, est.cadeira, !frente);
    M.mesa(T, x, y, { tampo: est.tampo, gaveta: est.gaveta, pe: M.GRAFITE });
    T.objeto(); M.monitor(T, x + 14, y + (frente ? 7 : 3), 14, !frente, tela);
    T.objeto(); M.teclado(T, frente ? x + 5 : x + 7, frente ? y + 1 : y + 9, 14);
    T.objeto(); M.caneca(T, x + 4, y + (frente ? 12 : 4), 14, CANECAS[i]);
    if (i % 3 === 0) { T.objeto(); M.papeis(T, x + (frente ? 20 : 21), y + (frente ? 10 : 9), 14); }
    if (i === 1) { T.objeto(); M.pato(T, x + 9, y + 11, 14); }
    if (i === 2 || i === 4) M.planta(T, x + (i === 2 ? 9 : 4), y + (i === 2 ? 11 : 10), 'broto', CANECAS[i], 1.8, 3, 14);
    if (i === 5) { T.objeto(); M.luminaria(T, x + 3, y + 10, 14, '#FFC93C'); }
  }

  /* ---------- a sala ---------- */
  const LED = cor('#6C778C'); // a cor das luzinhas apagadas do servidor
  // A parte que só muda quando a agência muda de fase, o tema muda ou a janela muda de tamanho.
  function montaBase(n, tema, medida = MEDIDA) {
    const noite = tema === 'noite', est = FASES[n], T = new Tela(medida.l, medida.a, medida.ox, medida.oy), [tipoP, corP] = est.piso, [tipoF, corF] = est.forro, piso = M.PISOS[tipoP], forro = M.FORROS[tipoF];
    const naJanela = (a, z) => { for (const [x, y, l, h] of est.janelas) { const c = M.janela(a, z, x, y, l, h, noite, est.moldura); if (c !== undefined) return c; } };
    const rodape = (z, c) => z < 5 ? (z === 4 ? tom(est.rodape, 0.78) : cor(est.rodape)) : c;
    Mundo.monta(T, n, tema);
    T.piso = T.objeto(1);
    T.caixa(-5, -5, -10, W + 5, D + 5, 10, est.base, {
      tex: (f, a, b) => f === TOPO ? (a < 5 || b < 5 ? cor(corP) : piso(corP, a - 5, b - 5)) : est.vidro ? (b === 9 ? tom(est.base, 1.7) : (a + b) % 30 < 7 ? tom(est.base, 1.35) : a % 30 === 29 ? tom(est.base, 0.75) : tom(est.base, b < 4 ? 1.12 : 1)) : b === 9 ? tom(corP, 0.92) : b > 6 ? tom(corP, 0.75) : undefined
    });
    T.objeto(1);
    T.caixa(-5, -5, 0, W + 5, 5, H, est.topo, { topo: 1.1, tex: (f, a, z) => f === ESQ ? naJanela(a - 5, z) ?? rodape(z, forro(corF, a, z, H)) : f === DIR ? tom(corF, 0.62) : undefined });
    T.objeto(1);
    T.caixa(-5, 0, 0, 5, D, H, est.topo, { topo: 1.1, tex: (f, a, z) => f === DIR ? rodape(z, forro(corF, a, z, H)) : f === ESQ ? tom(corF, 0.8) : undefined });
    // janelas jogam luz no piso; as paredes, sombra no canto
    for (const [x, , l] of est.janelas) if (!noite) T.tapete(T.piso, x - 6, 14, l - 8, 30, (a, b, c) => Math.floor(a + b * 0.2) === Math.floor((l - 8) / 2) ? undefined : tom(c, 1.2));
    T.tapete(T.piso, 0, 0, W, 2.5, (a, b, c) => tom(c, 0.84)); T.tapete(T.piso, 0, 2.5, 2.5, D, (a, b, c) => tom(c, 0.84));
    est.moveis(T);
    M.caminha(T, ...CAMA_DO_CAO);
    return T;
  }
  // Por cima dela, as mesas do jeito que estão agora.
  function montaSala(base, dono, total, agora, noite) {
    const T = base.copia(), est = FASES[faseDe(dono.xp)];
    for (let i = 0; i < total; i++) montaEstacao(T, i, dono.mesas[i], G.situacao(dono.mesas[i], agora), est);
    T.leds = []; T.px.forEach((c, k) => { if (c === LED && T.face[k] === ESQ) T.leds.push(k); });
    return T.fecha(noite);
  }

  /* ---------- o que se mexe ---------- */
  const escuras = new Map();
  const deNoite = f => { if (!escuras.has(f)) escuras.set(f, { ...f, px: f.px.map(c => c && (255 << 24 | Math.min(255, (c >> 16 & 255) * 0.95) << 16 | (c >> 8 & 255) * 0.76 << 8 | (c & 255) * 0.72) >>> 0) }); return escuras.get(f); };
  const BARRA = figura([' KKKKKKKKKKKKKKKKKKKKKKKKKK', ...Array(4).fill('KwwwwwwwwwwwwwwwwwwwwwwwwwwK'), ' KKKKKKKKKKKKKKKKKKKKKKKKKK'].map(x => x.trimEnd()), { K: cor(B.TINTA), w: cor('#FFFFFF') });
  function quadro(saida, T, dono, total, acesas, perto, agora, passo, noite) {
    saida.set(T.pronta);
    const luzDe = f => noite ? deNoite(f) : f;
    Mundo.anima(saida, T, passo, luzDe);
    // a estação escolhida acende no piso
    const acende = (i, c, forca) => T.varre(T.ox - D, T.oy, T.ox + W, T.oy + (W + D) / 2, (k, x, y) => {
      if (T.grupo[k] !== T.piso || T.face[k] !== TOPO) return;
      const [ax, ay, l, p] = estacao(i).area, a = x - ax, b = y - ay; if (a < 0 || b < 0 || a >= l || b >= p) return;
      saida[k] = a < 2 || b < 2 || a >= l - 2 || b >= p - 2 ? cor(c) : mistura(T.pronta[k], c, forca);
    });
    for (const i of acesas) acende(i, '#FF6B1A', 0.26);
    if (perto !== null && perto < total) acende(perto, '#FFFFFF', 0.25);
    // luzinhas do servidor
    for (const k of T.leds) if (P.sorte(k + Math.floor(passo / 4)) < 0.32) saida[k] = cor(P.sorte(k * 3) < 0.7 ? '#5BF08A' : '#FFD23C');
    // cachorro
    if (dono.cao && dono.cao.ate > agora) { const [x, y] = ponto(T, ...CAMA_DO_CAO, 3), f = luzDe(B.cao(Math.floor(passo / 2) % 2)); cola(saida, T, f, Math.round(x - 11), Math.round(y - 17), y + 30); }
    // gente
    const porCima = [];
    for (let i = 0; i < total; i++) {
      const e = estacao(i), mesa = dono.mesas[i], [gx, gy] = e.gente, s = G.situacao(mesa, agora), [x, y] = ponto(T, gx, gy, 9), X = Math.round(x - 8), Y = Math.round(y - 24);
      if (!mesa) { const [cx, cy] = ponto(T, e.area[0] + e.area[2] / 2, e.area[1] + e.area[3] / 2); porCima.push(['cadeado', cx, Math.round(cy) - 2, i]); continue; }
      const digita = s.fase === 'fazendo' && !s.problema;
      const f = luzDe(B.pessoa(PESSOAS[EQUIPE[i]].rosto, e.frente ? 'frente' : 'costas', digita ? Math.floor(passo / 2 + i) % 2 : 0));
      cola(saida, T, f, X, Y - (!digita && Math.floor(passo / 5 + i) % 4 === 0 ? 1 : 0), T.oy + (gx + gy) / 2);
      if (s.fase === 'livre') porCima.push(['mais', x, Y, i]);
      else if (s.fase === 'pronto') porCima.push(['pronto', x, Y, i]);
      else if (s.problema) porCima.push([s.problema.tipo, x, Y, i]);
      else porCima.push([s.andou, x, Y, i]);
    }
    for (const [tipo, x, y, i] of porCima.sort((a, b) => a[2] - b[2])) {
      if (typeof tipo === 'number') {
        const X = Math.round(x) - 14, Y = y - 8; cola(saida, T, BARRA, X, Y);
        for (let b = 0; b < 4; b++) for (let a = 0; a < Math.round(26 * tipo); a++) { const k = (Y + 1 + b) * T.l + X + 1 + a; if (k >= 0 && k < saida.length) saida[k] = b === 0 ? cor('#8CC4FF') : b === 3 ? cor('#1B57A8') : cor('#3B8BEB'); }
      } else cola(saida, T, B.balao(tipo), Math.round(x) - 8, y - 18 + (Math.floor(passo / 3 + i) % 2));
    }
  }

  /* ---------- no navegador ---------- */
  const enderecos = new Map();
  function imagem(f) { // figura → data: para usar num <img>
    if (!enderecos.has(f)) {
      const c = document.createElement('canvas'); c.width = f.l; c.height = f.a;
      c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(f.px.buffer.slice(0)), f.l, f.a), 0, 0);
      enderecos.set(f, c.toDataURL());
    }
    return enderecos.get(f);
  }
  const rosto = id => `<span class="rosto"><img src="${imagem(B.retrato(PESSOAS[id].rosto))}" width="54" height="54" alt=""></span>`;
  const icone = nome => { const f = B.icone(nome); return `<img class="icone" src="${imagem(f)}" width="${f.l * 2}" height="${f.a * 2}" alt="">`; };
  const balao = (tipo, escala = 2) => { const f = B.balao(tipo); return `<img class="icone" src="${imagem(f)}" width="${f.l * escala}" height="${f.a * escala}" alt="">`; };

  // O trabalho como aparece na tela do computador, para a lista de jobs.
  const capas = {};
  const capa = job => {
    const arte = M.TELAS[TELA_DO_JOB[job]], f = capas[job] ??= { l: 15, a: 12, px: Uint32Array.from({ length: 180 }, (_, i) => { const x = i % 15, y = Math.floor(i / 15); return y === 0 || x === 0 || x === 14 || y === 10 ? cor('#2F3440') : y === 11 ? (x > 4 && x < 10 ? cor('#8A94A3') : 0) : cor(arte(x - 1, y - 1)); }) };
    return `<img class="icone" src="${imagem(f)}" width="45" height="36" alt="">`;
  };

  // Figura ampliada, para virar a seta do mouse.
  function seta(nome) {
    const f = B.icone(nome), c = document.createElement('canvas'); c.width = f.l * 2; c.height = f.a * 2;
    const x = c.getContext('2d'), i = new Image(); i.src = imagem(f);
    return i.decode().then(() => { x.imageSmoothingEnabled = false; x.drawImage(i, 0, 0, c.width, c.height); return c.toDataURL(); });
  }

  // Por cima da pintura, uma camada invisível com as mesas: é ela que recebe toque, teclado e leitor de tela.
  function alvos(dono, total, aberta, agora) {
    const m = cena.medida;
    return Array.from({ length: total }, (_, i) => {
      const e = estacao(i), [x, y, l, p] = e.area, mesa = dono.mesas[i], s = G.situacao(mesa, agora), [gx, gy] = ponto(m, ...e.gente, 9);
      const rotulo = !mesa ? 'ainda não aberta' : s.fase === 'livre' ? 'livre' : G.job(mesa.job).nome + (s.fase === 'pronto' ? ', pronto' : `, faltam ${tempo(s.falta)}${s.problema ? '. ' + G.PROBLEMAS[s.problema.tipo].nome : ''}`);
      const chao = [[x, y], [x + l, y], [x + l, y + p], [x, y + p]].map(c => ponto(m, ...c).join()).join(' ');
      return `<g class="mesa" role="button" tabindex="0" data-mesa="${i}" aria-expanded="${aberta === i}" aria-label="Mesa ${i + 1}: ${rotulo}"><rect x="${gx - 14}" y="${gy - 43}" width="${e.frente ? 44 : 50}" height="56"/><polygon class="marcacao" points="${chao}"/></g>`;
    }).join('');
  }

  let cena = null, passo = 0;
  const calmo = root.matchMedia?.('(prefers-reduced-motion: reduce)');
  function pinta() {
    if (!cena?.dono) return;
    const { ctx, medida, dono, total, acesas, perto, hora } = cena, agora = hora(), tema = document.documentElement.dataset.tema, noite = tema === 'noite', fase = faseDe(dono.xp);
    const base = [fase, tema, ...Object.values(medida)].join('|');
    if (cena.chaveBase !== base) { cena.chaveBase = base; cena.base = montaBase(fase, tema, medida); cena.chave = ''; }
    const chave = [total, ...dono.mesas.map(m => { const s = G.situacao(m, agora); return (m.job || '') + s.fase + (s.problema?.tipo || ''); })].join('|');
    if (cena.chave !== chave) { cena.chave = chave; cena.tela = montaSala(cena.base, dono, total, agora, noite); }
    quadro(new Uint32Array(cena.img.data.buffer), cena.tela, dono, total, acesas, perto, agora, passo, noite);
    ctx.putImageData(cena.img, 0, 0);
  }
  // A cena ocupa a janela toda. Cada ponto do desenho vale um número inteiro de pontos da tela, o maior em que a sala
  // ainda cabe; se sobrar espaço demais, vale um número quebrado.
  function ajusta() {
    const { raiz, canvas, svg } = cena, l = raiz.clientWidth, a = raiz.clientHeight, dpr = root.devicePixelRatio || 1; if (!l || !a) return false;
    const cabe = Math.max(0.8, Math.min(l / (W + D + 12), (a - Math.min(110, a * 0.18)) / 226)), certo = Math.floor(cabe * dpr) / dpr, k = certo >= cabe * 0.66 ? certo : cabe;
    const m = { l: Math.ceil(l / k), a: Math.ceil(a / k) }, pe = 76 / k; // pe: o que a barra de ferramentas cobre
    m.ox = Math.round(m.l / 2 - (W - D) / 2 + 2); m.oy = Math.round((m.a - pe) / 2 - (W + D) / 4 + H / 2 - 2);
    Object.assign(cena, { medida: m, escala: k, img: new ImageData(m.l, m.a) });
    Object.assign(canvas, { width: m.l, height: m.a });
    for (const el of [canvas, svg]) Object.assign(el.style, { width: m.l * k + 'px', height: m.a * k + 'px' });
    svg.setAttribute('viewBox', `0 0 ${m.l} ${m.a}`);
    return true;
  }
  // palco: uma vez, com o elemento da cena. aoApontar(mesa) avisa em que mesa o mouse ou o foco está.
  function palco(raiz, hora, aoMudar, aoApontar) {
    const canvas = raiz.querySelector('canvas'), svg = raiz.querySelector('svg');
    cena = { raiz, canvas, svg, hora, ctx: canvas.getContext('2d'), perto: null };
    const aponta = e => { const m = e.target.closest?.('[data-mesa]'), n = m && e.type !== 'pointerleave' && e.type !== 'focusout' ? +m.dataset.mesa : null; if (n !== cena.perto) { cena.perto = n; aoApontar(n); pinta(); } };
    for (const tipo of ['pointerover', 'pointerleave', 'focusin', 'focusout']) raiz.addEventListener(tipo, aponta); // no <svg> ele viraria uma parada do Tab
    ajusta(); new ResizeObserver(() => { const { l, a } = cena.medida || {}; ajusta(); if (cena.medida.l !== l || cena.medida.a !== a) aoMudar(); }).observe(raiz);
    setInterval(() => { if (!document.hidden && !calmo.matches) { passo++; pinta(); } }, 170);
  }
  // aberta: a mesa com a janela aberta, ou null. acesas: as que ficam marcadas no piso.
  function mostra(dono, total, aberta, acesas) {
    Object.assign(cena, { dono, total, acesas });
    const foco = document.activeElement?.closest?.('[data-mesa]')?.dataset.mesa;
    cena.svg.innerHTML = alvos(dono, total, aberta, cena.hora());
    if (foco !== undefined) cena.svg.querySelector(`[data-mesa="${foco}"]`)?.focus({ preventScroll: true });
    pinta();
  }
  // O meio da mesa na janela, em pontos da página, para pôr janelas e números perto dela.
  function ondeFica(i) { const [x, y] = ponto(cena.medida, ...estacao(i).gente, 20); return [x * cena.escala, y * cena.escala]; }

  root.Desenho = { rosto, icone, balao, capa, seta, palco, mostra, ondeFica, tempo, montaBase, montaSala, quadro, L, A };
})(globalThis);
