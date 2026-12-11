// Todo o desenho do jogo, em SVG: os rostos, as mesas e o escritório.
(function (root) {
  const G = root.Agencia, { PESSOAS, EQUIPE } = root.Dados;
  const PELE = ['#F3C9A5', '#D99E73', '#A86B43', '#7A4A2E', '#EBB58B'];
  const CABELO = ['#2B1D16', '#5A3620', '#A8642E', '#111111', '#8C8C93', '#C4452E'];
  const ROUPA = ['#FF6B1A', '#2B65BD', '#1F7A45', '#7B3FB8', '#D13B66', '#E0A100'];
  const FUNDO = ['#CFE3FB', '#FFE0C7', '#D9F0D5', '#F4D6E6', '#FFF0B8', '#DDD8F7'];
  const tempo = ms => { const m = Math.max(1, Math.ceil(ms / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + m % 60 + ' min' : ''}`; };
  function desenhoRosto(id) {
    const [p, c, corte, r, f] = PESSOAS[id].rosto, pele = PELE[p], cab = CABELO[c];
    const cabelos = [
      `<path d="M27 43q-1-25 23-25t23 25q-5-13-23-13t-23 13z" fill="${cab}"/>`,
      `<path d="M30 46q-2-25 20-25t20 25q-12-3-19-14-6 11-21 14z" fill="${cab}"/>`,
      `<g fill="${cab}"><circle cx="30" cy="36" r="10"/><circle cx="39" cy="25" r="11"/><circle cx="53" cy="22" r="11"/><circle cx="66" cy="29" r="10"/><circle cx="71" cy="40" r="8"/></g>`,
      `<path d="M27 45q-3-28 23-28t23 28l-4-9H31z" fill="${cab}"/><path d="M31 56q2 20 19 20t19-20q-4 8-11 7h-16q-7 1-11-7z" fill="${cab}"/>`
    ];
    const atras = corte === 1 ? `<path d="M24 78q-6-61 26-61t26 61z" fill="${cab}"/>` : '';
    return `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M0 0h100v100H0z" fill="${FUNDO[f]}"/>${atras}<path d="M16 100q3-25 34-25t34 25z" fill="${ROUPA[r]}"/><path d="M42 64h16v14q-8 7-16 0z" fill="${pele}"/><ellipse cx="50" cy="48" rx="21" ry="24" fill="${pele}"/>${cabelos[corte]}<g fill="#20160f"><circle cx="42" cy="49" r="2.5"/><circle cx="58" cy="49" r="2.5"/></g><path d="M43 59q7 6 14 0" fill="none" stroke="#20160f" stroke-width="2.4" stroke-linecap="round"/></svg>`;
  }
  const rosto = id => `<span class="rosto">${desenhoRosto(id)}</span>`;

  /* ---------- escritório ---------- */
  const iso = (x, y, z = 0) => [340 + (x - y) * 95, 112 + (x + y) * 47.5 - z];
  const poli = (pts, cor, extra = '') => `<polygon points="${pts.map(p => p.map(v => v.toFixed(1)).join()).join(' ')}" fill="${cor}" ${extra}/>`;
  function bloco(x, y, l, p, z, h, [topo, frente, lado]) {
    const a = iso(x, y, z + h), b = iso(x + l, y, z + h), c = iso(x + l, y + p, z + h), d = iso(x, y + p, z + h), b0 = iso(x + l, y, z), c0 = iso(x + l, y + p, z), d0 = iso(x, y + p, z);
    return poli([d, c, c0, d0], frente) + poli([b, c, c0, b0], lado) + poli([a, b, c, d], topo);
  }
  function gente(id, cx, cy, digita) {
    const [p, c, corte, r] = PESSOAS[id].rosto;
    return `<g class="${digita ? 'digita' : ''}"><path d="M${cx - 19} ${cy + 6}q0-34 19-34t19 34z" fill="${ROUPA[r]}"/>${corte === 1 ? `<path d="M${cx - 18} ${cy - 18}q-4-40 18-40t18 40z" fill="${CABELO[c]}"/>` : ''}<circle cx="${cx}" cy="${cy - 40}" r="15" fill="${PELE[p]}"/><path d="M${cx - 16} ${cy - 38}q-2-21 16-21t16 21q-5-9-16-10-11 1-16 10z" fill="${CABELO[c]}"/>${corte === 2 ? `<circle cx="${cx}" cy="${cy - 59}" r="8" fill="${CABELO[c]}"/>` : ''}<circle cx="${cx - 5}" cy="${cy - 38}" r="1.8"/><circle cx="${cx + 5}" cy="${cy - 38}" r="1.8"/></g>`;
  }
  const GLIFO = {
    cafe: '<path d="M-9-7h14v9a5 5 0 0 1-5 5h-4a5 5 0 0 1-5-5zM5-4h3a3 3 0 0 1 0 7H5M-5-11v-3M1-11v-3"/>',
    refacao: '<path d="M8-6A10 10 0 1 0 10 3M9-12v7H2"/>',
    reuniao: '<rect x="-10" y="-9" width="20" height="18" rx="2"/><path d="M-10-3h20M-5-12v5M5-12v5"/>',
    pronto: '<path d="M-9 0l6 7L9-7"/>', mais: '<path d="M-8 0H8M0-8V8"/>', cadeado: '<rect x="-8" y="-2" width="16" height="11" rx="2"/><path d="M-5-2v-4a5 5 0 0 1 10 0v4"/>'
  };
  const balao = (cx, cy, glifo, fundo, cor) => `<g transform="translate(${cx} ${cy})"><g class="balao"><path d="M0 27l-7-9h14z" fill="${fundo}"/><circle r="21" fill="${fundo}"/><g fill="none" stroke="${cor}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${GLIFO[glifo]}</g></g></g>`;
  function desenhaMesa(dono, i, ativa, agora) {
    const x = 0.22 + (i % 3) * 1.1, y = 0.4 + Math.floor(i / 3) * 1.2, [cx, cy] = iso(x + 0.42, y + 0.02), mesa = dono.mesas[i], s = G.situacao(mesa, agora);
    const area = [iso(x - 0.1, y - 0.3), iso(x + 0.95, y - 0.3), iso(x + 0.95, y + 0.75), iso(x - 0.1, y + 0.75)];
    const chao = poli(area, mesa ? 'transparent' : '#ffffff40', `class="marcacao" stroke="${mesa ? 'transparent' : '#8A6A45'}" stroke-width="2" stroke-linejoin="round"${mesa ? '' : ' stroke-dasharray="7 6"'}`);
    const grupo = (rotulo, dentro) => `<g class="mesa${ativa === i ? ' ativa' : ''}" role="button" tabindex="0" data-mesa="${i}" aria-label="Mesa ${i + 1}, ${rotulo}">${chao}${dentro}</g>`;
    if (!mesa) return grupo('ainda não aberta', balao(cx, cy + 14, 'cadeado', '#fff', '#54637A'));
    const movel = bloco(x, y + 0.12, 0.85, 0.42, 0, 30, ['#F5E3C8', '#D9B98B', '#C29E6C']);
    if (s.fase === 'livre') return grupo('livre', movel + balao(cx, cy - 34, 'mais', '#fff', '#2B65BD'));
    const pronto = s.fase === 'pronto', coisas = bloco(x + 0.3, y + 0.24, 0.34, 0.05, 30, 22, ['#42536B', pronto ? '#6FD39B' : '#2B3A50', '#1C2733']) + bloco(x + 0.06, y + 0.3, 0.08, 0.08, 30, 9, ['#FF8A47', '#FF6B1A', '#C2410C']);
    const topo = pronto ? balao(cx, cy - 92, 'pronto', '#1F7A45', '#fff') : s.problema ? balao(cx, cy - 92, s.problema.tipo, '#FFD84D', '#3A2B00') : `<rect x="${cx - 34}" y="${cy - 88}" width="68" height="10" rx="5" fill="#fff"/><rect x="${cx - 32}" y="${cy - 86}" width="${(64 * s.andou).toFixed(1)}" height="6" rx="3" fill="#2B65BD"/>`;
    const rotulo = G.job(mesa.job).nome + (pronto ? ', pronto' : `, ${s.etapa}, faltam ${tempo(s.falta)}${s.problema ? '. ' + G.PROBLEMAS[s.problema.tipo].nome : ''}`);
    return grupo(rotulo, `<rect x="${cx - 45}" y="${cy - 110}" width="90" height="140" fill="transparent"/>${gente(EQUIPE[i], cx, cy - 8, !pronto && !s.problema)}${movel}${coisas}${topo}`);
  }
  function sala(dono, total, ativa, agora) {
    const A = iso(0, 0), B = iso(3.5, 0), C = iso(3.5, 2.7), D = iso(0, 2.7), alto = p => [p[0], p[1] - 92], baixo = p => [p[0], p[1] + 9], noite = document.documentElement.dataset.tema === 'noite';
    const vidro = (x0, x1) => poli([iso(x0, 0, 78), iso(x1, 0, 78), iso(x1, 0, 34), iso(x0, 0, 34)], noite ? '#24406B' : '#BFE4FF', 'stroke="#fff" stroke-width="4"');
    const tabuas = Array.from({ length: 6 }, (_, i) => `<path d="M${iso(0, (i + 1) * 0.386).join()}L${iso(3.5, (i + 1) * 0.386).join()}" stroke="#D3A873" stroke-width="1.5"/>`).join('');
    const [dx, dy] = iso(3.2, 2.35), [vx, vy] = iso(3.25, 0.25);
    const cao = dono.cao && dono.cao.ate > agora
      ? `<g transform="translate(${dx} ${dy})"><path class="rabo" d="M20-18q12-4 12-16" fill="none" stroke="#B06A2C" stroke-width="6" stroke-linecap="round"/><path d="M-14-12v12M-4-12v12M8-12v12M17-12v12" stroke="#B06A2C" stroke-width="6" stroke-linecap="round"/><rect x="-20" y="-28" width="42" height="20" rx="10" fill="#C98242"/><circle cx="-24" cy="-34" r="13" fill="#C98242"/><path d="M-33-44l-5 16 9-4zM-17-45l6 15-9-4z" fill="#8A4F1E"/><circle cx="-28" cy="-35" r="2"/><circle cx="-20" cy="-35" r="2"/><circle cx="-24" cy="-29" r="3"/></g>`
      : `<g transform="translate(${dx} ${dy})" opacity=".7"><ellipse rx="26" ry="11" fill="#B98A57"/><ellipse cy="-3" rx="19" ry="7" fill="#E8CBA2"/></g>`;
    const ordem = [...Array(total).keys()].sort((a, b) => (a % 3 + Math.floor(a / 3) * 1.1) - (b % 3 + Math.floor(b / 3) * 1.1));
    return `<svg viewBox="70 8 620 408" role="group" aria-label="Escritório com ${total} mesas">${poli([A, B, alto(B), alto(A)], noite ? '#38507A' : '#F7FBFF')}${poli([A, D, alto(D), alto(A)], noite ? '#2E4468' : '#E1ECF8')}${vidro(0.35, 1.25)}${vidro(1.55, 2.45)}<text transform="matrix(.894 -.447 0 1 ${iso(0, 2.1, 46).join(' ')})" font-family="Varela Round" font-size="30" fill="#FF6B1A" stroke="#FF6B1A" stroke-width=".8">a agência</text>${poli([A, B, C, D], '#E9C592')}${tabuas}${poli([D, C, baixo(C), baixo(D)], '#B98A57')}${poli([B, C, baixo(C), baixo(B)], '#A37747')}<g transform="translate(${vx} ${vy})"><path d="M0-14q-22-12-18-38 18 8 18 38zM0-14q22-14 20-42-20 10-20 42zM0-14q-5-28 2-50 9 24-2 50z" fill="#3D9A57"/><path d="M-12-16h24l-4 22H-8z" fill="#C2410C"/></g>${ordem.map(i => desenhaMesa(dono, i, ativa, agora)).join('')}${cao}</svg>`;
  }

  root.Desenho = { rosto, sala, tempo };
})(globalThis);
