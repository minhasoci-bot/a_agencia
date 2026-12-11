// O visual de cada jogador: uma pessoa em pé, montada em camadas de pixel art. Tudo original, desenhado ponto a ponto.
// Cada camada é uma máscara; o motor passa o contorno escuro em volta de cada uma (é o que separa braço de tronco,
// cabelo de testa) e dá volume sozinho: luz em cima à esquerda, sombra na direita.
//
// Desenho em "coordenadas de projeto": a cabeça vai das colunas 3 a 18 e das linhas 2 a 15; o pé termina na linha 37.
// Quatro lados: 0 olha para baixo à esquerda, 1 para baixo à direita, 2 de costas para cima à direita, 3 de costas para
// cima à esquerda. Os lados 1 e 3 são os 0 e 2 no espelho, com a luz no mesmo lugar.
(function (root) {
  const { cor, tom, mistura } = root.Pixel;
  const L = 24, A = 44, X0 = 1, Y0 = 3, TINTA = cor('#2A1A20');
  const ORDEM = [1, 0, 3, 2]; // girar no provador

  /* ---------- máscaras ---------- */
  const nova = () => new Uint8Array(L * A);
  const dentro = (x, y) => x >= 0 && x < L && y >= 0 && y < A;
  const pos = (x, y, esp) => { const X = x + X0, Y = y + Y0; return dentro(X, Y) ? Y * L + (esp ? L - 1 - X : X) : -1; };
  function ret(m, x0, y0, x1, y1, esp) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = pos(x, y, esp); if (k >= 0) m[k] = 1; } return m; }
  // linhas: texto de projeto a partir da linha y; letras: quais caracteres contam.
  function texto(m, linhas, y, letras, esp) {
    linhas.forEach((s, j) => { for (let x = 0; x < s.length; x++) if (letras.includes(s[x])) { const k = pos(x, y + j, esp); if (k >= 0) m[k] = 1; } });
    return m;
  }
  const soma = (...ms) => { const m = nova(); for (const a of ms) for (let i = 0; i < m.length; i++) m[i] |= a[i]; return m; };
  const tira = (a, b) => a.map((v, i) => v && !b[i] ? 1 : 0);
  const corta = (a, b) => a.map((v, i) => v && b[i] ? 1 : 0);
  const vazia = m => !m.some(Boolean);

  // Contorno em volta (só para fora da máscara), depois o preenchimento com volume.
  function pinta(px, m, base, { anel = true, volume = true } = {}) {
    const c = cor(base), luz = tom(base, 1.22), sombra = tom(base, 0.76), tem = (x, y) => dentro(x, y) && m[y * L + x];
    if (anel) for (let y = 0; y < A; y++) for (let x = 0; x < L; x++)
      if (!m[y * L + x] && (tem(x - 1, y) || tem(x + 1, y) || tem(x, y - 1) || tem(x, y + 1))) px[y * L + x] = TINTA;
    for (let y = 0; y < A; y++) for (let x = 0; x < L; x++) if (m[y * L + x])
      px[y * L + x] = !volume ? c : !tem(x + 1, y) || !tem(x + 2, y) && tem(x - 2, y) || !tem(x + 1, y + 1) && !tem(x, y + 1) ? sombra : !tem(x - 1, y) || !tem(x, y - 1) ? luz : c;
  }
  const ponto = (px, x, y, c, esp) => { const k = pos(x, y, esp); if (k >= 0) px[k] = cor(c); };

  /* ---------- cabeça ---------- */
  const CABECA = ['.....ssssss', '...ssssssssss', '..ssssssssssss', '.ssssssssssssss', '.ssssssssssssss', 'ssssssssssssssss', 'ssssssssssssssss', 'ssssssssssssssss', 'ssssssssssssssss', 'ssssssssssssssss', '.ssssssssssssss', '.ssssssssssssss', '..ssssssssssss', '....ssssssss'].map(s => '...' + s);
  const cabeca = esp => texto(nova(), CABECA, 2, 's', esp);

  // Cabelos: h fica na frente da cabeça; b fica atrás do corpo (e, de costas, por cima dele). nuca: até onde o cabelo
  // cobre a cabeça vista de costas. costas: máscara própria para o lado de trás, quando a regra geral não serve.
  const CABELOS = {
    curto: { y: 1, nuca: 13, l: ['.......hhhhhhhh', '.....hhhhhhhhhhhh', '....hhhhhhhhhhhhhh', '...hhhhhhhhhhhhhhhh', '...hhhhhhhhhhhhhhhhh', '...hhhhhhhhhhhhhhhhh', '...hh.hhhh..hhhhhhhh', '...h.........hhhhhhh', '..............hhhhhh', '...............hhhhh', '................hhh'] },
    longo: { y: 1, nuca: 15, l: ['.......hhhhhhhh', '.....hhhhhhhhhhhh', '....hhhhhhhhhhhhhh', '...hhhhhhhhhhhhhhhh', '..hhhhhhhhhhhhhhhhhh', '..hhhhhhhhhhhhhhhhhh', '..hhhhhhh...hhhhhhhh', '..hhh.........hhhhhh', '..hh...........hhhhh', '..hh...........hhhhh', '..hh...........hhhhh', '..hhbbbbbbbbbbbhhhhh', '..hhbbbbbbbbbbbbhhhh', '..bbbbbbbbbbbbbbbbbb', '..bbbbbbbbbbbbbbbbbb', '..bbbbbbbbbbbbbbbbbb', '..bbbbbbbbbbbbbbbbbb', '..bbbbbbbbbbbbbbbbbb', '..bbbbbbbbbbbbbbbbbb', '...bbbbbbbbbbbbbbbb', '....bbbbbbbbbbbbbb'] },
    espetado: { y: -2, nuca: 12, l: ['......h...h...h', '......hh..hh..hh.h', '.....hhh.hhhhhhhhh', '....hhhhhhhhhhhhhhh', '...hhhhhhhhhhhhhhhhh', '..hhhhhhhhhhhhhhhhhh', '...hhhhhhhhhhhhhhhhhh', '...hhhhhhhhhhhhhhhhh', '...hh.hh.hhhhhhhhhhh', '...h......h..hhhhhhh', '..............hhhhhh', '...............hhhhh', '................hhh'] },
    franja: { y: 1, nuca: 14, l: ['.......hhhhhhhh', '.....hhhhhhhhhhhh', '....hhhhhhhhhhhhhh', '...hhhhhhhhhhhhhhhh', '..hhhhhhhhhhhhhhhhhh', '..hhhhhhhhhhhhhhhhhh', '..hhhhhhhhhhhhhhhhhh', '..hhhhhhhhhhhhhhhhhh', '..hh...........hhhhh', '..hh...........hhhhh', '..hh...........hhhhh', '..hh...........hhhhh', '..hhh.........hhhhhh', '...hh..........hhhh'] },
    coque: { y: -2, nuca: 13, l: ['.........hhhh', '........hhhhhh', '........hhhhhh', '.......hhhhhhhh', '.....hhhhhhhhhhhh', '....hhhhhhhhhhhhhh', '...hhhhhhhhhhhhhhhh', '...hhhhhhhhhhhhhhhhh', '...hhhhhhhhhhhhhhhhh', '...hhh........hhhhhh', '...h...........hhhhh', '...............hhhhh', '................hhhh', '................hhh'] },
    rabo: {
      y: 1, nuca: 13, l: ['.......hhhhhhhh', '.....hhhhhhhhhhhh', '....hhhhhhhhhhhhhh', '...hhhhhhhhhhhhhhhh', '...hhhhhhhhhhhhhhhhh', '...hhhhhhhhhhhhhhhhh', '...hhh........hhhhhhb', '...h...........hhhhhbb', '...............hhhhhbb', '................hhhhbb', '................hhh.bb', '....................bb', '...................bb', '...................bb', '...................bb', '..................bb'],
      costas: { y: 1, l: ['.......hhhhhhhh', '.....hhhhhhhhhhhh', '....hhhhhhhhhhhhhh', '...hhhhhhhhhhhhhhhh', '...hhhhhhhhhhhhhhhh', '...hhhhhhhhhhhhhhhh', '...hhhhhhhhhhhhhhhh', '...hhhhhhhhhhhhhhhh', '...hhhhhhhhhhhhhhhh', '...hhhhhhhhhhhhhhhh', '....hhhhhbbhhhhhhh', '....hhhhhbbhhhhhh', '......hhhbbhhhh', '.........bb', '.........bb', '.........bb', '........bb'] }
    },
    black: { y: -2, nuca: 13, l: ['......hhhhhhhhh', '....hhhhhhhhhhhhh', '...hhhhhhhhhhhhhhhh', '..hhhhhhhhhhhhhhhhhh', '.hhhhhhhhhhhhhhhhhhhh', '.hhhhhhhhhhhhhhhhhhhh', 'hhhhhhhhhhhhhhhhhhhhhh', 'hhhhhhhhhhhhhhhhhhhhhh', 'hhhhhhhhhhhhhhhhhhhhhh', 'hhhhhhhhhhhhhhhhhhhhhh', 'hhhh.........hhhhhhhhh', 'hhh...........hhhhhhhh', '.hh...........hhhhhhh', '.hh...........hhhhhhh', '..h...........hhhhhh', '...............hhhh'] },
    moicano: { y: -2, nuca: -9, l: ['.........hhh', '........hhhh', '........hhhhh', '.......hhhhhh', '.......hhhhhhh', '........hhhhhh', '.........hhhhh', '..........hhh'], costas: { y: -2, l: ['.........hhh', '.........hhhh', '........hhhhh', '........hhhhh', '........hhhhh', '........hhhhh', '........hhhhh', '........hhhhh', '........hhhhh', '.........hhhh', '.........hhhh', '..........hhh'] } },
    careca: { y: 0, nuca: -9, l: [] }
  };

  // Chapéus: c é a copa, a é a aba ou a faixa. base: o cabelo acima desta linha, fora do chapéu, some.
  const CHAPEUS = {
    bone: { y: 1, base: 6, l: ['.......cccccccc', '.....cccccccccccc', '....cccccccccccccc', '...ccccccccccccccccc', '...cccccccccccccccccc', 'aaaaaaaaaacccccccccc', '..aaaaaa'], costas: { y: 1, l: ['.......cccccccc', '.....cccccccccccc', '....cccccccccccccc', '...cccccccccccccccc', '...cccccccccccccccc', '...cccccc..cccccccc', '....aaaaaaaaaaaaaa'] } },
    gorro: { y: 0, base: 6, l: ['..........c', '.......cccccccc', '.....cccccccccccc', '....cccccccccccccc', '...cccccccccccccccc', '..aaaaaaaaaaaaaaaaaa', '..aaaaaaaaaaaaaaaaaa'] },
    chapeu: { y: -1, base: 3, l: ['........cccccc', '.......cccccccc', '......cccccccccc', '......aaaaaaaaaa', 'cccccccccccccccccccccc'] },
    fone: { y: 0, base: -9, l: ['.......cccccccc', '.....cc........cc', '....c............c', '...c..............c', '..c................c', '..c................c', '..c................c', '..c...............aaa', '.aa..............aaaa', '.aa..............aaaa', '.aa..............aaaa', '................aaa'] }
  };

  /* ---------- corpo ---------- */
  const CIMAS = ['camiseta', 'regata', 'manga', 'moletom', 'social', 'jaqueta', 'vestido'];
  // Uma perna levanta no passo 1, a outra no 3.
  function pernas(passo, esp) {
    const e = passo === 1 ? 1 : 0, d = passo === 3 ? 1 : 0;
    return { e: ret(nova(), 6, 28, 9, 37 - e, esp), d: ret(nova(), 12, 28, 15, 37 - d, esp), le: e, ld: d };
  }
  function sapato(tipo, x0, x1, sobe, esp) {
    const fim = 37 - sobe, m = nova();
    if (tipo === 'bota') ret(m, x0, 32 - sobe, x1, fim, esp);
    else if (tipo === 'tenis') ret(m, x0, 35 - sobe, x1, fim, esp);
    else if (tipo === 'sapato') ret(m, x0, 36 - sobe, x1, fim, esp);
    else if (tipo === 'chinelo') ret(m, x0, fim, x1, fim, esp);
    return m;
  }

  /* ---------- a pessoa ---------- */
  // v: o visual (veja config.visual.padrao). cfg: config.visual, com as paletas. lado: 0 a 3. passo: 0 a 3.
  function montar(v, cfg, lado = 0, passo = 0) {
    const esp = lado === 1 || lado === 3, costas = lado >= 2, px = new Uint32Array(L * A);
    const pele = cfg.peles[v.pele] ?? cfg.peles[0], cab = cfg.cabelos[v.corCabelo] ?? cfg.cabelos[0];
    const roupa = i => cfg.roupas[i] ?? cfg.roupas[0];
    const cima = CIMAS.includes(v.cima) ? v.cima : 'camiseta', corCima = roupa(v.corCima), corBaixo = roupa(v.corBaixo);
    const estilo = CABELOS[v.cabelo] ?? CABELOS.curto, chapeu = CHAPEUS[v.chapeu];
    const H = cabeca(esp);

    // O cabelo, separado em frente (h) e trás (b). De costas, a regra: a cabeça até a nuca, mais o que sai dela.
    let frente = texto(nova(), estilo.l, estilo.y, 'h', esp), tras = texto(nova(), estilo.l, estilo.y, 'b', esp);
    if (costas) {
      if (estilo.costas) { frente = texto(nova(), estilo.costas.l, estilo.costas.y, 'h', esp); tras = texto(nova(), estilo.costas.l, estilo.costas.y, 'b', esp); }
      else frente = soma(tira(frente, H), corta(H, ret(nova(), -9, -9, 30, estilo.nuca, esp)));
    }
    let copa = null, aba = null;
    if (chapeu) {
      const forma = costas && chapeu.costas ? chapeu.costas : chapeu;
      copa = texto(nova(), forma.l, forma.y, 'c', esp); aba = texto(nova(), forma.l, forma.y, 'a', esp);
      const acima = ret(nova(), -9, -9, 30, chapeu.base - 1, esp), chapeuTodo = soma(copa, aba);
      frente = tira(frente, tira(acima, chapeuTodo)); tras = tira(tras, acima);
    }

    if (!costas && !vazia(tras)) pinta(px, tras, cab);

    // Pernas e pés (pele), sapatos, a parte de baixo.
    const P = pernas(passo, esp);
    pinta(px, P.e, pele); pinta(px, P.d, pele);
    const pes = v.pes ?? 'tenis', corPes = roupa(v.corPes);
    for (const [x0, x1, sobe] of [[5, 9, P.le], [11, 15, P.ld]]) {
      const s = sapato(pes, x0, x1, sobe, esp);
      if (!vazia(s)) {
        pinta(px, s, corPes);
        if (pes === 'tenis') for (let x = x0; x <= x1; x++) ponto(px, x, 37 - sobe, '#F4F1EA', esp);
        if (pes === 'chinelo') ponto(px, x0 + 2, 36 - sobe, corPes, esp);
        if (pes === 'sapato') ponto(px, x0 + 1, 36 - sobe, tom(corPes, 1.5), esp);
      }
    }
    if (cima !== 'vestido') {
      const b = v.baixo ?? 'calca', quadril = ret(nova(), 6, 27, 15, 29, esp);
      const ate = { calca: 35, bermuda: 31, short: 29 }[b];
      let m;
      if (b === 'saia') { m = nova(); for (let y = 27; y <= 32; y++) { const a = Math.floor((y - 27) / 2); ret(m, 5 - a, y, 16 + a, y, esp); } }
      else m = soma(quadril, ret(nova(), 6, 27, 9, (ate ?? 35) - (ate === 35 ? P.le : 0), esp), ret(nova(), 12, 27, 15, (ate ?? 35) - (ate === 35 ? P.ld : 0), esp));
      pinta(px, m, corBaixo);
    }

    // Tronco: o capuz do moletom vai atrás do pescoço; o vestido desce até o joelho.
    if (cima === 'moletom') pinta(px, ret(nova(), 7, 16, 14, 18, esp), corCima);
    const ombro = cima === 'regata' || cima === 'vestido' ? 7 : 6;
    const tronco = soma(ret(nova(), ombro, 18, 21 - ombro, 18, esp), ret(nova(), 5, 19, 16, 27, esp));
    if (cima === 'vestido') for (let y = 28; y <= 33; y++) { const a = Math.floor((y - 28) / 2); ret(tronco, 5 - a, y, 16 + a, y, esp); }
    pinta(px, tronco, corCima);
    if (!costas) {
      if (cima === 'social') { for (const x of [8, 9, 12, 13]) ponto(px, x, 18, '#FFFFFF', esp); for (const y of [20, 22, 24, 26]) ponto(px, 10, y, tom(corCima, 0.6), esp); }
      if (cima === 'jaqueta') for (let y = 18; y <= 27; y++) { ponto(px, 10, y, '#F4F1EA', esp); ponto(px, 11, y, y % 3 ? '#F4F1EA' : '#D9D2C3', esp); }
      if (cima === 'moletom') { for (const y of [19, 20]) { ponto(px, 9, y, '#F4F1EA', esp); ponto(px, 12, y, '#F4F1EA', esp); } for (let x = 7; x <= 14; x++) ponto(px, x, 24, tom(corCima, 0.7), esp); }
      if (cima === 'vestido') for (let x = 5; x <= 16; x++) ponto(px, x, 26, tom(corCima, 0.7), esp);
    }

    // Braços: pele, e a manga por cima.
    const mangas = { camiseta: 21, manga: 27, moletom: 27, social: 27, jaqueta: 27 }[cima];
    for (const [x0, sobe] of [[3, P.ld], [17, P.le]]) {
      const dy = sobe ? 1 : 0;
      pinta(px, ret(nova(), x0, 19 + dy, x0 + 1, 29 + dy, esp), pele);
      if (mangas) pinta(px, ret(nova(), x0, 19 + dy, x0 + 1, mangas + dy, esp), corCima);
    }

    // Pescoço, cabeça e rosto.
    pinta(px, ret(nova(), 9, 15, 12, 17, esp), pele, { volume: false });
    pinta(px, H, pele);
    if (!costas) {
      const olho = v.rosto === 'surpreso' ? [9, 10, 11] : [10, 11];
      for (const x of [7, 11]) for (const y of olho) ponto(px, x, y, TINTA, esp);
      const bochecha = mistura(pele, '#E2574C', 0.32);
      ponto(px, 6, 12, bochecha, esp); ponto(px, 12, 12, bochecha, esp);
      if (v.rosto === 'sorriso') { ponto(px, 7, 12, TINTA, esp); ponto(px, 8, 13, TINTA, esp); ponto(px, 9, 13, TINTA, esp); ponto(px, 10, 12, TINTA, esp); }
      else if (v.rosto === 'surpreso') for (const [x, y] of [[8, 13], [9, 13], [8, 14], [9, 14]]) ponto(px, x, y, tom(pele, 0.45), esp);
      else { ponto(px, 8, 13, tom(pele, 0.52), esp); ponto(px, 9, 13, tom(pele, 0.52), esp); }
      const barba = { barba: [[4, 12, 5, 12], [14, 12, 17, 12], [4, 13, 6, 13], [12, 13, 17, 13], [5, 14, 16, 14], [7, 15, 14, 15]], cavanhaque: [[7, 14, 10, 15]], bigode: [[7, 12, 10, 12]] }[v.barba];
      if (barba) { const m = nova(); for (const r of barba) ret(m, ...r, esp); pinta(px, corta(m, H), cab, { anel: false }); }
      const oculos = v.oculos;
      if (oculos && oculos !== 'nenhum') {
        const aro = oculos === 'redondo' ? '#B08A3E' : TINTA, lente = oculos === 'escuro' ? '#1E2230' : null;
        for (const x0 of [5, 10]) {
          for (let x = x0; x <= x0 + 3; x++) for (const y of [9, 12]) if (oculos !== 'redondo' || (x !== x0 && x !== x0 + 3)) ponto(px, x, y, aro, esp);
          for (const y of [10, 11]) { ponto(px, x0, y, aro, esp); ponto(px, x0 + 3, y, aro, esp); if (lente) { ponto(px, x0 + 1, y, lente, esp); ponto(px, x0 + 2, y, lente, esp); } }
        }
        ponto(px, 9, 10, aro, esp); ponto(px, 14, 10, aro, esp); ponto(px, 15, 10, aro, esp);
      }
    }

    // Cabelo da frente e, de costas, o de trás por cima do corpo. Depois o chapéu.
    if (!vazia(frente)) pinta(px, frente, cab);
    if (costas && !vazia(tras)) pinta(px, corta(tras, ret(nova(), 4, -9, 17, 40, esp)), cab);
    if (chapeu) { const corChapeu = roupa(v.corChapeu); pinta(px, copa, corChapeu); if (!vazia(aba)) pinta(px, aba, tom(corChapeu, 0.8)); }
    return { l: L, a: A, px };
  }

  const feitas = new Map();
  const chave = v => JSON.stringify(v);
  // Guarda as figuras já montadas: o escritório repinta muitas vezes por segundo.
  function pessoa(v, cfg, lado = 0, passo = 0) {
    const k = `${chave(v)}/${lado}/${passo}`;
    if (!feitas.has(k)) { if (feitas.size > 400) feitas.clear(); feitas.set(k, montar(v, cfg, lado, passo)); }
    return feitas.get(k);
  }
  // Rosto e ombros, 24 x 24, para listas e perfil.
  function retrato(v, cfg, fundo = '#BFDDFB') {
    const k = `${chave(v)}/retrato/${fundo}`;
    if (!feitas.has(k)) {
      const f = pessoa(v, cfg, 0, 0), px = new Uint32Array(24 * 24), claro = tom(fundo, 1.45), escuro = cor(fundo);
      for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) { const c = f.px[(y + 1) * L + x]; px[y * 24 + x] = c || (x + y < 22 ? claro : escuro); }
      feitas.set(k, { l: 24, a: 24, px });
    }
    return feitas.get(k);
  }

  // Um visual para quem ainda não montou o seu, tirado do identificador: cada um nasce diferente.
  function sorteado(cfg, semente) {
    let h = 7; const prox = n => { for (const ch of String(semente)) h = (h * 31 + ch.charCodeAt(0)) % 999983; h = (h * 1103 + 12345) % 999983; return h % n; };
    const p = cfg.partes, um = lista => lista[prox(lista.length)];
    const v = {
      pele: prox(cfg.peles.length), rosto: um(p.rosto), cabelo: um(p.cabelo.filter(c => c !== 'careca')), corCabelo: prox(10),
      cima: um(p.cima), corCima: prox(cfg.roupas.length), baixo: um(p.baixo), corBaixo: prox(cfg.roupas.length),
      pes: um(p.pes.filter(x => x !== 'chinelo')), corPes: prox(cfg.roupas.length), chapeu: 'nenhum', corChapeu: 0, oculos: 'nenhum', barba: 'nenhuma'
    };
    if (prox(5) === 0) v.oculos = um(p.oculos.filter(x => x !== 'nenhum'));
    if (prox(6) === 0) { v.chapeu = um(p.chapeu.filter(x => x !== 'nenhum')); v.corChapeu = prox(cfg.roupas.length); }
    return v;
  }

  root.Visual = { L, A, ORDEM, CABELOS, CHAPEUS, CIMAS, montar, pessoa, retrato, sorteado };
})(globalThis);
