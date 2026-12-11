// Aparências dos personagens e equipe das estações.
(function (root) {
  // rosto: [pele, cabelo, corte, roupa, fundo]
  const PESSOAS = {
    rafa: { nome: 'Rafa', rosto: [0, 1, 0, 1, 1] },
    bia: { nome: 'Bia', rosto: [2, 0, 2, 4, 2] },
    caio: { nome: 'Caio', rosto: [3, 3, 0, 2, 3] },
    duda: { nome: 'Duda', rosto: [2, 5, 1, 3, 4] },
    nando: { nome: 'Nando', rosto: [1, 1, 3, 5, 5] },
    iris: { nome: 'Íris', rosto: [4, 2, 2, 1, 0] },
    teo: { nome: 'Téo', rosto: [0, 4, 0, 2, 2] },
    malu: { nome: 'Malu', rosto: [3, 0, 1, 0, 4] },
    gui: { nome: 'Gui', rosto: [1, 3, 3, 3, 1] },
    nina: { nome: 'Nina', rosto: [2, 1, 2, 5, 3] },
    leo: { nome: 'Léo', rosto: [4, 2, 0, 4, 5] }
  };
  const EQUIPE = ['rafa', 'bia', 'duda', 'iris', 'teo', 'nina'];

  function tracoDe(id) {
    if (PESSOAS[id]) return PESSOAS[id].rosto;
    let h = 7;
    for (const ch of String(id || 'eu')) h = (h * 31 + ch.charCodeAt(0)) % 9973;
    return [h % 5, (h >> 2) % 6, (h >> 4) % 4, (h >> 6) % 6, (h >> 8) % 6];
  }

  root.Dados = { PESSOAS, EQUIPE, tracoDe };
})(globalThis);
