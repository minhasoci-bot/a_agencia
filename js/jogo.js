// A partida: o HUD por cima da cena, as janelas, as jogadas e a conversa com a página que mostra o jogo num iframe.
(function (root) {
  const G = root.Agencia, { PESSOAS, MINHA: eu, VIZINHOS: VIZ, DIARIO: diario } = root.Dados, { rosto, icone, balao, capa, seta, palco, mostra, ondeFica, tempo } = root.Desenho;
  const H = G.HORA, acaso = Math.random;
  const $ = sel => document.querySelector(sel);
  const num = n => n.toLocaleString('pt-BR');
  const esc = texto => String(texto).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const primeiro = id => PESSOAS[id].nome;

  let salto = 0; // só o botão de avançar o tempo mexe aqui
  const agora = () => Date.now() + salto;
  // uso: a ferramenta na mão. job: o job escolhido para as mesas livres. janela: 'mesa', 'jobs', 'diario', 'cao' ou null.
  const E = { mesa: 0, visita: null, uso: 'ver', job: null, janela: null, amigos: false, perto: null, telaFora: false };
  const casa = () => (E.visita ? VIZ[E.visita] : eu), quantas = () => (E.visita ? casa().mesas.length : MESAS);
  // MESA_NOVA: nível e verba das mesas 5 e 6
  const MESA_NOVA = [[3, 300], [5, 800]], MESAS = 6;
  const FASES = [[1, 'Freela no quarto'], [4, 'Mesa no coworking'], [7, 'Sala comercial'], [11, 'Agência'], [18, 'Holding']];
  const fase = n => FASES.filter(([m]) => n >= m).at(-1)[1];
  const anotar = t => { diario.unshift(t); diario.length = Math.min(diario.length, 6); };
  const acesso = id => { const c = PESSOAS[id].circulo; return { pegar: c <= 3, ajudar: c <= 4 }; };

  /* ---------- iframe ---------- */
  const dentro = root.parent !== root;
  const TEMAS = ['classico', 'noite', 'rosa', 'verde', 'laranja'];
  // Destino aberto: as mensagens só levam medidas da tela, nada da pessoa.
  const contar = (tipo, dados) => { if (dentro) root.parent.postMessage({ de: 'a-agencia', tipo, ...dados }, '*'); };
  // O jogo enche o espaço que tiver. Esta é a altura que ele pede: a da janela do navegador, menos as barras em volta.
  const contarAltura = () => contar('altura', { altura: Math.round(Math.min(Math.max(outerHeight - 220, 480), 1000)) });
  function usarTema(tema) { if (TEMAS.includes(tema)) document.documentElement.dataset.tema = tema; }
  addEventListener('message', e => {
    if (!dentro || e.source !== root.parent || e.data?.para !== 'a-agencia') return;
    if (e.data.tipo === 'altura') contarAltura();
    if (e.data.tipo === 'tema') usarTema(e.data.tema);
    if (e.data.tela) E.telaFora = true;
    pintar();
  });

  /* ---------- avisos ---------- */
  let relogioAviso;
  function avisar(texto) {
    const el = $('.aviso'); el.textContent = texto; el.classList.add('vai');
    clearTimeout(relogioAviso); relogioAviso = setTimeout(() => el.classList.remove('vai'), 3500);
  }
  // O número que sobe da mesa quando entra verba.
  function sobe(i, texto) {
    const el = document.createElement('span'), [x, y] = ondeFica(i);
    el.className = 'sobe'; el.ariaHidden = 'true'; el.innerHTML = icone('verba') + esc(texto); el.style.left = x + 'px'; el.style.top = y + 'px';
    $('.cena').append(el); setTimeout(() => el.remove(), 1600);
  }

  /* ---------- ferramentas ---------- */
  const FERRAMENTAS = {
    ver: { nome: 'Ver', icone: 'cursor', dica: 'Clique numa mesa para abrir.' },
    aceitar: { nome: 'Jobs', icone: 'pasta', dica: 'Escolha um job e clique numa mesa livre.' },
    resolver: { nome: 'Resolver', icone: 'cafe', dica: 'Clique numa mesa com problema.' },
    adiantar: { nome: 'Adiantar', icone: 'raio', dica: 'Clique num job em andamento.' },
    entregar: { nome: 'Entregar', icone: 'aviao', dica: 'Clique num job pronto.' },
    pegar: { nome: 'Pegar', icone: 'mao', dica: 'Clique num job pronto para pegar uma peça.' }
  };
  const naBarra = () => (E.visita ? ['ver', 'resolver', 'pegar'] : ['ver', 'aceitar', 'resolver', 'adiantar', 'entregar']);
  const precoDeAdiantar = mesa => Math.max(10, Math.round(G.job(mesa.job).custo * 0.15));
  // Esta ferramenta tem o que fazer nesta mesa?
  function serve(uso, mesa, id = E.visita) {
    if (!mesa || uso === 'ver') return false;
    const s = G.situacao(mesa, agora()), pode = id ? acesso(id) : null;
    if (uso === 'aceitar') return !id && s.fase === 'livre';
    if (uso === 'resolver') return !!s.problema && (!id || pode.ajudar);
    if (uso === 'adiantar') return !id && s.fase === 'fazendo' && !mesa.adiantou[s.etapa] && eu.verba >= precoDeAdiantar(mesa);
    if (uso === 'entregar') return !id && s.fase === 'pronto';
    return !!id && pode.pegar && s.fase === 'pronto' && !mesa.levadas.eu && G.rende(mesa, agora()).livres > 0;
  }
  const emQuais = uso => casa().mesas.flatMap((m, i) => (serve(uso, m) ? [i] : []));

  /* ---------- o que aparece no HUD ---------- */
  function perfil() {
    const n = G.nivelDe(eu.xp), de = G.xpDoNivel(n), ate = G.xpDoNivel(n + 1);
    return `<div class="conta xp">${icone('nivel')}<div><b>Nível ${n}</b> <span class="peq">${eu.xp - de} de ${ate - de} XP</span><div class="barra"><i style="width:${(eu.xp - de) / (ate - de) * 100}%"></i></div></div></div><div class="conta">${icone('verba')}<div><b>${num(eu.verba)}</b><span class="peq">de verba</span></div></div>`;
  }
  function placa() {
    const f = FERRAMENTAS[E.uso], alvo = E.perto !== null && $(`[data-mesa="${E.perto}"]`)?.getAttribute('aria-label').split(': ');
    if (alvo) return `<h1>${alvo[0]}</h1><p class="peq">${alvo.slice(1).join(': ')}</p>`;
    if (E.uso !== 'ver') return `<h1>${icone(f.icone)}${f.nome}</h1><p class="peq">${E.uso === 'aceitar' && E.job ? `${G.job(E.job).nome}: clique numa mesa livre.` : f.dica}</p>`;
    return E.visita ? `<h1>Agência de ${esc(primeiro(E.visita))}</h1><p class="peq">Nível ${G.nivelDe(casa().xp)}, ${fase(G.nivelDe(casa().xp)).toLowerCase()}</p>` : `<h1>A agência</h1><p class="peq">${fase(G.nivelDe(eu.xp))}</p>`;
  }
  const atalho = (nome, dados, rotulo, extra = '') => `<button class="atalho" ${dados} aria-label="${rotulo}" title="${rotulo}" ${extra}>${icone(nome)}</button>`;
  const atalhos = () => atalho('jornal', 'data-abrir="diario"', 'O que aconteceu') + atalho('cao', 'data-abrir="cao"', 'Cachorro') + atalho('relogio', 'data-jogar="tempo"', 'Avançar 1 hora (só nesta prévia)') + (document.fullscreenEnabled || E.telaFora ? atalho('tela', 'data-tela', 'Tela cheia') : '');
  const ferramentas = () => naBarra().map(id => {
    const f = FERRAMENTAS[id], n = id === 'adiantar' || id === 'ver' ? 0 : emQuais(id).length;
    return `<button class="ferramenta" data-usar="${id}" aria-pressed="${E.uso === id}">${icone(f.icone)}<span>${f.nome}</span>${n ? `<b class="selo">${n}<span class="oculto"> ${n > 1 ? 'mesas' : 'mesa'}</span></b>` : ''}</button>`;
  }).join('');
  const volta = () => (E.visita ? `<button class="tabuleta" data-visitar="">${icone('volta')}<span>Minha agência</span></button>` : '');
  const amigos = () => `<button class="aba" data-amigos aria-expanded="${E.amigos}" aria-controls="amigos">${icone('amigos')}<span>Amigos</span></button><div class="caixa gaveta" id="amigos" ${E.amigos ? '' : 'inert'}><header><h2>Amigos</h2><button class="fechar" data-amigos aria-label="Fechar">×</button></header><div class="vizinhos">${Object.entries(VIZ).sort((a, b) => b[1].xp - a[1].xp).map(([id, v]) => {
    const tem = [['pegar', 'mao', 'tem peça para pegar'], ['resolver', 'cafe', 'precisa de ajuda']].filter(([uso]) => v.mesas.some(m => serve(uso, m, id)));
    return `<button data-visitar="${id}" aria-pressed="${E.visita === id}">${rosto(id)}<span>${esc(primeiro(id))}<br><span class="suave peq">nível ${G.nivelDe(v.xp)}</span></span><span class="tem">${tem.map(([, i, diz]) => `${icone(i)}<span class="oculto">${diz}</span>`).join('')}</span></button>`;
  }).join('')}</div></div>`;

  /* ---------- janelas ---------- */
  function jobs(dados) {
    const n = G.nivelDe(eu.xp);
    return `<div class="jobs">${G.JOBS.map(j => `<button ${dados}="${j.id}" ${n < j.nivel || eu.verba < j.custo ? 'disabled' : ''}>${capa(j.id)}<strong>${j.nome}</strong><span class="peq">custa ${num(j.custo)}</span><span class="suave peq">${n < j.nivel ? `abre no nível ${j.nivel}` : `${j.horas} h${j.entregas > 1 ? `, ${j.entregas} entregas` : ''}, ${j.xp} XP`}</span><span class="peq">rende ${num(j.pecas * j.valor * j.entregas)}</span></button>`).join('')}</div>`;
  }
  function mesa(dono, i) {
    const mesa = dono.mesas[i], s = G.situacao(mesa, agora()), meu = dono === eu;
    if (!mesa) {
      const [nivel, custo] = MESA_NOVA[i - 4], falta = G.nivelDe(eu.xp) < nivel ? `Abre no nível ${nivel}.` : eu.verba < custo ? 'A verba ainda não cobre esta mesa.' : '';
      return `<p class="fala">${balao('cadeado')}<span>Mais uma pessoa na equipe, mais um job ao mesmo tempo. Custa ${custo} de verba.</span></p><div class="botoes"><button class="botao chama" data-jogar="mesa" ${falta ? 'disabled' : ''}>abrir mesa</button></div>${falta ? `<p class="suave peq nota">${falta}</p>` : ''}`;
    }
    if (s.fase === 'livre') return meu ? `<p class="suave">Escolha o próximo job.</p>${jobs('data-aceitar')}` : '<p>Nenhum job nesta mesa agora.</p>';
    const j = G.job(mesa.job), r = G.rende(mesa, agora());
    if (s.fase === 'pronto') {
      if (meu) return `<p class="fala">${balao('pronto')}<span><strong>${j.nome}</strong> pronto. Você entrega ${r.pecas} de ${j.pecas} peças e recebe ${num(r.pecas * j.valor)} de verba.</span></p><div class="botoes"><button class="botao chama" data-jogar="entregar">entregar job</button></div><p class="suave peq nota">Quem demora a entregar pode perder peças para os amigos. Pelo menos ${r.piso} são sempre suas.</p>`;
      const ja = mesa.levadas.eu;
      if (!acesso(E.visita).pegar) return `<p><strong>${j.nome}</strong> pronto, esperando a entrega.</p><p class="suave peq nota">Aqui você pode visitar${acesso(E.visita).ajudar ? ' e ajudar' : ''}, mas não pegar peças.</p>`;
      return `<p><strong>${j.nome}</strong> pronto, esperando a entrega.</p><div class="botoes"><button class="botao chama" data-jogar="pegar" ${ja || !r.livres ? 'disabled' : ''}>pegar uma peça</button></div><p class="suave peq nota">${ja ? 'Você já pegou a sua.' : r.livres ? `Vale ${j.valor} de verba.${dono.cao ? ' Cuidado com o cachorro.' : ''}` : 'O que sobrou é do dono.'}</p>`;
    }
    const prob = s.problema && G.PROBLEMAS[s.problema.tipo], custo = precoDeAdiantar(mesa);
    return `<p><strong>${j.nome}</strong>${j.entregas > 1 ? `, entrega ${mesa.entrega} de ${j.entregas}` : ''}</p><p class="suave">${s.etapa}. Faltam ${tempo(s.falta)}.</p><div class="barra nota"><i style="width:${s.andou * 100}%"></i></div>${prob ? `<p class="cita fala">${balao(s.problema.tipo)}<span><strong>${prob.nome}.</strong> ${meu ? `Se ninguém resolver, o job perde ${Math.round(prob.perda * 100)}% das peças.` : 'Sua ajuda rende 2 XP e 5 de verba.'}</span></p>` : ''}<div class="botoes">${prob && (meu || acesso(E.visita).ajudar) ? `<button class="botao chama" data-jogar="resolver">${prob.acao.toLowerCase()}</button>` : ''}${meu ? `<button class="botao" data-jogar="adiantar" ${mesa.adiantou[s.etapa] || eu.verba < custo ? 'disabled' : ''}>${mesa.adiantou[s.etapa] ? 'etapa já adiantada' : `adiantar (${custo} de verba)`}</button>` : ''}</div>`;
  }
  const JANELAS = {
    mesa: () => [`Mesa ${E.mesa + 1}`, mesa(casa(), E.mesa)],
    jobs: () => ['Jobs', `<p class="suave">Escolha um job e depois clique nas mesas livres.</p>${jobs('data-escolher')}`],
    diario: () => ['O que aconteceu', `<ul class="diario">${diario.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`],
    cao: () => ['Cachorro', eu.cao ? '<p>Pastel está de guarda e pode flagrar quem tentar pegar suas peças.</p>' : `<p>O Pastel vigia seus jobs por 30 dias e pode flagrar quem tentar pegar suas peças. A adoção custa 250 de verba.</p><div class="botoes"><button class="botao chama" data-jogar="cao" ${eu.verba < 250 ? 'disabled' : ''}>adotar</button></div>${eu.verba < 250 ? '<p class="suave peq nota">A verba ainda não cobre a adoção.</p>' : ''}`]
  };
  function janela() {
    if (!E.janela) return '';
    const [titulo, corpo] = JANELAS[E.janela]();
    return `<header><h2 id="titulo">${titulo}</h2><button class="fechar" data-fechar aria-label="Fechar">×</button></header><div class="corpo">${corpo}</div>`;
  }
  // Na tela larga, a janela de uma mesa abre ao lado dela. As outras ficam no meio, e no celular todas ficam embaixo.
  function posiciona() {
    const el = $('.janela'), perto = E.janela === 'mesa' && innerWidth > 700; el.classList.toggle('perto', perto);
    if (!perto) return el.removeAttribute('style');
    const [x, y] = ondeFica(E.mesa), l = el.offsetWidth, a = el.offsetHeight, folga = innerWidth / 14, cabe = x + folga + l < innerWidth - 60;
    el.style.left = Math.max(12, cabe ? x + folga : x - folga - l) + 'px';
    el.style.top = Math.max(12, Math.min(y - a / 2, innerHeight - a - 104)) + 'px';
  }
  let quemAbriu = null; // para o foco voltar a quem abriu a janela
  const marcaDe = el => { const [k, v] = Object.entries(el?.dataset ?? {})[0] ?? []; return k ? `[data-${k}="${v}"]` : null; };
  function abrir(qual) {
    if (!E.janela) quemAbriu = marcaDe(document.activeElement);
    E.janela = qual; if (innerWidth <= 700) E.amigos = false; pintar(); $('.janela').focus({ preventScroll: true });
  }
  function fechar() {
    if (!E.janela) return;
    const tinhaFoco = $('.janela').contains(document.activeElement);
    E.janela = null; pintar(); if (tinhaFoco && quemAbriu) $(quemAbriu)?.focus({ preventScroll: true });
  }

  /* ---------- jogadas ---------- */
  const jogadas = {
    aceitar() { const r = G.aceitar(eu, E.mesa, E.job, agora(), acaso); return r.erro ? r : { diz: 'Job aceito. A equipe já começou.' }; },
    entregar() {
      const m = eu.mesas[E.mesa], j = m?.job && G.job(m.job), r = G.entregar(eu, E.mesa, agora(), acaso); if (r.erro) return r;
      anotar(`Você entregou ${j.nome} e recebeu ${num(r.ganho)} de verba.`);
      return { sobe: `+${num(r.ganho)}`, diz: r.subiu ? `Você chegou ao nível ${G.nivelDe(eu.xp)}.` : `Entregue: ${num(r.ganho)} de verba e ${j.xp} XP.` };
    },
    resolver() {
      if (E.visita && !acesso(E.visita).ajudar) return { erro: 'Aqui você pode visitar, mas não ajudar.' };
      const r = E.visita ? G.ajudar(VIZ[E.visita], E.mesa, { id: 'eu', agencia: eu }, agora()) : G.resolver(eu, E.mesa, agora());
      return r.erro ? r : E.visita ? { sobe: '+5', diz: `${primeiro(E.visita)} agradece. Mais 2 XP e 5 de verba.` } : { diz: 'Resolvido. O job segue inteiro.' };
    },
    adiantar() { const r = G.adiantar(eu, E.mesa, agora()); return r.erro ? r : { diz: 'Etapa adiantada.' }; },
    pegar() {
      if (!acesso(E.visita).pegar) return { erro: 'Aqui você pode visitar, mas não pegar peças.' };
      const r = G.pegar(VIZ[E.visita], E.mesa, { id: 'eu', agencia: eu }, agora(), acaso); if (r.erro) return r;
      const diz = r.flagrado ? `O cachorro viu. Você deixou ${r.multa} de verba para ${primeiro(E.visita)}.` : `Você pegou uma peça de ${primeiro(E.visita)}: ${r.ganho} de verba.`;
      anotar(diz); return { diz, sobe: r.flagrado ? `-${r.multa}` : `+${r.ganho}` };
    },
    mesa() {
      if (E.mesa !== eu.mesas.length) return { erro: `Abra primeiro a mesa ${eu.mesas.length + 1}.` };
      const [n, c] = MESA_NOVA[eu.mesas.length - 4]; if (G.nivelDe(eu.xp) < n || eu.verba < c) return { erro: 'Ainda não dá para abrir esta mesa.' };
      eu.verba -= c; eu.mesas.push({ job: null }); return { diz: 'Mesa aberta.' };
    },
    cao() {
      if (eu.verba < 250) return { erro: 'A verba não cobre a adoção.' };
      eu.verba -= 250; eu.cao = { chance: 0.35, ate: agora() + 30 * 24 * H }; anotar('Pastel chegou à agência e já escolheu um tapete.');
      return { diz: 'Pastel vai vigiar seus jobs por 30 dias.' };
    },
    tempo() {
      // quem deixa job pronto parado recebe visita
      const i = eu.mesas.findIndex(m => G.situacao(m, agora()).fase === 'pronto'); salto += H;
      const q = i >= 0 && ['caio', 'nando', 'malu'].find(id => !eu.mesas[i].levadas[id]);
      if (q) {
        const r = G.pegar(eu, i, { id: q, agencia: VIZ[q] }, agora(), acaso);
        if (r.flagrado) anotar(`Pastel flagrou ${primeiro(q)} na mesa ${i + 1}. Você recebeu ${r.multa} de verba.`);
        else if (r.ok) anotar(`${primeiro(q)} pegou uma peça de ${G.job(eu.mesas[i].job).nome} na sua mesa ${i + 1}.`);
      }
      return { diz: 'Passou uma hora.', fica: true };
    }
  };
  // Faz a jogada na mesa E.mesa. Deu certo, a janela sai da frente para o resultado aparecer.
  function jogar(qual) {
    const r = jogadas[qual]();
    if (r.erro || r.fica) pintar(); else if (E.janela) fechar(); else pintar();
    avisar(r.erro || r.diz); if (r.sobe) sobe(E.mesa, r.sobe);
  }

  /* ---------- pintura ---------- */
  // Só troca o pedaço do HUD que mudou, e devolve o foco e a rolagem a quem estava lá.
  const pintado = {};
  function por(parte, html) {
    if (pintado[parte] === html) return; pintado[parte] = html;
    const el = $(`[data-parte="${parte}"]`), foco = el.contains(document.activeElement) && marcaDe(document.activeElement), rola = [...el.querySelectorAll('.corpo,.vizinhos')].map(x => x.scrollTop);
    el.innerHTML = html;
    el.querySelectorAll('.corpo,.vizinhos').forEach((x, i) => { x.scrollTop = rola[i] ?? 0; });
    if (foco) $(foco)?.focus({ preventScroll: true });
  }
  // O retrato muda quando algo visível muda sozinho com o tempo.
  const retrato = () => casa().mesas.map(m => { const s = G.situacao(m, agora()); return s.fase + (s.etapa || '') + (s.problema?.tipo || '') + Math.ceil((s.falta || 0) / 60000); }).join('|');
  let ultimo = '';
  function pintar() {
    ultimo = retrato();
    if (!naBarra().includes(E.uso)) E.uso = 'ver';
    for (const [parte, html] of Object.entries({ perfil, atalhos, ferramentas, volta, amigos, janela })) por(parte, html());
    document.documentElement.classList.toggle('com-amigos', E.amigos);
    $('.janela').hidden = !E.janela; $('.janela').dataset.qual = E.janela ?? '';
    mostra(casa(), quantas(), E.janela === 'mesa' ? E.mesa : null, E.janela === 'mesa' ? [E.mesa] : emQuais(E.uso));
    por('placa', placa()); posiciona();
  }
  setInterval(() => { if (!document.hidden && retrato() !== ultimo) pintar(); }, 1000);

  /* ---------- toques ---------- */
  const toques = {
    mesa(v) {
      E.mesa = +v;
      if (E.uso === 'ver' || !casa().mesas[E.mesa]) abrir('mesa');
      else if (E.uso === 'aceitar' && !E.job) abrir('jobs');
      else { E.janela = null; jogar(E.uso); }
    },
    usar(v) {
      E.uso = v; E.janela = null; if (v !== 'aceitar') E.job = null;
      seta(FERRAMENTAS[v].icone).then(u => $('.cena').style.setProperty('--seta', `url(${u}) ${v === 'ver' ? '0 0' : '8 8'}, pointer`));
      if (v === 'aceitar') abrir('jobs'); else pintar();
    },
    escolher(v) { E.job = v; fechar(); },
    aceitar(v) { E.job = v; jogar('aceitar'); if (E.uso !== 'aceitar') E.job = null; },
    visitar(v) { Object.assign(E, { visita: v || null, mesa: 0, janela: null, uso: 'ver', job: null, perto: null }); if (innerWidth <= 700) E.amigos = false; toques.usar('ver'); },
    amigos() { E.amigos = !E.amigos; if (E.amigos && innerWidth <= 700) E.janela = null; pintar(); if (!E.amigos) $('.aba').focus({ preventScroll: true }); },
    abrir(v) { E.janela === v ? fechar() : abrir(v); },
    fechar,
    jogar,
    tela() {
      if (E.telaFora) return contar('tela');
      (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => avisar('Este navegador não deixou abrir em tela cheia.'));
    }
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('button,g[data-mesa]');
    if (!b && e.target.closest('.cena')) return E.janela ? fechar() : E.amigos ? toques.amigos() : undefined;
    if (!b || b.disabled) return;
    for (const [chave, valor] of Object.entries(b.dataset)) if (Object.hasOwn(toques, chave)) return toques[chave](valor);
  });
  document.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('g[data-mesa]')) { e.preventDefault(); e.target.focus(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
    if (e.key === 'Escape') { if (E.janela) fechar(); else if (E.amigos) toques.amigos(); else if (E.uso !== 'ver') toques.usar('ver'); }
  });

  /* ---------- começo ---------- */
  usarTema(new URLSearchParams(location.search).get('tema'));
  palco($('.cena'), agora, pintar, n => { E.perto = n; por('placa', placa()); });
  toques.usar('ver');
  if (dentro) { contarAltura(); addEventListener('resize', contarAltura); }
})(globalThis);
