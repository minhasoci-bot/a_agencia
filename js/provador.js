// O provador: monta o visual com abas de peças, paletas de cor e a pessoa grande girando ao lado.
// Fica fora do HUD do jogo: recebe o catálogo e o visual atual, e devolve o visual montado em aoSalvar.
(function (root) {
  const V = root.Visual;
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

  // O que cada aba mostra: grupos de peças (com o recorte da miniatura) e a paleta de cor que vai junto.
  const ABAS = [
    { id: 'corpo', nome: 'Corpo', grupos: [{ cor: ['pele', 'peles', 'Pele'] }, { parte: 'rosto', titulo: 'Expressão', recorte: 'rosto' }] },
    { id: 'cabelo', nome: 'Cabelo', grupos: [{ parte: 'cabelo', recorte: 'cabeca', cor: ['corCabelo', 'cabelos', 'Cor do cabelo e da barba'] }] },
    { id: 'cima', nome: 'Parte de cima', grupos: [{ parte: 'cima', recorte: 'tronco', cor: ['corCima', 'roupas', 'Cor'] }] },
    { id: 'baixo', nome: 'Parte de baixo', grupos: [{ parte: 'baixo', recorte: 'pernas', cor: ['corBaixo', 'roupas', 'Cor'] }] },
    { id: 'pes', nome: 'Calçado', grupos: [{ parte: 'pes', recorte: 'pes', cor: ['corPes', 'roupas', 'Cor'] }] },
    { id: 'extras', nome: 'Acessórios', grupos: [{ parte: 'chapeu', titulo: 'Na cabeça', recorte: 'cabeca', cor: ['corChapeu', 'roupas', 'Cor'] }, { parte: 'oculos', titulo: 'Óculos', recorte: 'rosto' }, { parte: 'barba', titulo: 'Barba', recorte: 'rosto' }] }
  ];
  // Recortes da figura (x, y, largura, altura), em pontos da figura de 24 x 44.
  const RECORTES = { cabeca: [0, 0, 24, 22], rosto: [3, 7, 18, 14], tronco: [0, 18, 24, 18], pernas: [2, 28, 20, 16], pes: [2, 33, 20, 11] };

  const imagens = new Map();
  function imagem(f, [x, y, l, a] = [0, 0, f.l, f.a]) {
    const k = f.px; let porRecorte = imagens.get(k);
    if (!porRecorte) { if (imagens.size > 300) imagens.clear(); imagens.set(k, porRecorte = new Map()); }
    const chave = `${x},${y},${l},${a}`;
    if (!porRecorte.has(chave)) {
      const c = document.createElement('canvas'), px = new Uint32Array(l * a);
      for (let j = 0; j < a; j++) for (let i = 0; i < l; i++) px[j * l + i] = f.px[(y + j) * f.l + x + i] || 0;
      c.width = l; c.height = a; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px.buffer), l, a), 0, 0);
      porRecorte.set(chave, c.toDataURL());
    }
    return porRecorte.get(chave);
  }

  const P = { el: null, cfg: null, v: null, salvo: null, aba: 'corpo', giro: 0, desfazer: [], salvando: false, aoSalvar: null, boasVindas: false, foco: null };
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const nome = id => P.cfg.nomes?.[id] ?? id;

  function pessoaGrande() {
    const lado = V.ORDEM[P.giro], f = V.pessoa(P.v, P.cfg, lado, 0);
    return `<img src="${imagem(f)}" width="${V.L * 5}" height="${V.A * 5}" alt="Seu visual, ${['de frente para a direita', 'de frente para a esquerda', 'de costas para a esquerda', 'de costas para a direita'][P.giro]}">`;
  }
  function opcoes(g) {
    return `<div class="pv-pecas" role="group" aria-label="${esc(g.titulo || nome(g.parte))}">${P.cfg.partes[g.parte].map(id => {
      const nada = id === 'nenhum' || id === 'nenhuma', f = V.pessoa({ ...P.v, [g.parte]: id }, P.cfg, 0, 0);
      const desenho = nada ? '<span class="pv-nada" aria-hidden="true"></span>' : `<img src="${imagem(f, RECORTES[g.recorte])}" alt="">`;
      return `<button class="pv-peca" data-pv-peca="${g.parte}:${id}" aria-pressed="${P.v[g.parte] === id}" title="${esc(nome(id))}">${desenho}<span class="oculto">${esc(nome(id))}</span></button>`;
    }).join('')}</div>`;
  }
  function paleta([campo, lista, titulo]) {
    return `<p class="pv-rotulo">${esc(titulo)}</p><div class="pv-cores" role="group" aria-label="${esc(titulo)}">${P.cfg[lista].map((c, i) =>
      `<button class="pv-cor" data-pv-cor="${campo}:${i}" style="--cor:${c}" aria-pressed="${P.v[campo] === i}" aria-label="${esc(titulo)} ${i + 1}"></button>`).join('')}</div>`;
  }
  function conteudo() {
    const aba = ABAS.find(a => a.id === P.aba), mudou = !igual(P.v, P.salvo);
    const grupos = aba.grupos.map(g => `<section class="pv-grupo">${g.parte ? `${g.titulo ? `<p class="pv-rotulo">${esc(g.titulo)}</p>` : ''}${opcoes(g)}` : ''}${g.cor && !(g.parte === 'chapeu' && P.v.chapeu === 'nenhum') ? paleta(g.cor) : ''}</section>`).join('');
    const aviso = P.aba === 'baixo' && P.v.cima === 'vestido' ? '<p class="peq suave">O vestido já vai até o joelho: a parte de baixo não aparece.</p>' : '';
    return `
      <header><h2 id="pv-titulo">${P.boasVindas ? 'Monte seu visual' : 'Provador'}</h2><button class="fechar" data-pv-fechar aria-label="Fechar">×</button></header>
      <div class="pv-abas" role="tablist">${ABAS.map(a => `<button role="tab" class="aba-pv" data-pv-aba="${a.id}" aria-selected="${a.id === P.aba}">${esc(a.nome)}</button>`).join('')}</div>
      <div class="pv-meio">
        <div class="pv-lista" role="tabpanel">${P.boasVindas ? '<p class="peq suave">É assim que os outros jogadores vão ver você no bairro. Dá para mudar quando quiser.</p>' : ''}${aviso}${grupos}</div>
        <div class="pv-vitrine">
          <div class="pv-palco">${pessoaGrande()}</div>
          <div class="pv-giro">
            <button class="botao" data-pv-girar="-1" aria-label="Girar para a esquerda">⟲</button>
            <button class="botao" data-pv-girar="1" aria-label="Girar para a direita">⟳</button>
          </div>
          <div class="pv-giro">
            <button class="botao" data-pv-sortear title="Sortear um visual">Sortear</button>
            <button class="botao" data-pv-desfazer ${P.desfazer.length ? '' : 'disabled'}>Desfazer</button>
          </div>
          <button class="botao chama pv-salvar" data-pv-salvar ${mudou && !P.salvando ? '' : 'disabled'}>${P.salvando ? 'Salvando...' : mudou ? 'Salvar visual' : 'Visual salvo'}</button>
        </div>
      </div>`;
  }

  function pintar() {
    const ativo = document.activeElement, chave = ativo && P.el.contains(ativo) ? [...Object.entries(ativo.dataset)].find(([k]) => k.startsWith('pv'))?.join('=') : null;
    const rola = P.el.querySelector('.pv-lista')?.scrollTop ?? 0;
    P.el.innerHTML = conteudo();
    P.el.querySelector('.pv-lista').scrollTop = rola;
    if (chave) { const [k, val] = chave.split('='); const sel = `[data-${k.replace(/[A-Z]/g, m => '-' + m.toLowerCase())}="${val}"]`; P.el.querySelector(sel)?.focus({ preventScroll: true }); }
  }
  function muda(novo) {
    if (igual(novo, P.v)) return;
    P.desfazer.push(P.v); if (P.desfazer.length > 40) P.desfazer.shift();
    P.v = novo; pintar();
  }

  const toques = {
    pvAba(v) { P.aba = v; pintar(); },
    pvPeca(v) { const [k, id] = v.split(':'); muda({ ...P.v, [k]: id }); },
    pvCor(v) { const [k, i] = v.split(':'); muda({ ...P.v, [k]: +i }); },
    pvGirar(v) { P.giro = (P.giro + +v + 4) % 4; pintar(); },
    pvSortear() { muda(V.sorteado(P.cfg, Math.random().toString(36))); },
    pvDesfazer() { if (P.desfazer.length) { P.v = P.desfazer.pop(); pintar(); } },
    async pvSalvar() {
      if (P.salvando) return;
      P.salvando = true; pintar();
      const ok = await P.aoSalvar?.(P.v);
      P.salvando = false;
      if (ok) { P.salvo = P.v; P.boasVindas = false; }
      pintar();
    },
    pvFechar: fechar
  };

  // jaSalvo: falso quando o visual mostrado é só um sorteio, ainda não guardado.
  function abrir({ cfg, visual, aoSalvar, boasVindas = false, jaSalvo = !boasVindas }) {
    if (!P.el) {
      P.el = document.createElement('section');
      P.el.className = 'caixa provador'; P.el.setAttribute('role', 'dialog'); P.el.setAttribute('aria-modal', 'true'); P.el.setAttribute('aria-labelledby', 'pv-titulo'); P.el.tabIndex = -1;
      const fundo = document.createElement('div'); fundo.className = 'pv-fundo'; fundo.dataset.pvFechar = '';
      (document.querySelector('main') || document.body).append(fundo, P.el);
      document.addEventListener('click', e => {
        if (P.el.hidden) return;
        const b = e.target.closest('[data-pv-fechar],.provador button');
        if (!b || b.disabled) return;
        for (const [k, val] of Object.entries(b.dataset)) if (Object.hasOwn(toques, k)) { e.stopPropagation(); return toques[k](val); }
      }, true);
      document.addEventListener('keydown', e => {
        if (P.el.hidden) return;
        if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); fechar(); }
        else if (e.key === 'Tab') { // o foco não sai do provador
          const f = [...P.el.querySelectorAll('button:not(:disabled)')], i = f.indexOf(document.activeElement);
          if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); (e.shiftKey ? f.at(-1) : f[0])?.focus(); }
        }
      }, true);
    }
    Object.assign(P, { cfg, v: visual, salvo: jaSalvo ? visual : null, aoSalvar, boasVindas, desfazer: [], salvando: false, giro: 0, foco: document.activeElement });
    P.el.hidden = false; P.el.previousSibling.hidden = false;
    document.documentElement.classList.add('com-provador');
    pintar();
    P.el.focus({ preventScroll: true });
  }
  function fechar() {
    if (!P.el || P.el.hidden) return;
    P.el.hidden = true; P.el.previousSibling.hidden = true;
    document.documentElement.classList.remove('com-provador');
    P.foco?.focus?.({ preventScroll: true });
  }

  root.Provador = { abrir, fechar, aberto: () => !!P.el && !P.el.hidden, imagem };
})(globalThis);
