// Gente, cachorro, balões e ícones: figuras desenhadas ponto a ponto. Tudo original, no espírito dos mundos em pixel art.
(function (root) {
  const { figura, tom, cor, cola } = root.Pixel;
  const PELE = ['#F6CFAE', '#E0A67B', '#B0744A', '#82522F', '#EDBB91'];
  const CABELO = ['#4A332A', '#74482A', '#C07A34', '#37323F', '#A7A7B2', '#D8562F'];
  const ROUPA = ['#FF6B1A', '#3B7BDB', '#2F9455', '#8F52CC', '#E0497A', '#EFB31C'];
  const FUNDO = ['#BFDDFB', '#FFD9B8', '#CDEBC6', '#F6CBE0', '#FFE79A', '#D6CFF8'];
  const TINTA = '#2A1A20';

  // K contorno · h H d cabelo, claro e escuro · s S pele e sombra · m boca · r bochecha · c C l roupa, sombra e luz
  const CABECA = {
    frente: [
      ['.....KKKKKK', '...KKhhhhhhKK', '..KhhHHHhhhhhK', '.KhhHhhhhhhhhhK', '.KhhhhhhhhhhhdK', 'KhhhhhhhhhhhhddK', 'KhhshhhshhhhhddK', 'KhsssssssshhhddK', 'KssssssssssssddK', 'KssKsssKssssSSdK', 'KssKsssKssssSSK', 'KrsssssrsssssSK', '.KsssmmssssSSK', '..KKsssssSSKK', '....KKKKKKK'],
      ['.....KKKKKK', '...KKhhhhhhKK', '..KhhHHHhhhhhK', '.KhhHhhhhhhhhhK', '.KhhhhhhhhhhhhK', 'KhhhhhhhhhhhhhdK', 'KhhhsshhhhhhhhdK', 'KhhsssssshhhhddK', 'KhssssssssshhddK', 'KhsKsssKssshhddK', 'KhsKsssKssshhddK', 'KrsssssrssshhddK', 'KhKssmmsssKhhddK', 'KhhKKsssKKhhhddK', '.KhhKKKKKhhhddK', '.KhhK...KhhhddK', '..KK.....KhhdK', '..........KKK'],
      ['...KKK.KKK.KK', '..KhhhKhhhKhhK', '.KhhHhhhhhhhhK', 'KhhHHhhhhhhhhhhK', 'KhhhhhhhhhhhhhdK', 'KhhhhhhhhhhhhddK', 'KhhshhhshhhhhhdK', 'KhhsssssshhhhddK', 'KhsssssssshhhddK', 'KhsKsssKssssddK', '.KsKsssKssssSK', '.KrssssrsssSSK', '..KsssmmsssSK', '...KKssssSKK', '.....KKKKK'],
      ['.....KKKKKK', '...KKhhhhhhKK', '..KhhHHhhhhhhK', '.KhhhhhhhhhhhhK', '.KhhhhhhhhhhhdK', 'KhhhhhhhhhhhhddK', 'KhsssssssshhhddK', 'KssssssssssshddK', 'KssssssssssssddK', 'KssKsssKssssSSdK', 'KssKsssKssssSSK', 'KhhssssshhhhhSK', '.KhhhmmhhhhhhK', '..KKhhhhhhhKK', '....KKKKKKK']
    ],
    costas: [
      ['.....KKKKKK', '...KKhhhhhhKK', '..KhhhhhHHhhhK', '.KhhhhhhhhHhhhK', '.KhhhhhhhhhhhhK', 'KdhhhhhhhhhhhhhK', 'KdhhhhhhhhhhhhhK', 'KddhhhhhhhhhhhhK', 'KddhhhhhhhhhhsK', '.KddhhhhhhhhhsK', '.KSddhhhhhhhhK', '..KddddhhhhhhK', '...KKSsssssKK', '.....KKKKKK'],
      ['.....KKKKKK', '...KKhhhhhhKK', '..KhhhhhHHhhhK', '.KhhhhhhhhHhhhK', '.KhhhhhhhhhhhhK', 'KdhhhhhhhhhhhhhK', 'KdhhhhhhhhhhhhhK', 'KddhhhhhhhhhhhhK', 'KddhhhhhhhhhhhhK', 'KddhhhhhhhhhhhhK', 'KddhhhhhhhhhhhK', 'KddhhhhhhhhhhhK', '.KddhhhhhhhhhhK', '.KddhhhhhhhhhhK', '.KddhhhhhhhhhhK', '.KddhhhhhhhhhK', '..KddhhhhhhhK', '...KKdhhhhKK', '.....KKKKK'],
      ['...KKK.KKK.KK', '..KhhhKhhhKhhK', '.KhhhhhhHHhhhK', 'KdhhhhhhhhHhhhhK', 'KdhhhhhhhhhhhhhK', 'KddhhhhhhhhhhhhK', 'KdhhhhhhhhhhhhhK', 'KddhhhhhhhhhhhhK', 'KddhhhhhhhhhhhhK', '.KddhhhhhhhhhhK', '.KdddhhhhhhhhhK', '..KddddhhhhhhK', '...KKSsssssKK', '.....KKKKKK'],
      ['.....KKKKKK', '...KKhhhhhhKK', '..KhhhhhHHhhhK', '.KhhhhhhhhhhhhK', '.KdhhhhhhhhhhhK', 'KdhhhhhhhhhhhhhK', 'KddhhhhhhhhhhhhK', 'KddhhhhhhhhhhhsK', 'KSddhhhhhhhhssK', '.KSddhhhhhhhssK', '.KSSddhhhhhhhK', '..KSsssssshhK', '...KKSsssssKK', '.....KKKKKK']
    ]
  };
  const CORPO = {
    frente: [
      ['....KKssSKK', '..KKcccccccKK', '.KclcccccccccK', 'KclcccccccccCcK', 'KccKcccccccKccK', 'KccKcccccccKcCK', 'KsssKcccccCKssSK', '.KKKcccccCCKKKK', '...KcccccCCK', '...KKKKKKKKK'],
      ['....KKssSKK', '..KKcccccccKK', '.KclcccccccccK', 'KclcccccccccCcK', 'KccKcccccccKccK', 'KsssKccccccKcCK', '.KKKcccccCCKcCK', '...KcccccCKssSK', '...KcccccCCKKK', '...KKKKKKKKK']
    ],
    costas: [
      ['....KKSsSKK', '..KKcccccccKK', '.KCccccccccccK', 'KCccccccccccccK', 'KCcKcccccccKccK', 'KCcKCccccccKccK', 'KCcKCccccccKccK', '.KKKCCcccccKKK', '...KCCcccccK', '...KKKKKKKKK']
    ]
  };
  const paleta = ([p, c, , r]) => ({
    K: cor(TINTA), h: cor(CABELO[c]), H: tom(CABELO[c], 1.28), d: tom(CABELO[c], 0.74), s: cor(PELE[p]), S: tom(PELE[p], 0.82), m: tom(PELE[p], 0.52), r: tom(PELE[p], 0.9),
    c: cor(ROUPA[r]), C: tom(ROUPA[r], 0.78), l: tom(ROUPA[r], 1.25), w: cor('#FFFFFF')
  });
  const junta = (l, a, partes) => {
    const px = new Uint32Array(l * a), tela = { l, a };
    for (const [f, x, y] of partes) cola(px, tela, f, x, y);
    return { l, a, px };
  };
  const feitas = new Map();
  const uma = (chave, faz) => { if (!feitas.has(chave)) feitas.set(chave, faz()); return feitas.get(chave); };
  // Pessoa sentada. lado: 'frente' olha para nós, 'costas' olha para a tela. passo: 0 ou 1, as mãos no teclado.
  const pessoa = (traco, lado, passo = 0) => uma(`${traco}/${lado}/${passo}`, () => {
    const p = paleta(traco), cabeca = figura(CABECA[lado][traco[2]], p), corpo = figura(CORPO[lado][passo % CORPO[lado].length], p);
    return junta(17, 24, lado === 'frente' ? [[corpo, 0, 14], [cabeca, 0, 0]] : [[corpo, 0, 13 + passo], [cabeca, 0, passo]]);
  });
  // Retrato 18 x 18 para a lista de amigos.
  const retrato = traco => uma(`${traco}/retrato`, () => {
    const fundo = cor(FUNDO[traco[4]]), claro = tom(FUNDO[traco[4]], 1.45), f = junta(18, 18, [[pessoa(traco, 'frente'), 1, 1]]);
    for (let i = 0; i < f.px.length; i++) if (!f.px[i]) f.px[i] = Math.floor(i / 18) + i % 18 < 15 ? claro : fundo;
    return f;
  });

  /* ---------- cachorro caramelo ---------- */
  const CAO = { K: cor(TINTA), a: cor('#8A5526'), b: cor('#D9964C'), B: cor('#BD7B38'), w: cor('#FBE6C2'), o: cor('#E2574C'), p: cor('#4A90D9') };
  const CORPO_CAO = [
    '...KK......KK', '..KaaK....KaaK', '..KaabKKKKbaaK', '..KabbbbbbbbaK', '.KKbbbbbbbbbbKK', '..KbbKbbbbKbbK', '..KbbKbwwbKbbK', '..KbbbwKKwbbbK', '...KbwwKKwwbK', '...KbwwoowwbK', '....KKpppppKKK', '....KbpppppbbbKK', '....KwwwwbbbbbbBK', '....KwwwwbbbbbbBK', '....KwwwbbbbbbbBK', '....KbbKbbKbbbbBK', '....KbbKbbKbbbBBK', '....KwwKwwKwwBBK', '.....KK.KK.KKKK'
  ];
  const RABO = [['...KK', '..KbK', '..KbK', '.KbK', 'KbbK', 'KKK'], ['...KKK', '..KbbK', '.KbbK', 'KbbK', 'KKK', '']];
  const cao = passo => uma('cao' + passo, () => junta(22, 19, [[figura(RABO[passo].filter(Boolean), CAO), 14, passo ? 8 : 6], [figura(CORPO_CAO, CAO), 0, 0]]));

  /* ---------- balões ---------- */
  const ICONES = {
    cafe: ['..w..w', '.w..w', '..w..w', 'KKKKKKKK', 'KbbbbbbKKK', 'KxxxxxxK.K', 'KxxxxxxKKK', '.KxxxxK', '..KKKK'],
    refacao: ['..kkkk..k', '.k....k.k', 'k......kk', 'k....kkkk', '', 'kkkk....k', 'kk......k', 'k.k....k', 'k..kkkk'],
    reuniao: ['..K...K', 'KKKKKKKKK', 'KrrrrrrrK', 'KKKKKKKKK', 'KwKwKwKwK', 'KwwwwwwwK', 'KwKwKwKwK', 'KwwwwwwwK', 'KKKKKKKKK'],
    pronto: ['........kk', '.......kkk', '......kkk', 'kk...kkk', 'kkk.kkk', '.kkkkk', '..kkk', '...k'],
    mais: ['...kkk', '...kkk', '...kkk', 'kkkkkkkkk', 'kkkkkkkkk', 'kkkkkkkkk', '...kkk', '...kkk', '...kkk'],
    cadeado: ['..KKKKK', '.KwwwwwK', '.KwKKKwK', '.KwK.KwK', 'KKKKKKKKK', 'KyyyyyyyK', 'KyyyKyyyK', 'KyyyKyyyK', 'KyyyyyyyK', 'KKKKKKKKK']
  };
  const TONS_ICONE = { K: cor(TINTA), w: cor('#AEB9C6'), b: cor('#6B3F22'), x: cor('#FFFFFF'), r: cor('#E2574C'), y: cor('#F2B632') };
  const BALOES = { cafe: ['#FFE27A', '#5B3A1E'], refacao: ['#FFE27A', '#C2410C'], reuniao: ['#FFE27A', '#C2410C'], pronto: ['#35B45C', '#FFFFFF'], mais: ['#FFFFFF', '#2B65BD'], cadeado: ['#E9EDF2', '#54637A'] };
  const BALAO = ['....KKKKKKKKK', '..KKfffffffffKK', '.KfffffffffffffK', '.KffffffffffffFK', ...Array(8).fill('KffffffffffffffFK'), '.KfffffffffffFFK', '..KKfffffffFFKK', '....KKKffFKKK', '.......KfK', '........K'];
  const balao = tipo => uma('balao' + tipo, () => {
    const [fundo, tinta] = BALOES[tipo], corpo = figura(BALAO, { K: cor(TINTA), f: cor(fundo), F: tom(fundo, 0.86) }), icone = figura(ICONES[tipo], { ...TONS_ICONE, k: cor(tinta) });
    return junta(corpo.l, corpo.a, [[corpo, 0, 0], [icone, Math.round((corpo.l - icone.l) / 2), Math.round((15 - icone.a) / 2)]]);
  });

  /* ---------- ícones das telas ---------- */
  const SOLTOS = {
    verba: [['....KKKKKK', '..KKyyyyyyKK', '.KyyYYYYyyyoK', '.KyYyyyyyyyoK', 'KyyYyyKKyyyooK', 'KyYyyKyyyyyooK', 'KyYyyyKKyyyooK', 'KyYyyyyyKyyooK', 'KyyyyyKKyyyooK', 'KyyyyyyyyyyooK', '.KyyyyyyyyooK', '.KooyyyyyoooK', '..KKooooooKK', '....KKKKKK'], { K: cor('#6B3F00'), y: cor('#FFC93C'), Y: cor('#FFF0A8'), o: cor('#E39A12') }],
    nivel: [['......KK', '.....KyyK', '.....KyyK', '....KyYyyK', '.KKKKyYyyKKKK', 'KyyyyYyyyyyyyK', '.KyyyYyyyyyoK', '..KyyyyyyyoK', '...KyyyyyoK', '...KyyyyyoK', '..KyyyyyyyoK', '..KyyyKKyyoK', '.KyyKK..KKooK', '.KKK......KKK'], { K: cor('#6B3F00'), y: cor('#FFC93C'), Y: cor('#FFF0A8'), o: cor('#E39A12') }],
    cao: [CORPO_CAO.slice(0, 10), CAO],
    casa: [['......KK', '.....KrrK', '....KrrrrK', '...KrrrrrrK', '..KrrrrrrrrK', '.KrrrrrrrrrrK', 'KKKKKKKKKKKKKK', '.KwwwwwwwwwwK', '.KwbbwwKKKKwK', '.KwbbwwKooKwK', '.KwwwwwKooKwK', '.KKKKKKKKKKKK'], { K: cor(TINTA), r: cor('#E2574C'), w: cor('#FFF3DC'), b: cor('#5AA9E6'), o: cor('#A5672F') }],
    cursor: [['KK', 'KbK', 'KbbK', 'KbBbK', 'KbBbbK', 'KbBbbbK', 'KbBbbbbK', 'KbBbbbbbK', 'KbBbbbbbbK', 'KbBbbKKKKKK', 'KbbKbbK', 'KbK.KbbK', 'KK..KbbK', '.....KK'], { K: cor(TINTA), b: cor('#3B8BEB'), B: cor('#A8D4FF') }],
    pasta: [['....KKKKKK', '...KooooooK', '...KoKKKKoK', 'KKKKKKKKKKKKKK', 'KoOOOOOOOOOOoK', 'KooooooooooooK', 'KooooooooooooK', 'KdddddKKdddddK', 'KKKKKKyyKKKKKK', 'KooooKyyKooooK', 'KoooooKKoooooK', 'KooooooooooooK', 'KddddddddddddK', '.KKKKKKKKKKKK'], { K: cor(TINTA), o: cor('#C9833F'), O: cor('#EBB878'), d: cor('#9A5F2B'), y: cor('#FFD35C') }],
    cafe: [['...w..w', '..w..w', '...w..w', '', 'KKKKKKKKKK', 'KbbbbbbbbKKK', 'KooooooooKxxK', 'KxxxxxxxxK.KxK', 'KxxxxxxxxK.KxK', 'KxxxxxxxxKKxK', 'KxxxxxxxxKKK', '.KxxxxxxK', '..KKKKKK'], { K: cor(TINTA), w: cor('#8FA0B5'), b: cor('#6B3F22'), o: cor('#FFE27A'), x: cor('#FFC93C') }],
    raio: [['......KKKKKK', '.....KyYyyyK', '....KyYyyyK', '...KyYyyyK', '..KyYyyyK', '.KyYyyyKKKKK', 'KyYyyyyyyyyK', 'KKKKKyyyyyK', '...KyyyyoK', '..KyyyyoK', '..KyyyoK', '.KyyyoK', '.KyoKK', '.KKK'], { K: cor('#6B3F00'), y: cor('#FFC93C'), Y: cor('#FFF0A8'), o: cor('#E39A12') }],
    aviao: [['.............KK', '..........KKKwK', '.......KKKwwwK', '....KKKwwwwwwK', '.KKKwwwwwwKwK', 'KwwwwwwwKKwwK', '.KKwwwKKswwwK', '...KKKssKwwK', '....KsssKwwK', '....KssKKwK', '....KsK..KK', '....KK'], { K: cor(TINTA), w: cor('#FFFFFF'), s: cor('#8FC0F2') }],
    mao: [['....KK.KK', '..KKssKssKK', '.KssKsKssKsK', '.KssKsKssKssK', '.KssKsKssKssK', 'KKKssssssssssK', 'KssKsssssssssK', 'KsssssssssssSK', '.KssssssssssSK', '..KsssssssSSK', '...KsssssSSK', '...KKKKKKKK', '...KbbbbbbK', '...KKKKKKKK'], { K: cor(TINTA), s: cor('#FFD9B8'), S: cor('#E8B48A'), b: cor('#3B8BEB') }],
    amigos: [['...KKKKK..KKKKK', '..KhhhhhKKjjjjjK', '..KhssshKKjsssjK', '..KssssssKssssjK', '...KKsssK.KsssKK', '..KKKKKKKKKKKKKK', '.KbbbbbbbKrrrrrrK', 'KbbbbbbbbbKrrrrrrK', 'KbbbbbbbbbKrrrrrrK', 'KKKKKKKKKKKKKKKKKK'], { K: cor(TINTA), h: cor('#74482A'), j: cor('#D8562F'), s: cor('#F6CFAE'), b: cor('#3B8BEB'), r: cor('#E0497A') }],
    jornal: [['KKKKKKKKKKKK', 'KwwwwwwwwwwK', 'KwrrrrrrrrwKKK', 'KwwwwwwwwwwKgK', 'KwKKKKwgggwKgK', 'KwKbbKwwwwwKgK', 'KwKbbKwgggwKgK', 'KwKKKKwwwwwKgK', 'KwwwwwwwwwwKgK', 'KwggggggggwKgK', 'KwwwwwwwwwwKK', 'KKKKKKKKKKKK'], { K: cor(TINTA), w: cor('#FFFFFF'), g: cor('#AEB9C6'), r: cor('#E2574C'), b: cor('#8CC4FF') }],
    relogio: [['....KKKKKK', '..KKwwwwwwKK', '.KwwwwKKwwwwK', '.KwwwwKKwwwwK', 'KwwwwwKKwwwwwK', 'KwwwwwKKwwwwwK', 'KwwwwwKKKKKwwK', 'KwwwwwKKKKKwwK', '.KwwwwwwwwwwK', '.KwwwwwwwwwwK', '..KKwwwwwwKK', '....KKKKKK'], { K: cor(TINTA), w: cor('#FFFFFF') }],
    tela: [['KKKKK....KKKKK', 'KwwwK....KwwwK', 'KwwK......KwwK', 'KwKwK....KwKwK', 'KK.KK....KK.KK', '', '', 'KK.KK....KK.KK', 'KwKwK....KwKwK', 'KwwK......KwwK', 'KwwwK....KwwwK', 'KKKKK....KKKKK'], { K: cor(TINTA), w: cor('#8CC4FF') }],
    trofeu: [['..KKKKKKKKKK', 'KKKyYyyyyyoKKK', 'KoKyYyyyyyoKoK', 'KoKyYyyyyyoKoK', '.KKyYyyyyyoKK', '..KyYyyyyyoK', '...KyyyyyoK', '....KKyoKK', '.....KyoK', '....KKKKKK', '...KbbbbbbK', '...KKKKKKKK'], { K: cor('#6B3F00'), y: cor('#FFC93C'), Y: cor('#FFF0A8'), o: cor('#E39A12'), b: cor('#8A5526') }],
    predio: [['...KKKKKKKK', '...KggggggK', 'KKKKgwgwggK', 'KbbKggggggK', 'KbwKgwgwggK', 'KbbKggggggK', 'KbwKgwgwggK', 'KbbKggggggK', 'KbwKgwgwggK', 'KbbKggKKggK', 'KbbKggKdgoK', 'KKKKKKKKKKK'], { K: cor(TINTA), g: cor('#7FA7D9'), w: cor('#E8F4FF'), b: cor('#C98A4B'), d: cor('#4A2A12'), o: cor('#FFC93C') }],
    carta: [['KKKKKKKKKKKKKK', 'KwKwwwwwwwwKwK', 'KwwKwwwwwwKwwK', 'KwwwKwwwwKwwwK', 'KwwwwKKKKwwwwK', 'KwwwwwwwwwwwwK', 'KwwwwwwwwwwwwK', 'KwwwwwwwwwwwwK', 'KKKKKKKKKKKKKK'], { K: cor(TINTA), w: cor('#FFF3DC') }],
    volta: [['......KK', '.....KyK', '....KyyK', '...KyyyKKKKKKK', '..KyyyyyyyyyyK', '.KyyyyyyyyyyyK', '.KoyyyyyyyyyyK', '..KoyyoooooooK', '...KoyyKKKKKKK', '....KoyK', '.....KoK', '......KK'], { K: cor(TINTA), y: cor('#FFD35C'), o: cor('#E39A12') }]
  };
  const icone = nome => uma('icone' + nome, () => figura(...SOLTOS[nome]));

  root.Bonecos = { pessoa, retrato, cao, balao, icone, TINTA };
})(globalThis);
