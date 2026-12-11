// A cena: monta o escritório no meio do bairro, anima o que se mexe e cuida da tela cheia no navegador.
(function (root) {
  const G = root.Agencia, { tracoDe, EQUIPE } = root.Dados, P = root.Pixel, B = root.Bonecos, M = root.Moveis, Mundo = root.Mundo;
  const { Tela, TOPO, ESQ, DIR, cor, tom, mistura, figura, cola } = P;
  const tempo = ms => { const m = Math.max(1, Math.ceil(ms / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + m % 60 + ' min' : ''}`; };
  const W = 176, D = 144, H = 64, PASSO_GRADE = 8;
  const L = 336, A = 252, MEDIDA = { l: L, a: A, ox: 153, oy: 76 };
  const ponto = (m, x, y, z = 0) => [m.ox + x - y, m.oy + (x + y) / 2 - z];

  /* ---------- paredes e itens fixos por estágio ---------- */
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
  const luzinhas = T => { T.objeto(0); T.caixa(64, 0, 46, 110, 1, 16, '#5A4038', { reto: true, luz: true, tex: (f, a, z) => { if (f !== ESQ) return null; const fio = 12 - Math.round(Math.sin((a % 22) / 22 * Math.PI) * 5); return z === fio ? '#5A4038' : a % 5 === 2 && (z === fio - 1 || z === fio - 2) ? ['#FFD23C', '#FF6B6B', '#6BCBFF', '#8BE28B'][Math.floor(a / 5) % 4] : null; } }); };

  const FASES = [
    { // 1. Quarto improvisado (fixos: cama, aparador, violão)
      piso: ['tabuas', '#C97E45'], forro: ['liso', '#DDB29B'], rodape: '#F3E3D6', base: '#7A4A35', topo: '#B9785E', tampo: M.MADC, gaveta: '#D9A869', cadeira: '#3F5F9E',
      janelas: [[26, 22, 34, 32]], moldura: '#F6EFE6',
      moveis(T) {
        quadroN(T, 70, 24, 26, 30, '#3A2B26', ARTE.sol); luzinhas(T); neon(T, 102, 26);
        quadroO(T, 18, 26, 22, 18, '#8A5A34', ARTE.onda); quadroO(T, 60, 28, 16, 20, '#FFFFFF', ARTE.graao); quadroO(T, 108, 0, 22, 42, '#7B4A20', ARTE.porta);
        M.violao(T, 12, 14); M.cama(T, 0, 40); M.aparador(T, 1, 26, 13, 12, 10, '#A9683A'); T.objeto(); M.luminaria(T, 7, 32, 12, '#FFD98A');
      }
    },
    { // 2. Home office (sem fixos)
      piso: ['tabuas', '#E2A860'], forro: ['tijolo', '#8FD0A0'], rodape: '#F7F3E8', base: '#A8652F', topo: '#CFF5B5', tampo: '#F4E3C3', gaveta: '#E0BE8C', cadeira: '#E0497A',
      janelas: [[48, 22, 36, 32], [92, 22, 36, 32]], moldura: '#F2D6A8',
      moveis(T) {
        neon(T, 122, 44);
        quadroO(T, 34, 24, 38, 28, '#8A5A34', ARTE.kanban); relogio(T, 82, 38); quadroO(T, 112, 0, 22, 42, '#7B4A20', ARTE.porta);
      }
    },
    { // 3. Sala comercial (fixos: recepção)
      piso: ['carpete', '#93A3BC'], forro: ['lambri', '#8ED0E6'], rodape: '#FFFFFF', base: '#5E7299', topo: '#E4F1FF', tampo: '#F4F1EA', gaveta: '#C9D2E0', cadeira: '#FF6B1A',
      janelas: [[20, 28, 32, 28], [58, 28, 32, 28], [96, 28, 32, 28]], moldura: '#FFFFFF',
      moveis(T) {
        neon(T, 122, 47);
        quadroO(T, 22, 24, 40, 28, '#8A94A3', ARTE.kanban); quadroO(T, 70, 28, 26, 20, '#3A4356', ARTE.subida); quadroO(T, 112, 0, 22, 42, '#4B5467', ARTE.porta);
        M.recepcao(T, 4, 60, '#B5713A');
      }
    },
    { // 4. Escritório pequeno (fixos: recepção)
      piso: ['taco', '#E0954F'], forro: ['listras', '#FFE3B8'], rodape: '#FF6B1A', base: '#3FA9DC', vidro: true, topo: '#FFF6E2', tampo: '#FFFFFF', gaveta: '#D8DEE8', cadeira: '#3B7BDB',
      janelas: [[52, 20, 44, 36], [102, 20, 44, 36]], moldura: '#4A3A34',
      moveis(T) {
        neon(T, 1, 48);
        quadroO(T, 18, 22, 46, 32, '#8A5A34', ARTE.kanban); quadroO(T, 72, 24, 30, 26, '#2A1A20', ARTE.folha); relogio(T, 106, 46); quadroO(T, 114, 0, 22, 42, '#7B4A20', ARTE.porta);
        M.recepcao(T, 4, 60, '#8A5A34');
      }
    }
  ];
  const faseDe = dono => Math.max(0, Math.min(FASES.length - 1, (dono?.estagio || 1) - 1));

  /* ---------- móveis comprados pelo jogador ---------- */
  const DESENHA_ITEM = {
    planta: (T, px, py) => M.planta(T, px + 8, py + 8, 'costela', M.BRANCO),
    espada: (T, px, py) => M.planta(T, px + 8, py + 8, 'espada', '#E2574C', 4.2, 8),
    palmeira: (T, px, py) => M.planta(T, px + 8, py + 8, 'palmeira', M.BRANCO, 4.2, 8),
    pufe: (T, px, py) => M.poltrona(T, px + 8, py + 8, '#EFB31C'),
    caixas: (T, px, py) => M.caixas(T, px + 1, py + 2),
    cafeteira: (T, px, py, g) => M.cafe(T, px + (g ? 2 : 0), py + (g ? 0 : 2), 32, g),
    estante: (T, px, py, g) => M.estante(T, px + (g ? 2 : 0), py + (g ? 0 : 2), 32, 42, M.MAD, 3, g),
    mesinha: (T, px, py, g) => M.mesinha(T, px + 1, py + 1, M.MADC, g),
    bebedouro: (T, px, py) => M.bebedouro(T, px + 3, py + 3),
    mascote: (T, px, py) => M.caminha(T, px + 12, py + 12),
    sofa: (T, px, py, g) => M.sofa(T, px + (g ? 1 : 2), py + (g ? 2 : 1), '#E0497A', 38, g),
    arquivo: (T, px, py) => M.arquivo(T, px + 2, py + 2),
    geladeira: (T, px, py) => M.geladeira(T, px + 1, py + 2),
    impressora: (T, px, py, g) => M.impressora(T, px + 2, py + 2, g),
    cofre: (T, px, py) => M.cofre(T, px + 1, py + 1),
    servidor: (T, px, py) => M.servidor(T, px + 1, py + 2, 40),
    aquario: (T, px, py, g) => M.aquario(T, px + 3, py + 3, g),
    fliper: (T, px, py) => M.fliper(T, px + 1, py + 1),
    trofeus: (T, px, py, g) => M.trofeus(T, px + 3, py + 3, g),
    estatua: (T, px, py) => M.estatua(T, px + 1, py + 1)
  };
  const mascotePos = dono => {
    const m = (dono?.itens || []).find(i => i.item === 'mascote' && i.x !== null && i.x !== undefined);
    return m ? [m.x * PASSO_GRADE + 12, m.y * PASSO_GRADE + 12] : null;
  };

  /* ---------- quem joga, andando pela sala ---------- */
  // Uma volta pela sala, entre lugares livres sorteados, sem passar por cima dos móveis. A pessoa ocupa 2 x 2 quadrados.
  const rotas = new Map(), PASSO_MS = 420;
  function rotaDe(cfg, dono, quem = dono.id) {
    const n = dono.estagio || 1, postos = (dono.itens || []).filter(i => i.x !== null && i.x !== undefined);
    const chave = `${quem}|${n}|${postos.map(i => `${i.item}${i.x},${i.y},${i.giro || 0}`).join(';')}`;
    if (rotas.has(chave)) return rotas.get(chave);
    if (rotas.size > 20) rotas.clear();
    const { colunas: C, linhas: L } = cfg.sala, g = G.ocupacao(cfg, n, postos);
    const pode = (x, y) => x >= 0 && y >= 0 && x + 1 < C && y + 1 < L && !g[y * C + x] && !g[y * C + x + 1] && !g[(y + 1) * C + x] && !g[(y + 1) * C + x + 1];
    let s = 0; for (const ch of chave) s = (s * 31 + ch.charCodeAt(0)) % 2147483647;
    const sorte = k => P.sorte(s % 9973 + k);
    const caminho = (de, ate) => { // busca em largura, de quadrado em quadrado
      const veio = new Map([[de[1] * C + de[0], null]]), fila = [de];
      while (fila.length) {
        const [x, y] = fila.shift();
        if (x === ate[0] && y === ate[1]) { const r = []; for (let k = y * C + x; k !== null; k = veio.get(k)) r.unshift([k % C, Math.floor(k / C)]); return r; }
        for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (pode(a, b) && !veio.has(b * C + a)) { veio.set(b * C + a, y * C + x); fila.push([a, b]); }
      }
      return null;
    };
    const livres = []; for (let y = 0; y < L; y++) for (let x = 0; x < C; x++) if (pode(x, y)) livres.push([x, y]);
    let rota = null;
    if (livres.length) {
      const inicio = livres[Math.floor(sorte(1) * livres.length)], alcanca = livres.filter(c => caminho(inicio, c));
      const paradas = [inicio]; for (let k = 0; k < 5 && alcanca.length > 1; k++) paradas.push(alcanca[Math.floor(sorte(k + 2) * alcanca.length)]);
      rota = [];
      paradas.forEach((p, k) => {
        for (let e = 0; e < 6 + Math.floor(sorte(k + 20) * 10); e++) rota.push({ x: p[0], y: p[1], parado: true });
        rota.push(...caminho(p, paradas[(k + 1) % paradas.length]).slice(1, -1).map(([x, y]) => ({ x, y })));
      });
    }
    rotas.set(chave, rota);
    return rota;
  }
  // Onde a pessoa está agora: posição em u (o meio dos pés), para onde olha (0 a 3) e se está andando.
  function ondeAnda(cfg, dono, agora, quem = dono.id) {
    const rota = rotaDe(cfg, dono, quem);
    if (!rota?.length) return null;
    const i = Math.floor(agora / PASSO_MS) % rota.length, a = rota[i], b = rota[(i + 1) % rota.length], f = (agora % PASSO_MS) / PASSO_MS;
    const anda = !(a.x === b.x && a.y === b.y), dx = b.x - a.x, dy = b.y - a.y;
    const lado = !anda ? (P.sorte(i) < 0.5 ? 0 : 1) : dx > 0 ? 1 : dx < 0 ? 3 : dy > 0 ? 0 : 2;
    return { x: (a.x + dx * f + 1) * PASSO_GRADE, y: (a.y + dy * f + 1) * PASSO_GRADE, lado, anda };
  }
  function desenhaQuemJoga(saida, T, cfg, { onde, v }, passo, luzDe) {
    const V = root.Visual, [x, y] = ponto(T, onde.x, onde.y, 0);
    for (let j = -2; j <= 2; j++) for (let i = -7; i <= 7; i++) { // sombra no piso
      if ((i / 7.5) ** 2 + (j / 2.6) ** 2 > 1) continue;
      const X = Math.round(x) + i, Y = Math.round(y) + j, k = Y * T.l + X;
      if (X >= 0 && Y >= 0 && X < T.l && Y < T.a && T.grupo[k] === T.piso) saida[k] = mistura(saida[k], '#1B1020', 0.28);
    }
    const f = luzDe(V.pessoa(v, cfg.visual, onde.lado, onde.anda ? [0, 1, 0, 3][passo % 4] : 0));
    cola(saida, T, f, Math.round(x) - 12, Math.round(y) - 40, T.oy + (onde.x + onde.y) / 2);
  }

  /* ---------- estações de trabalho ---------- */
  function estacao(i) {
    const x = 28 + (i % 3) * 45, frente = i < 3, y = frente ? 36 : 80;
    return { x, y, frente, gente: frente ? [x + 10, 27] : [x + 10, 105], area: frente ? [x - 4, 16, 38, 39] : [x - 4, 76, 38, 39] };
  }
  const CANECAS = ['#FF6B1A', '#3B7BDB', '#FFC93C', '#E0497A', '#2F9455', '#FFFFFF'];
  function montaEstacao(T, cfg, dono, i, mesa, s, est) {
    const { x, y, frente, gente: [gx, gy], area } = estacao(i);
    if (!mesa) return T.tapete(T.piso, ...area, (a, b, c) => { const [, , l, p] = area, beira = a < 1.5 || b < 1.5 || a > l - 1.5 || b > p - 1.5; return beira ? (Math.floor((a < 1.5 || a > l - 1.5 ? b : a) / 4) % 2 ? tom(c, 0.55) : c) : tom(c, 0.92); });
    const tem = id => (dono.itens || []).some(it => it.item === id);
    const tela = s.fase === 'pronto' ? 'pronto' : s.problema ? 'problema' : s.fase === 'livre' ? 'parada' : G.profissaoDa(cfg, mesa.tarefa)?.tela || 'arte';
    M.cadeira(T, gx, gy, tem('cadeira-boa') ? '#FF6B1A' : est.cadeira, !frente);
    M.mesa(T, x, y, { tampo: est.tampo, gaveta: est.gaveta, pe: M.GRAFITE });
    T.objeto(); M.monitor(T, x + 14, y + (frente ? 7 : 3), 14, !frente, tela);
    if (tem('monitor')) { T.objeto(); M.monitor(T, x + 1, y + (frente ? 7 : 3), 14, !frente, s.fase === 'fazendo' ? 'grafico' : tela); }
    T.objeto(); M.teclado(T, frente ? x + 5 : x + 7, frente ? y + 1 : y + 9, 14);
    T.objeto(); M.caneca(T, x + 4, y + (frente ? 12 : 4), 14, CANECAS[i]);
    if (i % 3 === 0) { T.objeto(); M.papeis(T, x + (frente ? 20 : 21), y + (frente ? 10 : 9), 14); }
    if (i === 1) { T.objeto(); M.pato(T, x + 9, y + 11, 14); }
    if (i === 2 || i === 4) M.planta(T, x + (i === 2 ? 9 : 4), y + (i === 2 ? 11 : 10), 'broto', CANECAS[i], 1.8, 3, 14);
    if (i === 5) { T.objeto(); M.luminaria(T, x + 3, y + 10, 14, '#FFC93C'); }
  }

  /* ---------- a sala ---------- */
  const LED = cor('#6C778C');
  function montaBase(n, tema, medida = MEDIDA) {
    const noite = tema === 'noite', est = FASES[n] || FASES[0], T = new Tela(medida.l, medida.a, medida.ox, medida.oy), [tipoP, corP] = est.piso, [tipoF, corF] = est.forro, piso = M.PISOS[tipoP], forro = M.FORROS[tipoF];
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
    for (const [x, , l] of est.janelas) if (!noite) T.tapete(T.piso, x - 6, 14, l - 8, 30, (a, b, c) => Math.floor(a + b * 0.2) === Math.floor((l - 8) / 2) ? undefined : tom(c, 1.2));
    T.tapete(T.piso, 0, 0, W, 2.5, (a, b, c) => tom(c, 0.84)); T.tapete(T.piso, 0, 2.5, 2.5, D, (a, b, c) => tom(c, 0.84));
    est.moveis(T);
    return T;
  }

  function montaSala(base, cfg, dono, total, agora, noite) {
    const T = base.copia(), est = FASES[faseDe(dono)];
    for (let i = 0; i < total; i++) montaEstacao(T, cfg, dono, i, dono.mesas[i], G.situacao(dono.mesas[i], agora), est);
    for (const it of (dono.itens || [])) {
      if (it.x === null || it.x === undefined) continue;
      const desenha = DESENHA_ITEM[it.item];
      if (desenha) desenha(T, it.x * PASSO_GRADE, it.y * PASSO_GRADE, it.giro || 0);
    }
    T.leds = []; T.px.forEach((c, k) => { if (c === LED && T.face[k] === ESQ) T.leds.push(k); });
    return T.fecha(noite);
  }

  /* ---------- o que se mexe ---------- */
  const escuras = new Map();
  const deNoite = f => { if (!escuras.has(f)) escuras.set(f, { ...f, px: f.px.map(c => c && (255 << 24 | Math.min(255, (c >> 16 & 255) * 0.95) << 16 | (c >> 8 & 255) * 0.76 << 8 | (c & 255) * 0.72) >>> 0) }); return escuras.get(f); };
  const BARRA = figura([' KKKKKKKKKKKKKKKKKKKKKKKKKK', ...Array(4).fill('KwwwwwwwwwwwwwwwwwwwwwwwwwwK'), ' KKKKKKKKKKKKKKKKKKKKKKKKKK'].map(x => x.trimEnd()), { K: cor(B.TINTA), w: cor('#FFFFFF') });

  function quadro(saida, T, cfg, dono, total, acesas, perto, agora, passo, noite, colocar = null) {
    saida.set(T.pronta);
    const luzDe = f => noite ? deNoite(f) : f;
    Mundo.anima(saida, T, passo, luzDe);

    const acende = (i, c, forca) => T.varre(T.ox - D, T.oy, T.ox + W, T.oy + (W + D) / 2, (k, x, y) => {
      if (T.grupo[k] !== T.piso || T.face[k] !== TOPO) return;
      const [ax, ay, l, p] = estacao(i).area, a = x - ax, b = y - ay; if (a < 0 || b < 0 || a >= l || b >= p) return;
      saida[k] = a < 2 || b < 2 || a >= l - 2 || b >= p - 2 ? cor(c) : mistura(T.pronta[k], c, forca);
    });
    for (const i of acesas) acende(i, '#FF6B1A', 0.26);
    if (perto !== null && perto < total) acende(perto, '#FFFFFF', 0.25);

    if (colocar && cfg) {
      const postos = (dono.itens || []).filter(it => it.x !== null && it.x !== undefined && it.id !== colocar.id);
      const hv = colocar.hover;
      const area = hv ? G.area(cfg, { item: colocar.item, x: hv[0], y: hv[1], giro: colocar.giro }) : null;
      const ok = hv ? G.cabe(cfg, dono.estagio || 1, postos, { item: colocar.item, x: hv[0], y: hv[1], giro: colocar.giro }) : false;
      T.varre(T.ox - D, T.oy, T.ox + W, T.oy + (W + D) / 2, (k, x, y) => {
        if (T.grupo[k] !== T.piso || T.face[k] !== TOPO) return;
        const gx = Math.floor(x / PASSO_GRADE), gy = Math.floor(y / PASSO_GRADE);
        if (gx < 0 || gy < 0 || gx >= cfg.sala.colunas || gy >= cfg.sala.linhas) return;
        if (x % PASSO_GRADE < 0.7 || y % PASSO_GRADE < 0.7) saida[k] = mistura(saida[k], '#FFFFFF', 0.18);
        if (area && gx >= area[0] && gx < area[0] + area[2] && gy >= area[1] && gy < area[1] + area[3]) {
          saida[k] = mistura(saida[k], ok ? '#35B45C' : '#E2574C', 0.55);
        }
      });
    }

    for (const k of T.leds) if (P.sorte(k + Math.floor(passo / 4)) < 0.32) saida[k] = cor(P.sorte(k * 3) < 0.7 ? '#5BF08A' : '#FFD23C');

    const posCao = mascotePos(dono);
    if (posCao) {
      const [x, y] = ponto(T, posCao[0], posCao[1], 3), f = luzDe(B.cao(Math.floor(passo / 2) % 2));
      cola(saida, T, f, Math.round(x - 11), Math.round(y - 17), y + 30);
    }

    // Quem joga anda pela sala (no escritório dos vizinhos do bairro, não), com quem estiver de visita. Cada um entra
    // na ordem certa entre a equipe: quem está mais para trás é desenhado antes.
    const gente = dono.real !== false && cfg.visual && root.Visual
      ? [dono, ...(dono.visitantes || [])].filter(p => p.id).map(p => ({ onde: ondeAnda(cfg, dono, agora, p.id), v: p.visual ?? root.Visual.sorteado(cfg.visual, p.id) })).filter(p => p.onde).sort((a, b) => a.onde.x + a.onde.y - b.onde.x - b.onde.y)
      : [];
    let g = 0;
    const porCima = [];
    for (let i = 0; i < total; i++) {
      const e = estacao(i), mesa = dono.mesas[i], [gx, gy] = e.gente, s = G.situacao(mesa, agora), [x, y] = ponto(T, gx, gy, 9), X = Math.round(x - 8), Y = Math.round(y - 24);
      while (g < gente.length && gente[g].onde.x + gente[g].onde.y < gx + gy) desenhaQuemJoga(saida, T, cfg, gente[g++], passo, luzDe);
      if (mesa === undefined) { const [cx, cy] = ponto(T, e.area[0] + e.area[2] / 2, e.area[1] + e.area[3] / 2); porCima.push(['cadeado', cx, Math.round(cy) - 2, i]); continue; }
      const digita = s.fase === 'fazendo' && !s.problema;
      const traco = tracoDe(EQUIPE[i % EQUIPE.length]);
      const f = luzDe(B.pessoa(traco, e.frente ? 'frente' : 'costas', digita ? Math.floor(passo / 2 + i) % 2 : 0));
      cola(saida, T, f, X, Y - (!digita && Math.floor(passo / 5 + i) % 4 === 0 ? 1 : 0), T.oy + (gx + gy) / 2);
      if (s.fase === 'livre') porCima.push(['mais', x, Y, i]);
      else if (s.fase === 'pronto') porCima.push(['pronto', x, Y, i]);
      else if (s.problema) porCima.push([s.problema.tipo, x, Y, i]);
      else porCima.push([s.andou, x, Y, i]);
    }
    while (g < gente.length) desenhaQuemJoga(saida, T, cfg, gente[g++], passo, luzDe);
    for (const [tipo, x, y, i] of porCima.sort((a, b) => a[2] - b[2])) {
      if (typeof tipo === 'number') {
        const X = Math.round(x) - 14, Y = y - 8; cola(saida, T, BARRA, X, Y);
        for (let b = 0; b < 4; b++) for (let a = 0; a < Math.round(26 * tipo); a++) { const k = (Y + 1 + b) * T.l + X + 1 + a; if (k >= 0 && k < saida.length) saida[k] = b === 0 ? cor('#8CC4FF') : b === 3 ? cor('#1B57A8') : cor('#3B8BEB'); }
      } else cola(saida, T, B.balao(tipo), Math.round(x) - 8, y - 18 + (Math.floor(passo / 3 + i) % 2));
    }
  }

  /* ---------- no navegador ---------- */
  const enderecos = new Map();
  function imagem(f) {
    if (!enderecos.has(f)) {
      const c = document.createElement('canvas'); c.width = f.l; c.height = f.a;
      c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(f.px.buffer.slice(0)), f.l, f.a), 0, 0);
      enderecos.set(f, c.toDataURL());
    }
    return enderecos.get(f);
  }
  const rosto = id => `<span class="rosto"><img src="${imagem(B.retrato(tracoDe(id)))}" width="54" height="54" alt=""></span>`;
  const icone = nome => { const f = B.icone(nome); return `<img class="icone" src="${imagem(f)}" width="${f.l * 2}" height="${f.a * 2}" alt="">`; };
  const balao = (tipo, escala = 2) => { const f = B.balao(tipo); return `<img class="icone" src="${imagem(f)}" width="${f.l * escala}" height="${f.a * escala}" alt="">`; };

  const capas = {};
  const capa = (cfg, tarefaId) => {
    const tipo = G.profissaoDa(cfg, tarefaId)?.tela || 'arte';
    const arte = M.TELAS[tipo] || M.TELAS.arte;
    const f = capas[tipo] ??= { l: 15, a: 12, px: Uint32Array.from({ length: 180 }, (_, i) => { const x = i % 15, y = Math.floor(i / 15); return y === 0 || x === 0 || x === 14 || y === 10 ? cor('#2F3440') : y === 11 ? (x > 4 && x < 10 ? cor('#8A94A3') : 0) : cor(arte(x - 1, y - 1)); }) };
    return `<img class="icone" src="${imagem(f)}" width="45" height="36" alt="">`;
  };

  function seta(nome) {
    const f = B.icone(nome), c = document.createElement('canvas'); c.width = f.l * 2; c.height = f.a * 2;
    const x = c.getContext('2d'), i = new Image(); i.src = imagem(f);
    return i.decode().then(() => { x.imageSmoothingEnabled = false; x.drawImage(i, 0, 0, c.width, c.height); return c.toDataURL(); });
  }

  function alvos(cfg, dono, total, aberta, agora, interativos) {
    const m = cena.medida;
    const mesasSvg = Array.from({ length: total }, (_, i) => {
      const e = estacao(i), [x, y, l, p] = e.area, mesa = dono.mesas[i], s = G.situacao(mesa, agora), [gx, gy] = ponto(m, ...e.gente, 9);
      const nomeTarefa = mesa ? G.tarefa(cfg, mesa.tarefa)?.nome || mesa.tarefa : '';
      const rotulo = mesa === undefined ? 'ainda não aberta' : s.fase === 'livre' ? 'livre' : nomeTarefa + (s.fase === 'pronto' ? ', pronto' : `, faltam ${tempo(s.falta)}${s.problema ? '. ' + cfg.problemas.tipos[s.problema.tipo].nome : ''}`);
      const chao = [[x, y], [x + l, y], [x + l, y + p], [x, y + p]].map(c => ponto(m, ...c).join()).join(' ');
      return `<g class="mesa" role="button" tabindex="0" data-mesa="${i}" aria-expanded="${aberta === i}" aria-label="Mesa ${i + 1}: ${rotulo}"><rect x="${gx - 14}" y="${gy - 43}" width="${e.frente ? 44 : 50}" height="56"/><polygon class="marcacao" points="${chao}"/></g>`;
    }).join('');
    if (!interativos || !cfg) return mesasSvg;
    const itensSvg = (dono.itens || []).flatMap(it => {
      if (it.x === null || it.x === undefined) return [];
      const def = G.item(cfg, it.item);
      if (!def?.acao) return [];
      const [gx, gy, gl, gp] = G.area(cfg, it);
      const [cx, cy] = ponto(m, (gx + gl / 2) * PASSO_GRADE, (gy + gp / 2) * PASSO_GRADE, 10);
      return [`<g class="mesa" role="button" tabindex="0" data-item-acao="${def.acao}" data-item-id="${it.id}" aria-label="${def.nome}: ${def.diz}"><rect x="${cx - 16}" y="${cy - 18}" width="32" height="32"/></g>`];
    }).join('');
    return mesasSvg + itensSvg;
  }

  let cena = null, passo = 0;
  const calmo = root.matchMedia?.('(prefers-reduced-motion: reduce)');
  function pinta() {
    if (!cena?.dono || !cena?.cfg) return;
    const { ctx, medida, cfg, dono, total, acesas, perto, hora, colocar } = cena, agora = hora(), tema = document.documentElement.dataset.tema, noite = tema === 'noite', fase = faseDe(dono);
    const base = [fase, tema, ...Object.values(medida)].join('|');
    if (cena.chaveBase !== base) { cena.chaveBase = base; cena.base = montaBase(fase, tema, medida); cena.chave = ''; }
    const itensChave = (dono.itens || []).map(i => `${i.id}:${i.item}:${i.x ?? ''},${i.y ?? ''}:${i.giro ?? 0}`).join(';');
    const chave = [total, itensChave, ...dono.mesas.map(m => { const s = G.situacao(m, agora); return (m?.tarefa || '') + s.fase + (s.problema?.tipo || ''); })].join('|');
    if (cena.chave !== chave) { cena.chave = chave; cena.tela = montaSala(cena.base, cfg, dono, total, agora, noite); }
    quadro(new Uint32Array(cena.img.data.buffer), cena.tela, cfg, dono, total, acesas, perto, agora, passo, noite, colocar);
    ctx.putImageData(cena.img, 0, 0);
  }

  function ajusta() {
    const { raiz, canvas, svg } = cena, l = raiz.clientWidth, a = raiz.clientHeight, dpr = root.devicePixelRatio || 1; if (!l || !a) return false;
    const cabe = Math.max(0.8, Math.min(l / (W + D + 12), (a - Math.min(110, a * 0.18)) / 226)), certo = Math.floor(cabe * dpr) / dpr, k = certo >= cabe * 0.66 ? certo : cabe;
    const m = { l: Math.ceil(l / k), a: Math.ceil(a / k) }, pe = 76 / k;
    m.ox = Math.round(m.l / 2 - (W - D) / 2 + 2); m.oy = Math.round((m.a - pe) / 2 - (W + D) / 4 + H / 2 - 2);
    Object.assign(cena, { medida: m, escala: k, img: new ImageData(m.l, m.a) });
    Object.assign(canvas, { width: m.l, height: m.a });
    for (const el of [canvas, svg]) Object.assign(el.style, { width: m.l * k + 'px', height: m.a * k + 'px' });
    svg.setAttribute('viewBox', `0 0 ${m.l} ${m.a}`);
    return true;
  }

  function telaParaGrade(clientX, clientY) {
    if (!cena?.medida) return null;
    const rect = cena.canvas.getBoundingClientRect();
    const px = (clientX - rect.left) / cena.escala;
    const py = (clientY - rect.top) / cena.escala;
    const dx = px - cena.medida.ox, dy = py - cena.medida.oy;
    const X = dy + dx / 2, Y = dy - dx / 2;
    return [Math.floor(X / PASSO_GRADE), Math.floor(Y / PASSO_GRADE)];
  }

  function palco(raiz, hora, aoMudar, aoApontar) {
    const canvas = raiz.querySelector('canvas'), svg = raiz.querySelector('svg');
    cena = { raiz, canvas, svg, hora, ctx: canvas.getContext('2d'), perto: null, colocar: null };
    const aponta = e => { const m = e.target.closest?.('[data-mesa]'), n = m && e.type !== 'pointerleave' && e.type !== 'focusout' ? +m.dataset.mesa : null; if (n !== cena.perto) { cena.perto = n; aoApontar(n); pinta(); } };
    for (const tipo of ['pointerover', 'pointerleave', 'focusin', 'focusout']) raiz.addEventListener(tipo, aponta);
    ajusta(); new ResizeObserver(() => { const { l, a } = cena.medida || {}; ajusta(); if (cena.medida.l !== l || cena.medida.a !== a) aoMudar(); }).observe(raiz);
    setInterval(() => { if (!document.hidden && !calmo?.matches) { passo++; pinta(); } }, 170);
  }

  function mostra(cfg, dono, total, aberta, acesas, colocar = null, interativos = false) {
    Object.assign(cena, { cfg, dono, total, acesas, colocar });
    const foco = document.activeElement?.closest?.('[data-mesa],[data-item-acao]')?.dataset;
    const marca = foco?.mesa !== undefined ? `[data-mesa="${foco.mesa}"]` : foco?.itemId ? `[data-item-id="${foco.itemId}"]` : null;
    cena.svg.innerHTML = alvos(cfg, dono, total, aberta, cena.hora(), interativos && !colocar);
    if (marca) cena.svg.querySelector(marca)?.focus({ preventScroll: true });
    pinta();
  }

  function ondeFica(i) { const [x, y] = ponto(cena.medida, ...estacao(i).gente, 20); return [x * cena.escala, y * cena.escala]; }

  root.Desenho = { rosto, icone, balao, capa, seta, palco, mostra, ondeFica, telaParaGrade, pinta, tempo, montaBase, montaSala, quadro, ondeAnda, PASSO_GRADE, L, A };
})(globalThis);
