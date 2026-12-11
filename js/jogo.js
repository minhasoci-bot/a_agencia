// A partida: telas, jogadas e a conversa com a página que mostra o jogo num iframe.
(function (root) {
  const G = root.Agencia, { PESSOAS, MINHA: eu, VIZINHOS: VIZ, DIARIO: diario } = root.Dados, { rosto, icone, balao, capa, sala, ligar, tempo } = root.Desenho;
  const H = G.HORA, acaso = Math.random;
  const $ = sel => document.querySelector(sel);
  const num = n => n.toLocaleString('pt-BR');
  const esc = texto => String(texto).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const primeiro = id => PESSOAS[id].nome;

  let salto = 0; // só o botão de avançar o tempo mexe aqui
  const agora = () => Date.now() + salto;
  const E = { mesa: 0, visita: null };
  // MESA_NOVA: nível e verba das mesas 5 e 6
  const MESA_NOVA = [[3, 300], [5, 800]], MESAS = 6;
  const FASES = [[1, 'Freela no quarto'], [4, 'Mesa no coworking'], [7, 'Sala comercial'], [11, 'Agência'], [18, 'Holding']];
  const fase = n => FASES.filter(([m]) => n >= m).at(-1)[1];
  const anotar = t => { diario.unshift(t); diario.length = Math.min(diario.length, 6); };
  const acesso = id => { const c = PESSOAS[id].circulo; return { pegar: c <= 3, ajudar: c <= 4 }; };

  /* ---------- iframe ---------- */
  const dentro = root.parent !== root;
  document.documentElement.classList.toggle('dentro', dentro);
  const TEMAS = ['classico', 'noite', 'rosa', 'verde', 'laranja'];
  // Destino aberto: as mensagens só levam medidas da tela, nada da pessoa.
  const contar = (tipo, dados) => { if (dentro) root.parent.postMessage({ de: 'a-agencia', tipo, ...dados }, '*'); };
  const contarAltura = () => contar('altura', { altura: Math.ceil(document.documentElement.getBoundingClientRect().height) });
  function usarTema(tema) { if (TEMAS.includes(tema)) document.documentElement.dataset.tema = tema; }
  // Com a altura ajustada ao jogo, quem rola é a página de fora: pedimos a ela.
  function mostrar(el) {
    const { top, bottom } = el.getBoundingClientRect();
    if (dentro) contar('mostrar', { topo: top, base: bottom }); else el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  addEventListener('message', e => {
    if (!dentro || e.source !== root.parent || e.data?.para !== 'a-agencia') return;
    if (e.data.tipo === 'altura') contarAltura();
    if (e.data.tipo === 'tema') { usarTema(e.data.tema); pintar(); }
  });

  /* ---------- avisos ---------- */
  let relogioAviso, toque = 0; // toque: altura do último clique, para o aviso aparecer perto dele no iframe
  function avisar(texto) {
    const el = $('.aviso'); el.textContent = texto;
    if (dentro) el.style.top = Math.max(8, Math.min(toque + 28, innerHeight - el.offsetHeight - 8)) + 'px';
    el.classList.add('vai'); clearTimeout(relogioAviso); relogioAviso = setTimeout(() => el.classList.remove('vai'), 3500);
  }

  /* ---------- telas ---------- */
  function painel(dono, i) {
    const mesa = dono.mesas[i], s = G.situacao(mesa, agora()), meu = dono === eu, cab = `<h2>Mesa ${i + 1}</h2>`;
    if (!mesa) {
      const [nivel, custo] = MESA_NOVA[i - 4], falta = G.nivelDe(eu.xp) < nivel ? `Abre no nível ${nivel}.` : eu.verba < custo ? 'A verba ainda não cobre esta mesa.' : '';
      return `${cab}<p class="fala">${balao('cadeado')}<span>Mais uma pessoa na equipe, mais um job ao mesmo tempo. Custa ${custo} de verba.</span></p><div class="botoes"><button class="botao chama" data-jogo="mesa" ${falta ? 'disabled' : ''}>abrir mesa</button></div>${falta ? `<p class="suave peq">${falta}</p>` : ''}`;
    }
    if (s.fase === 'livre') {
      if (!meu) return `${cab}<p>Nenhum job nesta mesa agora.</p>`;
      const n = G.nivelDe(eu.xp);
      return `${cab}<p class="suave">Escolha o próximo job.</p><div class="jobs">${G.JOBS.map(j => `<button data-aceitar="${j.id}" ${n < j.nivel || eu.verba < j.custo ? 'disabled' : ''}>${capa(j.id)}<strong>${j.nome}</strong><span class="peq">custa ${num(j.custo)}</span><span class="suave peq">${n < j.nivel ? `abre no nível ${j.nivel}` : `${j.horas} h${j.entregas > 1 ? `, ${j.entregas} entregas` : ''}, ${j.xp} XP`}</span><span class="peq">rende ${num(j.pecas * j.valor * j.entregas)}</span></button>`).join('')}</div>`;
    }
    const j = G.job(mesa.job), r = G.rende(mesa, agora());
    if (s.fase === 'pronto') {
      if (meu) return `${cab}<p class="fala">${balao('pronto')}<span><strong>${j.nome}</strong> pronto. Você entrega ${r.pecas} de ${j.pecas} peças e recebe ${num(r.pecas * j.valor)} de verba.</span></p><div class="botoes"><button class="botao chama" data-jogo="entregar">entregar job</button></div><p class="suave peq nota">Quem demora a entregar pode perder peças para os amigos. Pelo menos ${r.piso} são sempre suas.</p>`;
      const ja = mesa.levadas.eu;
      if (!acesso(E.visita).pegar) return `${cab}<p><strong>${j.nome}</strong> pronto, esperando a entrega.</p><p class="suave peq nota">Aqui você pode visitar${acesso(E.visita).ajudar ? ' e ajudar' : ''}, mas não pegar peças.</p>`;
      return `${cab}<p><strong>${j.nome}</strong> pronto, esperando a entrega.</p><div class="botoes"><button class="botao chama" data-jogo="pegar" ${ja || !r.livres ? 'disabled' : ''}>pegar uma peça</button></div><p class="suave peq nota">${ja ? 'Você já pegou a sua.' : r.livres ? `Vale ${j.valor} de verba.${dono.cao ? ' Cuidado com o cachorro.' : ''}` : 'O que sobrou é do dono.'}</p>`;
    }
    const prob = s.problema && G.PROBLEMAS[s.problema.tipo], custo = Math.max(10, Math.round(j.custo * 0.15));
    return `${cab}<p><strong>${j.nome}</strong>${j.entregas > 1 ? `, entrega ${mesa.entrega} de ${j.entregas}` : ''}</p><p class="suave">${s.etapa}. Faltam ${tempo(s.falta)}.</p><div class="barra nota"><i style="width:${s.andou * 100}%"></i></div>${prob ? `<p class="cita fala">${balao(s.problema.tipo)}<span><strong>${prob.nome}.</strong> ${meu ? `Se ninguém resolver, o job perde ${Math.round(prob.perda * 100)}% das peças.` : 'Sua ajuda rende 2 XP e 5 de verba.'}</span></p>` : ''}<div class="botoes">${prob && (meu || acesso(E.visita).ajudar) ? `<button class="botao chama" data-jogo="resolver">${prob.acao.toLowerCase()}</button>` : ''}${meu ? `<button class="botao" data-jogo="adiantar" ${mesa.adiantou[s.etapa] || eu.verba < custo ? 'disabled' : ''}>${mesa.adiantou[s.etapa] ? 'etapa já adiantada' : `adiantar (${custo} de verba)`}</button>` : ''}</div>`;
  }
  function telaAgencia() {
    const dono = E.visita ? VIZ[E.visita] : eu, n = G.nivelDe(dono.xp), de = G.xpDoNivel(n), ate = G.xpDoNivel(n + 1), total = E.visita ? dono.mesas.length : MESAS;
    if (E.mesa >= total) E.mesa = 0;
    const lado = E.visita ? '<button class="botao" data-visitar="">voltar para a minha</button>' : eu.cao ? `<span class="conta peq">${icone('cao')}Pastel está de guarda</span>` : `<button class="botao" data-jogo="cao" ${eu.verba < 250 ? 'disabled' : ''}>adotar cachorro (250)</button>`;
    return `<section class="caixa hud"><div class="placar"><div class="conta">${E.visita ? rosto(E.visita) : icone('casa')}<div><h1>${E.visita ? `Agência de ${esc(primeiro(E.visita))}` : 'A agência'}</h1><span class="peq">${fase(n)}</span></div></div><div class="conta">${icone('verba')}<div><b>${num(dono.verba)}</b><span class="peq">de verba</span></div></div><div class="conta xp">${icone('nivel')}<div><b>Nível ${n}</b> <span class="peq">${dono.xp - de} de ${ate - de} XP</span><div class="barra"><i style="width:${(dono.xp - de) / (ate - de) * 100}%"></i></div></div></div>${lado}</div></section>
    <div class="jogo"><section class="caixa cena"><div class="sala">${sala(dono, total, E.mesa, agora())}</div></section>
    <section class="caixa" data-painel>${painel(dono, E.mesa)}</section>
    <section class="caixa"><header><h2>Agências dos amigos</h2></header><div class="vizinhos">${Object.entries(VIZ).sort((a, b) => b[1].xp - a[1].xp).map(([id, v]) => `<button data-visitar="${id}" aria-pressed="${E.visita === id}">${rosto(id)}${esc(primeiro(id))}<br><span class="suave">nível ${G.nivelDe(v.xp)}</span></button>`).join('')}</div></section>
    <section class="caixa"><header><h2>O que aconteceu</h2></header><ul class="diario">${diario.map(t => `<li>${esc(t)}</li>`).join('')}</ul><div class="botoes"><button class="botao" data-jogo="tempo">avançar 1 hora</button></div><p class="suave peq nota">O botão de avançar o tempo só existe nesta prévia.</p></section></div>`;
  }

  /* ---------- jogadas ---------- */
  const jogadas = {
    entregar() {
      const j = G.job(eu.mesas[E.mesa].job), r = G.entregar(eu, E.mesa, agora(), acaso); if (r.erro) return r;
      anotar(`Você entregou ${j.nome} e recebeu ${num(r.ganho)} de verba.`);
      return { diz: r.subiu ? `Você chegou ao nível ${G.nivelDe(eu.xp)}.` : `Entregue: ${num(r.ganho)} de verba e ${j.xp} XP.` };
    },
    resolver() {
      const r = E.visita ? G.ajudar(VIZ[E.visita], E.mesa, { id: 'eu', agencia: eu }, agora()) : G.resolver(eu, E.mesa, agora());
      return r.erro ? r : { diz: E.visita ? `${primeiro(E.visita)} agradece. Mais 2 XP e 5 de verba.` : 'Resolvido. O job segue inteiro.' };
    },
    adiantar() { const r = G.adiantar(eu, E.mesa, agora()); return r.erro ? r : { diz: 'Etapa adiantada.' }; },
    pegar() {
      const r = G.pegar(VIZ[E.visita], E.mesa, { id: 'eu', agencia: eu }, agora(), acaso); if (r.erro) return r;
      const diz = r.flagrado ? `O cachorro viu. Você deixou ${r.multa} de verba para ${primeiro(E.visita)}.` : `Você pegou uma peça de ${primeiro(E.visita)}: ${r.ganho} de verba.`;
      anotar(diz); return { diz };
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
      return { diz: 'Passou uma hora.' };
    }
  };

  /* ---------- pintura ---------- */
  // O retrato muda quando algo visível muda sozinho com o tempo.
  const retrato = () => (E.visita ? VIZ[E.visita] : eu).mesas.map(m => { const s = G.situacao(m, agora()); return s.fase + (s.etapa || '') + (s.problema?.tipo || '') + Math.ceil((s.falta || 0) / 60000); }).join('|');
  let ultimo = '';
  function pintar() {
    const [chave, valor] = Object.entries(document.activeElement?.dataset ?? {})[0] ?? [], fila = $('.vizinhos')?.scrollLeft ?? 0;
    $('#jogo').innerHTML = telaAgencia(); ultimo = retrato();
    const dono = E.visita ? VIZ[E.visita] : eu; ligar($('.sala'), dono, E.visita ? dono.mesas.length : MESAS, E.mesa, agora); $('.vizinhos').scrollLeft = fila;
    if (chave) $(`#jogo [data-${chave}="${valor}"]`)?.focus({ preventScroll: true });
  }
  setInterval(() => { if (!document.hidden && retrato() !== ultimo) pintar(); }, 1000);

  /* ---------- toques ---------- */
  const toques = {
    mesa(v) { E.mesa = +v; pintar(); mostrar($('[data-painel]')); },
    visitar(v) { E.visita = v || null; E.mesa = 0; pintar(); mostrar($('.placar')); },
    aceitar(v) { const r = G.aceitar(eu, E.mesa, v, agora(), acaso); pintar(); avisar(r.erro || 'Job aceito. A equipe já começou.'); },
    jogo(v) { const r = jogadas[v](); pintar(); avisar(r.erro || r.diz); }
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('button,g[data-mesa]'); if (!b || b.disabled) return;
    toque = e.clientY || b.getBoundingClientRect().bottom;
    for (const [chave, valor] of Object.entries(b.dataset)) if (Object.hasOwn(toques, chave)) return toques[chave](valor);
  });
  document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('g[data-mesa]')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });

  /* ---------- começo ---------- */
  usarTema(new URLSearchParams(location.search).get('tema'));
  pintar();
  if (dentro) new ResizeObserver(contarAltura).observe(document.documentElement);
})(globalThis);
