// Pessoas e agências do começo da partida. São fictícias: na rede de verdade isto vem do servidor.
(function (root) {
  const G = root.Agencia, H = G.HORA;
  const agora = Date.now();
  // rosto: [pele, cabelo, corte, roupa, fundo], índices das cores em desenho.js
  // circulo: 0 íntimos, 1 bons amigos, 2 amigos, 3 contatos, 4 conhecidos, 5 rostos
  const PESSOAS = {
    rafa: { nome: 'Rafa', rosto: [0, 1, 0, 1, 1], circulo: 0 },
    bia: { nome: 'Bia', rosto: [2, 0, 2, 4, 2], circulo: 0 },
    caio: { nome: 'Caio', rosto: [3, 3, 0, 2, 3], circulo: 1 },
    duda: { nome: 'Duda', rosto: [2, 5, 1, 3, 4], circulo: 1 },
    nando: { nome: 'Nando', rosto: [1, 1, 3, 5, 5], circulo: 2 },
    iris: { nome: 'Íris', rosto: [4, 2, 2, 1, 0], circulo: 2 },
    teo: { nome: 'Téo', rosto: [0, 4, 0, 2, 2], circulo: 3 },
    malu: { nome: 'Malu', rosto: [3, 0, 1, 0, 4], circulo: 3 },
    gui: { nome: 'Gui', rosto: [1, 3, 3, 3, 1], circulo: 4 },
    nina: { nome: 'Nina', rosto: [2, 1, 2, 5, 3], circulo: 4 },
    leo: { nome: 'Léo', rosto: [4, 2, 0, 4, 5], circulo: 5 }
  };
  // Quem trabalha em cada mesa, da 1 à 6.
  const EQUIPE = ['rafa', 'bia', 'duda', 'iris', 'teo', 'nina'];

  // parte: quanto do job já andou, de 0 a 1.
  const mesa = (id, parte, problema) => {
    const dura = G.job(id).horas * H;
    return { job: id, inicio: agora - dura * parte, dura, entrega: 1, levadas: {}, adiantou: {}, problemas: problema ? [{ tipo: problema, em: agora - 1, resolvido: false }] : [] };
  };
  const pronta = id => ({ ...mesa(id, 1), inicio: agora - (G.job(id).horas + 0.1) * H });
  const livre = () => ({ job: null });

  const MINHA = { verba: 640, xp: 110, cao: null, mesas: [pronta('reels'), mesa('lp', 0.55, 'cafe'), mesa('news', 0.3), livre()] };
  const VIZINHOS = {
    nando: { verba: 2300, xp: 910, cao: { chance: 0.35, ate: Infinity }, mesas: [mesa('marca', 0.6), pronta('video'), mesa('post', 0.4, 'refacao'), pronta('lp')] },
    caio: { verba: 1500, xp: 420, cao: null, mesas: [pronta('trafego'), mesa('lp', 0.7, 'reuniao'), livre()] },
    malu: { verba: 900, xp: 260, cao: null, mesas: [mesa('news', 0.8, 'cafe'), pronta('news'), pronta('post')] },
    gui: { verba: 700, xp: 130, cao: null, mesas: [pronta('lp'), mesa('reels', 0.5, 'reuniao')] },
    leo: { verba: 500, xp: 60, cao: null, mesas: [mesa('reels', 0.2), pronta('post')] }
  };
  const DIARIO = ['Malu passou um café na sua mesa 2.', 'Nando pegou uma peça do seu Post para rede social.'];

  root.Dados = { PESSOAS, EQUIPE, MINHA, VIZINHOS, DIARIO };
})(globalThis);
