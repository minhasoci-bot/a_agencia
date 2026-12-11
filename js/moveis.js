// Os móveis, as paredes e o piso do escritório. Cada função recebe a tela (T) e a posição, em u (veja pixel.js).
(function (root) {
  const { TOPO, ESQ, DIR, cor, tom, mistura, sorte, figura, folhagem } = root.Pixel;
  const K = root.Bonecos.TINTA;
  const MAD = '#C9833F', MADC = '#E6B878', BRANCO = '#F4F1EA', CINZA = '#C3CBD6', GRAFITE = '#434A59', FERRO = '#2F3440';
  // Sombra no chão, sempre para o mesmo lado.
  const sombra = (T, x, y, l, p) => T.tapete(T.piso, x + 1, y - 2, l + 4, p + 2, (a, b, c) => tom(c, 0.78));

  /* ---------- piso e paredes ---------- */
  const PISOS = {
    tabuas: (c, a, b) => { const f = Math.floor(b / 8), n = Math.floor((a + f * 29) / 46); if (b % 8 === 0) return tom(c, 0.8); if ((a + f * 29) % 46 === 0) return tom(c, 0.82); return tom(c, [1, 0.95, 1.06, 1.1][Math.floor(sorte(f * 7 + n * 3) * 4)]); },
    taco: (c, a, b) => { const q = (Math.floor(a / 16) + Math.floor(b / 16)) % 2, u = q ? a : b; if (a % 16 === 0 || b % 16 === 0) return tom(c, 0.86); return tom(c, u % 4 === 0 ? 0.93 : q ? 1.12 : 1.02); },
    carpete: (c, a, b) => { const q = (Math.floor(a / 16) + Math.floor(b / 16)) % 2; return tom(c, (q ? 1 : 1.1) - (sorte(a * 3.1 + b * 17.7) < 0.13 ? 0.06 : 0)); },
    placas: (c, a, b) => { if (a % 16 === 0 || b % 16 === 0) return tom(c, 0.84); return (Math.floor(a / 16) + Math.floor(b / 16)) % 2 ? cor(c) : tom(c, 1.4); }
  };
  const FORROS = {
    liso: (c, a, z, h) => tom(c, z > h - 4 ? 1.3 : 1),
    listras: (c, a, z, h) => tom(c, z > h - 4 ? 1.35 : Math.floor(a / 6) % 2 ? 1.1 : 1),
    tijolo: (c, a, z) => { const f = Math.floor(z / 4); return z % 4 === 0 || (a + f * 5) % 10 === 0 ? tom(c, 0.86) : tom(c, sorte(f * 5 + Math.floor((a + f * 5) / 10) * 11) < 0.2 ? 0.94 : 1.05); },
    lambri: (c, a, z, h) => z < 24 ? (z > 21 ? cor('#F4EBDD') : a % 8 === 0 ? tom('#E8DCC8', 0.82) : cor('#E8DCC8')) : tom(c, z > h - 4 ? 1.3 : Math.floor(a / 6) % 2 ? 1.06 : 1)
  };
  function ceu(a, z, h, noite, semente) {
    const predio = Math.floor((a + semente) / 7), alto = 4 + sorte(predio * 3 + semente) * 12;
    if (z < alto) return noite ? (sorte(a * 5 + z * 9 + semente) < 0.25 && a % 2 && z % 3 === 1 ? cor('#FFD76B') : cor('#1B2547')) : tom('#7FB0D8', z % 4 === 1 && a % 3 ? 1.2 : sorte(predio) < 0.5 ? 1 : 0.92);
    if (noite) return sorte(a * 13.3 + z * 7.7) < 0.03 ? cor('#FFFFFF') : mistura('#2A3E7A', '#141D42', z / h);
    for (const [cx, cz, r] of [[h * 0.35 + semente % 7, h * 0.78, 5], [h * 0.95, h * 0.58, 4]]) if (z >= cz && ((a - cx) / r) ** 2 + ((z - cz) / (r * 0.55)) ** 2 < 1) return cor('#FFFFFF');
    return mistura('#CDEBFF', '#79BEF0', z / h);
  }
  // Uma janela de l por h, dentro da textura da parede. Devolve undefined onde não há janela.
  function janela(a, z, x, y, l, h, noite, moldura) {
    const i = a - x, j = z - y; if (i < 0 || j < 0 || i >= l || j >= h) return;
    if (j < 2) return tom(moldura, 1.2);
    if (i < 2 || i >= l - 2 || j >= h - 2) return cor(moldura);
    if (i === Math.floor(l / 2) || j === Math.floor(h * 0.62)) return cor(moldura);
    if (i === 2 || j === h - 3) return tom(moldura, 0.62);
    return ceu(i, j - 2, h - 4, noite, x);
  }
  const LETRAS = {
    a: ['.....', '.....', '.###.', '....#', '.####', '#...#', '.####'], g: ['.....', '.....', '.####', '#...#', '#...#', '.####', '....#', '.###.'], n: ['.....', '.....', '####.', '#...#', '#...#', '#...#', '#...#'],
    'ê': ['..#..', '.#.#.', '.###.', '#...#', '#####', '#....', '.###.'], c: ['.....', '.....', '.###.', '#...#', '#....', '#...#', '.###.'], i: ['#', '.', '#', '#', '#', '#', '#'], ' ': ['...']
  };
  // Mapa de pontos de um letreiro: letreiro('a agência')(coluna, linha de cima para baixo)
  const letreiro = texto => { const colunas = []; for (const l of texto) { const m = LETRAS[l], n = m[0].length; for (let x = 0; x < n; x++) colunas.push(m.map(f => f[x] === '#')); colunas.push([]); } return Object.assign((x, y) => Boolean(colunas[x]?.[y]), { largura: colunas.length - 1 }); };
  const NOME = letreiro('a agência');
  function sinal(a, z, tinta) {
    const l = NOME.largura + 8, i = a - 4, j = 10 - z;
    return a < 1 || z < 1 || a >= l - 1 || z > 12 ? '#4A343C' : NOME(i, j) ? tinta : '#1F1620';
  }

  /* ---------- mesa de trabalho ---------- */
  function mesa(T, x, y, e) {
    sombra(T, x, y, 30, 15); T.objeto();
    T.caixa(x + 1, y + 1, 0, 2, 2, 12, e.pe).caixa(x + 1, y + 12, 0, 2, 2, 12, e.pe);
    T.caixa(x + 20, y + 1, 0, 9, 13, 12, e.gaveta, { tex: (f, a, b) => f === ESQ && (b === 3 || b === 7) ? tom(e.gaveta, 0.72) : f === ESQ && a === 4 && (b === 5 || b === 9 || b === 1) ? cor('#FFFFFF') : undefined });
    T.caixa(x + 3, y + 2, 3, 17, 1, 9, e.gaveta);
    T.caixa(x, y, 12, 30, 15, 2, e.tampo);
  }
  // As telas mostram o tipo de trabalho. (a, b) vai da esquerda para a direita e de cima para baixo.
  const TELAS = {
    texto: (a, b) => b === 0 ? '#E9EEF5' : b % 2 && a > 0 && a < 4 + sorte(b * 3) * 8 ? '#5A6B85' : '#FFFFFF',
    arte: (a, b) => (a - 4) ** 2 + (b - 3) ** 2 < 7 ? '#FF6B1A' : a > 7 && b > 1 && b < 6 ? '#8F52CC' : b > 6 ? '#FFC93C' : '#FDF1E4',
    grafico: (a, b) => a % 3 !== 2 && b > 8 - [2, 4, 3, 6, 7][Math.floor(a / 3)] ? '#2FBF71' : '#12304A',
    pagina: (a, b) => b < 2 ? '#2B65BD' : b < 5 ? (a > 1 && a < 7 ? '#FFFFFF' : '#8CC4FF') : b === 6 ? '#FF6B1A' : a % 5 !== 4 ? '#DCE6F2' : '#FFFFFF',
    video: (a, b) => b > 7 ? (a < 7 ? '#FF4D4D' : '#8893A5') : Math.abs(b - 4) <= 2 - Math.floor((a - 5) / 1.6) && a >= 5 && a < 9 ? '#FFFFFF' : '#D93B3B',
    pronto: (a, b) => (a >= 3 && a <= 5 && Math.abs(b - (a + 1)) < 1) || (a >= 5 && a <= 10 && Math.abs(b - (11 - a)) < 1) ? '#FFFFFF' : '#2FA85A',
    problema: (a, b) => (a === 6 || a === 7) && b > 0 && b < 8 && b !== 6 ? '#3A2B00' : '#FFD84D',
    parada: (a, b) => (a - 6.5) ** 2 + (b - 4.5) ** 2 < 5 ? '#FF6B1A' : '#1D2B4A'
  };
  // frente: a tela fica virada para nós.
  function monitor(T, x, y, z, frente, tela) {
    const caixa = '#D5DCE6', arte = TELAS[tela] || TELAS.parada;
    T.caixa(x + 4, y - 1, z, 6, 4, 1, CINZA).caixa(x + 6, y, z + 1, 2, 2, 3, CINZA);
    T.caixa(x, y, z + 3, 15, 2, 12, caixa, {
      tex: (f, a, b) => {
        if (f !== ESQ) return;
        if (!frente) return b < 3 ? tom(caixa, 1.4) : a > 5 && a < 9 && b > 5 && b < 9 ? '#FF6B1A' : a === 0 || a === 14 ? tom(caixa, 0.9) : undefined;
        if (b < 2) return tom(caixa, 1.4);
        return a === 0 || a === 14 || b === 11 ? FERRO : arte(a - 1, 10 - b);
      },
      luz: frente ? f => f === ESQ : undefined
    });
  }
  function cadeira(T, x, y, tinta, costas) { // x, y: o centro
    sombra(T, x - 6, y - 6, 12, 12); T.objeto();
    T.caixa(x - 5, y - 0.5, 0, 10, 1, 1, FERRO).caixa(x - 0.5, y - 5, 0, 1, 10, 1, FERRO).caixa(x - 1, y - 1, 1, 2, 2, 6, FERRO);
    T.caixa(x - 6, y - 6, 7, 12, 12, 2, tinta);
    if (costas) T.caixa(x - 5, y + 5, 10, 10, 2, 10, tinta, { tex: (f, a, b) => f === ESQ && a > 1 && a < 8 && b > 1 && b < 8 ? tom(tinta, 1.14) : undefined });
    else T.caixa(x - 6, y - 8, 10, 12, 2, 13, tinta);
  }
  const caneca = (T, x, y, z, c) => T.cilindro(x, y, z, 1.7, 3.5, c, { tampa: '#5B3A1E' });
  const papeis = (T, x, y, z) => T.caixa(x, y, z, 7, 5, 1, '#FFFFFF', { tex: (f, a, b) => f === TOPO && b % 2 && a > 0 && a < 5 ? '#9AA7BA' : undefined });
  const teclado = (T, x, y, z) => T.caixa(x, y, z, 11, 4, 1, '#EEF1F5', { tex: (f, a, b) => f === TOPO && (a + b) % 2 && a > 0 && a < 10 && b > 0 && b < 3 ? '#AEB9C9' : undefined });
  const luminaria = (T, x, y, z, c) => T.cilindro(x, y, z, 2, 1, c).caixa(x - 0.5, y - 0.5, z + 1, 1, 1, 8, FERRO).cilindro(x + 1, y + 1, z + 8, 4, 4, c, { r2: 1.6 });
  const pato = (T, x, y, z) => { T.bola(x, y, z + 1.6, 2.4, 2, 1.8, '#FFD23C').bola(x, y + 1, z + 4.2, 1.5, 1.5, 1.5, '#FFD23C').caixa(x - 0.5, y + 2.2, z + 3.4, 1, 1.4, 0.9, '#FF7A1A'); };

  /* ---------- plantas ---------- */
  const verde = '#4FA34B';
  const PLANTAS = {
    costela: folhagem(34, 36, [[17, 26, 10, 0.8, 90, '#3F7F3A', 1], [8, 12, 7, 4.4, 215, verde], [26, 11, 7, 4.4, -35, verde], [17, 7, 6.6, 4.4, 270, '#5DB556'], [6, 22, 6, 4, 165, '#5DB556'], [28, 21, 6, 4, 12, '#5DB556'], [17, 18, 6, 4.4, 250, verde]]),
    espada: folhagem(22, 30, [[5, 17, 12, 2.4, 70, verde, 1], [17, 17, 12, 2.4, 110, verde, 1], [8, 13, 13, 2.6, 82, '#5DB556', 1], [14, 13, 13, 2.6, 98, '#5DB556', 1], [11, 14, 14, 3, 90, '#79C65A', 1]]),
    palmeira: folhagem(44, 46, [[22, 32, 14, 1.6, 90, '#9A6A3B', 1], [10, 15, 11, 2.6, 152, verde, 1], [34, 15, 11, 2.6, 28, verde, 1], [11, 8, 12, 2.6, 25, '#5DB556', 1], [33, 8, 12, 2.6, 155, '#5DB556', 1], [22, 10, 11, 2.6, 90, '#79C65A', 1]]),
    moita: folhagem(20, 18, [[6, 11, 5, 3.4, 200, verde], [14, 11, 5, 3.4, -20, verde], [10, 6, 5, 3.6, 270, '#5DB556'], [6, 6, 4, 3, 230, '#79C65A'], [14, 6, 4, 3, -50, '#79C65A']]),
    broto: folhagem(11, 9, [[3, 5, 3, 1.9, 205, verde], [8, 5, 3, 1.9, -25, verde], [5.5, 3.5, 3, 1.9, 270, '#79C65A']]),
    capim: folhagem(18, 40, [[9, 26, 13, 0.8, 90, '#B08A4A', 1], [9, 12, 11, 4.2, 88, '#E3C078', 1], [6, 14, 8, 2.6, 70, '#EBD29A', 1], [12, 14, 8, 2.6, 110, '#EBD29A', 1]])
  };
  function planta(T, x, y, tipo = 'costela', vaso = BRANCO, r = 4.5, a = 9, z = 0) {
    if (!z) sombra(T, x - r, y - r, r * 2, r * 2);
    T.objeto(); T.cilindro(x, y, z, r * 0.74, a, vaso, { r2: r, tampa: '#5A3B26' });
    T.objeto(0); T.placa(PLANTAS[tipo], x, y, z + a - 1, { frente: 3 });
  }

  /* ---------- encostados na parede do fundo (olham para y) ---------- */
  const LIVROS = ['#D9534F', '#F0AD4E', '#3E9E8E', '#4A78C9', '#8E5BB5', '#EFE7D2', '#2F4858', '#E77E4D', '#66A84E'];
  function prateleira(l, semente) {
    const fila = []; let a = 0, n = semente * 31;
    while (a < l) { const w = 2 + Math.floor(sorte(n++) * 2.3), alto = 5 + Math.floor(sorte(n++) * 4), c = LIVROS[Math.floor(sorte(n++) * LIVROS.length)], vazio = sorte(n++) < 0.1; for (let i = 0; i < w; i++) fila[a++] = vazio ? null : [i ? c : tom(c, 1.3), alto]; }
    return fila;
  }
  function estante(T, x, y, l = 34, h = 45, madeira = MAD, semente = 1, giro = 0) {
    if (giro) {
      sombra(T, x, y, 9, l); T.objeto(); const filas = [0, 1, 2, 3].map(i => prateleira(l - 4, semente + i));
      T.caixa(x, y, 0, 9, l, h, madeira, {
        tex: (f, a, b) => {
          if (f !== DIR) return;
          if (a < 2 || a >= l - 2) return tom(madeira, 1.06);
          const n = Math.floor(b / 11), j = b % 11; if (j < 2 || n > 3 || b >= h - 1) return tom(madeira, j === 1 ? 1.2 : 1);
          const livro = filas[n][a - 2]; return livro && j - 2 < livro[1] ? (j === 4 ? tom(livro[0], 1.35) : livro[0]) : tom(madeira, 0.42);
        }
      });
      return;
    }
    sombra(T, x, y, l, 9); T.objeto(); const filas = [0, 1, 2, 3].map(i => prateleira(l - 4, semente + i));
    T.caixa(x, y, 0, l, 9, h, madeira, {
      tex: (f, a, b) => {
        if (f !== ESQ) return;
        if (a < 2 || a >= l - 2) return tom(madeira, 1.06);
        const n = Math.floor(b / 11), j = b % 11; if (j < 2 || n > 3 || b >= h - 1) return tom(madeira, j === 1 ? 1.2 : 1);
        const livro = filas[n][a - 2]; return livro && j - 2 < livro[1] ? (j === 4 ? tom(livro[0], 1.35) : livro[0]) : tom(madeira, 0.42);
      }
    });
  }
  function cafe(T, x, y, l = 36, giro = 0) {
    if (giro) {
      sombra(T, x, y, 11, l); T.objeto();
      T.caixa(x, y, 0, 11, l, 15, '#E8E4DA', { tex: (f, a, b) => f === DIR && (a % 12 === 0 || b === 12) ? tom('#E8E4DA', 0.76) : f === DIR && a % 12 === 9 && b > 6 && b < 10 ? '#8A94A3' : undefined });
      T.caixa(x, y - 1, 15, 12, l + 2, 2, MAD);
      T.objeto();
      T.caixa(x + 2, y + 3, 17, 8, 12, 3, GRAFITE).caixa(x + 2, y + 3, 20, 3, 12, 7, GRAFITE).caixa(x + 2, y + 3, 27, 8, 12, 4, '#D9432F', { tex: (f, a, b) => f === DIR && b === 2 && (a === 2 || a === 4) ? '#FFE27A' : f === DIR && b === 1 && a > 6 && a < 11 ? '#7CF29B' : undefined });
      T.cilindro(x + 7.5, y + 9, 20, 2.2, 4, '#FFFFFF', { tampa: '#4A2A14' });
      T.objeto(); for (const [i, c] of ['#FF6B1A', '#3B7BDB'].entries()) caneca(T, x + 7, y + 19 + i * 5, 17, c);
      return;
    }
    sombra(T, x, y, l, 11); T.objeto();
    T.caixa(x, y, 0, l, 11, 15, '#E8E4DA', { tex: (f, a, b) => f === ESQ && (a % 12 === 0 || b === 12) ? tom('#E8E4DA', 0.76) : f === ESQ && a % 12 === 9 && b > 6 && b < 10 ? '#8A94A3' : undefined });
    T.caixa(x - 1, y, 15, l + 2, 12, 2, MAD);
    T.objeto(); // máquina de café
    T.caixa(x + 3, y + 2, 17, 12, 8, 3, GRAFITE).caixa(x + 3, y + 2, 20, 12, 3, 7, GRAFITE).caixa(x + 3, y + 2, 27, 12, 8, 4, '#D9432F', { tex: (f, a, b) => f === ESQ && b === 2 && (a === 2 || a === 4) ? '#FFE27A' : f === ESQ && b === 1 && a > 6 && a < 11 ? '#7CF29B' : undefined });
    T.cilindro(x + 9, y + 7.5, 20, 2.2, 4, '#FFFFFF', { tampa: '#4A2A14' });
    T.objeto(); for (const [i, c] of ['#FF6B1A', '#3B7BDB', '#FFFFFF'].entries()) caneca(T, x + 19 + i * 5, y + 7, 17, c);
    T.objeto(); T.caixa(x + 18, y + 1, 17, 9, 3, 9, '#A5672F', { tex: (f, a, b) => f === ESQ && (a === 4 || b === 4) ? '#7B4A20' : undefined });
  }
  function aparador(T, x, y, l, p, h, c) {
    sombra(T, x, y, l, p); T.objeto();
    T.caixa(x, y, 2, l, p, h, c, { tex: (f, a, b) => f !== TOPO && (b === 1 || b === h - 2 || a % 12 === 0) ? tom(c, 0.74) : f !== TOPO && a % 12 === 6 && b === Math.floor(h / 2) ? '#FFE9BE' : undefined });
    T.caixa(x + 1, y + p - 3, 0, 2, 2, 2, FERRO).caixa(x + l - 3, y + p - 3, 0, 2, 2, 2, FERRO);
  }
  function servidor(T, x, y, h = 42) {
    sombra(T, x, y, 15, 13); T.objeto();
    T.caixa(x, y, 0, 15, 13, h, '#39404F', { tex: (f, a, b) => f !== ESQ ? undefined : a < 1 || a > 13 || b < 2 || b > h - 3 ? '#2A303C' : b % 5 === 1 ? '#191D26' : b % 5 === 3 && a > 2 && a < 8 ? '#6C778C' : '#4B5467' });
  }
  function arquivo(T, x, y, c = '#8F9BAD') {
    sombra(T, x, y, 12, 12); T.objeto();
    T.caixa(x, y, 0, 12, 12, 30, c, { tex: (f, a, b) => f === ESQ && b % 10 === 0 ? tom(c, 0.66) : f === ESQ && b % 10 === 6 && a > 3 && a < 8 ? '#F4F1EA' : undefined });
  }
  function geladeira(T, x, y) {
    sombra(T, x, y, 14, 13); T.objeto();
    T.caixa(x, y, 0, 14, 13, 40, '#E2574C', { tex: (f, a, b) => f !== ESQ ? undefined : b === 26 ? '#8E2D28' : a === 2 && (b > 28 && b < 34 || b > 16 && b < 23) ? '#FFE9D2' : a > 7 && a < 11 && b > 30 && b < 34 ? '#FFE27A' : a > 5 && a < 9 && b > 18 && b < 22 ? '#8CC4FF' : undefined });
  }
  function aquario(T, x, y, giro = 0) {
    if (giro) {
      aparador(T, x, y, 10, 26, 11, '#5B4636'); T.objeto();
      T.caixa(x + 1, y + 1, 13, 8, 24, 14, '#4FB6E8', { luz: true, reto: true, tex: (f, a, b) => f === TOPO ? '#BDEBFF' : b < 2 ? '#E8CF97' : (a + b) % 9 === 0 ? '#7FD0F5' : undefined });
      T.caixa(x, y, 27, 10, 26, 2, '#3A3F4B');
      return;
    }
    aparador(T, x, y, 26, 10, 11, '#5B4636'); T.objeto();
    T.caixa(x + 1, y + 1, 13, 24, 8, 14, '#4FB6E8', { luz: true, reto: true, tex: (f, a, b) => f === TOPO ? '#BDEBFF' : b < 2 ? '#E8CF97' : f === ESQ && [[5, 8], [6, 8], [7, 8], [7, 9], [7, 7]].some(([i, j]) => a === i && b === j) ? '#FF8A2A' : f === ESQ && [[15, 5], [16, 5], [17, 5], [17, 6], [17, 4]].some(([i, j]) => a === i && b === j) ? '#FFE14D' : f === ESQ && (a === 20 || a === 21) && b < 8 - (a - 20) * 2 ? '#3FA35A' : (a + b) % 9 === 0 ? '#7FD0F5' : undefined });
    T.caixa(x, y, 27, 26, 10, 2, '#3A3F4B');
  }
  function trofeus(T, x, y, giro = 0) {
    if (giro) {
      aparador(T, x, y, 9, 26, 13, '#8A5A34');
      for (const [i, a] of [5, 8, 4].entries()) { T.objeto(); const Y = y + 5 + i * 8; T.caixa(x + 2.5, Y - 2, 15, 4, 4, 2, '#3A2B26').caixa(x + 4, Y - 0.5, 17, 1, 1, a - 2, '#E39A12').cilindro(x + 4.5, Y, 15 + a, 1.6, 5, '#FFC93C', { r2: 3, furo: '#B87A0C' }); }
      return;
    }
    aparador(T, x, y, 26, 9, 13, '#8A5A34');
    for (const [i, a] of [5, 8, 4].entries()) { T.objeto(); const X = x + 5 + i * 8; T.caixa(X - 2, y + 2.5, 15, 4, 4, 2, '#3A2B26').caixa(X - 0.5, y + 4, 17, 1, 1, a - 2, '#E39A12').cilindro(X, y + 4.5, 15 + a, 1.6, 5, '#FFC93C', { r2: 3, furo: '#B87A0C' }); }
  }
  function fliper(T, x, y) {
    sombra(T, x, y, 15, 14); T.objeto(); const c = '#7B3FB8';
    T.caixa(x, y, 0, 15, 14, 18, c, { tex: (f, a, b) => f === ESQ && b > 3 && b < 14 && a > 2 && a < 12 ? ((a + b) % 4 < 2 ? '#FFC93C' : '#E0497A') : undefined });
    T.caixa(x, y + 11, 18, 15, 3, 2, '#2A1A40', { tex: (f, a) => f === TOPO && (a === 3 || a === 9 || a === 12) ? '#FF5A4D' : undefined }).caixa(x, y, 18, 15, 8, 16, c, {
      luz: f => f === ESQ, tex: (f, a, b) => f !== ESQ ? undefined : b > 12 ? '#FFC93C' : a < 2 || a > 12 || b < 2 ? '#2A1A40' : b === 3 && a > 5 && a < 9 ? '#7CF29B' : [[4, 9], [5, 10], [6, 10], [8, 10], [9, 10], [10, 9], [5, 8], [7, 9], [9, 8]].some(([i, j]) => a === i && b === j) ? '#7CE7FF' : '#141B2E'
    });
  }
  function impressora(T, x, y, giro = 0) {
    if (giro) {
      aparador(T, x, y, 12, 20, 10, '#A8B3C2'); T.objeto();
      T.caixa(x + 1, y + 2, 12, 10, 16, 7, '#EEF1F5', { tex: (f, a, b) => f === DIR && b === 3 && a > 2 && a < 13 ? '#2F3440' : undefined }).caixa(x + 10, y + 5, 14, 4, 9, 1, '#FFFFFF');
      return;
    }
    aparador(T, x, y, 20, 12, 10, '#A8B3C2'); T.objeto();
    T.caixa(x + 2, y + 1, 12, 16, 10, 7, '#EEF1F5', { tex: (f, a, b) => f === ESQ && b === 3 && a > 2 && a < 13 ? '#2F3440' : undefined }).caixa(x + 5, y + 10, 14, 9, 4, 1, '#FFFFFF');
  }

  /* ---------- encostados na parede da esquerda (olham para x) ---------- */
  function cama(T, x, y, c = '#4A90D9') {
    sombra(T, x, y, 22, 44); T.objeto();
    T.caixa(x, y, 0, 22, 2, 18, MAD).caixa(x, y + 2, 2, 22, 42, 5, MAD).caixa(x + 1, y + 2, 7, 20, 41, 4, BRANCO);
    T.caixa(x + 4, y + 4, 11, 14, 9, 3, '#FFFFFF');
    T.caixa(x, y + 16, 7, 22, 28, 5, c, { tex: (f, a, b) => Math.floor((f === TOPO ? b : a) / 4) % 3 === 0 ? tom(c, 1.4) : undefined });
  }
  function sofa(T, x, y, c = '#E0497A', p = 38, giro = 0) { // olha para x, ou para y se giro=1
    if (giro) {
      sombra(T, x, y, p, 18); T.objeto();
      T.caixa(x, y, 2, p, 5, 18, c).caixa(x, y, 2, 5, 18, 12, c).caixa(x + 5, y + 4, 2, p - 10, 14, 7, tom(c, 1.12), { tex: (f, a, b) => (f === TOPO ? a : f === ESQ ? a : -1) === Math.floor((p - 10) / 2) ? tom(c, 0.7) : undefined }).caixa(x + p - 5, y, 2, 5, 18, 12, c);
      T.caixa(x + 7, y + 5, 9, 8, 3, 8, '#FFD23C');
      return;
    }
    sombra(T, x, y, 18, p); T.objeto();
    T.caixa(x, y, 2, 5, p, 18, c).caixa(x, y, 2, 18, 5, 12, c).caixa(x + 4, y + 5, 2, 14, p - 10, 7, tom(c, 1.12), { tex: (f, a, b) => (f === TOPO ? b : f === DIR ? a : -1) === Math.floor((p - 10) / 2) ? tom(c, 0.7) : undefined }).caixa(x, y + p - 5, 2, 18, 5, 12, c);
    T.caixa(x + 5, y + 7, 9, 3, 8, 8, '#FFD23C');
  }
  function recepcao(T, x, y, c = '#B5713A') { // balcão que olha para x
    sombra(T, x, y, 13, 34); T.objeto();
    T.caixa(x, y, 0, 13, 34, 18, c, { tex: (f, a, b) => f === DIR && b > 5 && b < 13 && a > 8 && a < 26 ? '#FF8A47' : f !== TOPO && b < 2 ? FERRO : undefined }).caixa(x - 1, y - 1, 18, 15, 36, 2, '#F4E6CF');
    T.objeto(); T.caixa(x + 3, y + 4, 20, 7, 8, 3, '#E2574C').caixa(x + 4, y + 4, 23, 2, 8, 2, '#E2574C'); // telefone
    T.objeto(); T.cilindro(x + 6, y + 24, 20, 2, 1, '#FFC93C').bola(x + 6, y + 24, 21, 2.2, 2.2, 2.2, '#FFC93C', { chao: 21 });
  }
  function cofre(T, x, y) {
    sombra(T, x, y, 14, 14); T.objeto();
    T.caixa(x, y, 1, 14, 14, 15, '#5E6B80', { tex: (f, a, b) => { if (f !== ESQ) return; const d = Math.hypot(a - 6.5, b - 7.5); return a < 1 || a > 12 || b < 1 || b > 13 ? '#445064' : d < 1 ? '#445064' : d < 3.6 ? '#FFC93C' : a === 2 && b % 4 === 1 ? '#2F3746' : undefined; } });
  }
  function bebedouro(T, x, y) {
    sombra(T, x, y, 10, 10); T.objeto();
    T.caixa(x, y, 0, 10, 10, 20, '#EEF1F5', { tex: (f, a, b) => f === ESQ && b > 9 && b < 16 && a > 1 && a < 8 ? (b === 13 && a === 3 ? '#E2574C' : b === 13 && a === 6 ? '#3B7BDB' : '#B9C4D2') : undefined });
    T.objeto(); T.cilindro(x + 5, y + 5, 20, 2.4, 3, '#8FD3FF').cilindro(x + 5, y + 5, 23, 4.4, 10, '#8FD3FF');
  }
  function poltrona(T, x, y, c) { // pufe
    sombra(T, x - 6, y - 6, 12, 12); T.objeto(); T.bola(x, y, 4, 7.5, 7.5, 6, c, { chao: 0 }); T.bola(x - 2.5, y - 2.5, 7, 6, 6, 6.5, c);
  }
  function mesinha(T, x, y, c = MADC, giro = 0) {
    const l = giro ? 14 : 22, p = giro ? 22 : 14;
    sombra(T, x, y, l, p); T.objeto();
    for (const [i, j] of [[1, 1], [l - 3, 1], [1, p - 3], [l - 3, p - 3]]) T.caixa(x + i, y + j, 0, 2, 2, 7, c);
    T.caixa(x, y, 7, l, p, 2, c);
    T.objeto(); papeis(T, x + 3, y + 4, 9); caneca(T, x + l - 6, y + p - 6, 9, '#E2574C');
  }
  function caminha(T, x, y, c = '#C25B4A') { // x, y: o centro
    sombra(T, x - 9, y - 9, 18, 18); T.objeto(); T.cilindro(x, y, 0, 11, 4, c, { tampa: tom(c, 1.12) }); T.n++; T.cilindro(x, y, 1, 8, 3, c, { tampa: '#F3E2C4' });
  }
  function caixas(T, x, y) {
    sombra(T, x, y, 15, 13);
    const fita = f => (g, a) => g !== DIR && a > f && a < f + 3 ? '#E9CF9E' : undefined;
    T.objeto(); T.caixa(x, y, 0, 14, 12, 10, '#C9965B', { tex: fita(5) }); T.objeto(); T.caixa(x + 2, y + 2, 10, 10, 9, 7, '#D8A66B', { tex: fita(3) });
  }
  function violao(T, x, y) { T.objeto(); T.placa(figura(['....KK', '...KxxK', '....KK', '....KK', '....KK', '....KK', '....KK', '....KK', '...KbbK', '..KbbbbK', '..KbbbbK', '...KbbK', '..KbbbbK', '.KbbKKbbK', '.KbKxxKbK', '.KbbKKbbK', '.KbbbbbbK', '..KbbbbK', '...KKKK'], { K, x: '#6B3F22', b: '#D88A3C' }), x, y, 0); }
  function globo(T, x, y, z) { T.objeto(); T.cilindro(x, y, z, 2.6, 1.5, '#6B3F22').bola(x, y, z + 6, 4.4, 4.4, 4.4, '#3B8FD9').bola(x + 1.2, y + 2.5, z + 7, 2.6, 2.4, 2.8, '#5DB556'); }
  function estatua(T, x, y) {
    sombra(T, x, y, 14, 14); T.objeto(); const o = '#F2B632';
    T.caixa(x, y, 0, 14, 14, 10, '#E8E4DA').caixa(x + 1, y + 1, 10, 12, 12, 2, '#E8E4DA');
    T.objeto(); T.caixa(x + 3, y + 5, 12, 3, 4, 8, o).caixa(x + 8, y + 5, 12, 3, 4, 8, o).caixa(x + 3, y + 4, 20, 8, 6, 10, o).caixa(x + 11, y + 5, 22, 2, 4, 14, o).caixa(x + 1, y + 5, 21, 2, 4, 8, o).bola(x + 7, y + 7, 34.5, 4.6, 4.6, 4.8, o).bola(x + 12, y + 7, 38, 2.4, 2.4, 2.4, '#FFE9A8');
  }

  root.Moveis = { PISOS, FORROS, janela, sinal, NOME, TELAS, sombra, mesa, monitor, cadeira, caneca, papeis, teclado, luminaria, pato, planta, estante, cafe, aparador, servidor, arquivo, geladeira, aquario, trofeus, fliper, impressora, cama, sofa, recepcao, cofre, bebedouro, poltrona, mesinha, caminha, caixas, violao, globo, estatua, MAD, MADC, BRANCO, GRAFITE };
})(globalThis);
