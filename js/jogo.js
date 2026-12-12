// A partida no navegador: conversa com a API do servidor, mantém o HUD e controla o iframe.
(function (root) {
  const G = root.Agencia;
  const { rosto, icone, balao, capa, seta, palco, mostra, ondeFica, telaParaGrade, pinta: pintaCena, tempo } = root.Desenho;
  const $ = sel => document.querySelector(sel);
  const num = n => Number(n || 0).toLocaleString('pt-BR');
  const esc = texto => String(texto ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const novaChave = () => (root.crypto?.randomUUID ? root.crypto.randomUUID() : Math.random().toString(36).slice(2) + '-' + Date.now());
  const horaFmt = ms => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  const S = { carregando: true, erro: null, semSessao: false, local: true, cfg: null, estado: null, delta: 0, ranking: null, talentos: null };
  const E = {
    mesa: 0,
    visita: null,
    uso: 'ver',
    tarefa: null,
    abordagem: 'equilibrada',
    janela: null,
    abaLoja: 'loja',
    abaDiario: 'diario',
    amigos: false,
    perto: null,
    telaFora: false,
    colocar: null,
    enviando: false,
    nomeLocal: 'Você',
    textoRecado: '',
    recadosVisita: [],
    abaRanking: 'reputacao',
    denuncia: null,
    ag: { aba: null }
  };

  const agora = () => Date.now() + S.delta;
  const cfg = () => S.cfg;
  const eu = () => S.estado?.jogador;
  const casa = () => (E.visita ? S.estado?.vizinhos?.find(v => v.id === E.visita) : { ...S.estado.jogador, mesas: S.estado.mesas, itens: S.estado.itens });
  const quantas = () => (E.visita ? casa()?.mesas.length || 0 : S.estado?.mesas.length || 0);
  const energiaAtual = () => (eu() && cfg() ? G.energia(cfg(), eu().energia, agora()) : { valor: 0, em: 0 });
  const visitado = () => (E.visita ? casa() : null);

  /* ---------- visual e provador ---------- */
  // Quem ainda não montou o visual aparece com um sorteado a partir do identificador: o mesmo para todo mundo.
  const visualDe = p => p?.visual ?? root.Visual.sorteado(cfg().visual, p?.id ?? 'eu');
  const retratoDe = (p, tam = 54) => `<span class="rosto"><img src="${root.Provador.imagem(root.Visual.retrato(visualDe(p), cfg().visual))}" width="${tam}" height="${tam}" alt=""></span>`;
  function abrirProvador(boasVindas = false) {
    root.Provador.abrir({
      cfg: cfg().visual, visual: visualDe(eu()), boasVindas, jaSalvo: !!eu()?.visual,
      aoSalvar: async v => !!(await enviar('/api/v1/game/profile/look', { visual: v }, { manterJanela: true, aoSucesso: 'Visual salvo!' }))
    });
  }
  const estagioAtual = () => (eu() && cfg() ? G.estagio(cfg(), eu().estagio) : null);

  /* ---------- iframe e postMessage ---------- */
  const dentro = root.parent !== root;
  const TEMAS = ['classico', 'noite', 'rosa', 'verde', 'laranja'];
  const origemPai = (() => { try { return document.referrer ? new URL(document.referrer).origin : ''; } catch { return ''; } })();
  const nonceAuth = novaChave();

  const contar = (tipo, dados = {}) => {
    if (!dentro) return;
    root.parent.postMessage({ de: 'a-agencia', version: 1, tipo, ...dados }, origemPai || '*');
  };
  const contarAltura = () => contar('altura', { altura: Math.round(Math.min(Math.max(outerHeight - 220, 480), 1000)) });
  function usarTema(tema) { if (TEMAS.includes(tema)) document.documentElement.dataset.tema = tema; }

  addEventListener('message', e => {
    if (!dentro || e.source !== root.parent) return;
    if (origemPai && e.origin !== origemPai) return;
    const d = e.data;
    if (!d || typeof d !== 'object') return;
    if (d.para === 'a-agencia') {
      if (d.tipo === 'altura') contarAltura();
      if (d.tipo === 'tema' || d.tipo === 'HOST_THEME_CHANGED') usarTema(d.tema);
      if (d.tela) E.telaFora = true;
      pintar();
      return;
    }
    if (d.tipo === 'HOST_THEME_CHANGED') { usarTema(d.tema); pintar(); }
    if (d.tipo === 'HOST_SESSION_EXPIRED') { S.semSessao = true; S.estado = null; pintar(); }
    if (d.tipo === 'AUTH_RESULT' && d.token && (!d.nonce || d.nonce === nonceAuth)) {
      autenticarGraao(d.token);
    }
  });

  /* ---------- comunicação com a API ---------- */
  async function chamarApi(metodo, caminho, body = null, chave = null) {
    const headers = {};
    if (body !== null) headers['Content-Type'] = 'application/json';
    if (chave) headers['Idempotency-Key'] = chave;
    let res;
    try {
      res = await fetch(caminho, {
        method: metodo,
        credentials: 'same-origin',
        headers,
        body: body !== null ? JSON.stringify(body) : undefined
      });
    } catch {
      throw { codigo: 'SEM_CONEXAO', mensagem: 'Sem conexão com o servidor. Verifique e tente de novo.' };
    }
    let data = {};
    try { data = await res.json(); } catch {}
    if (!res.ok) {
      if (res.status === 401) {
        S.semSessao = true;
        S.estado = null;
      }
      throw {
        status: res.status,
        codigo: data?.error?.code || 'ERRO',
        mensagem: data?.error?.message || 'Não foi possível completar a ação.'
      };
    }
    return data;
  }

  function aplicarEstado(data) {
    if (data.cfg) S.cfg = data.cfg;
    if (typeof data.local === 'boolean') S.local = data.local;
    if (data.estado) {
      S.estado = data.estado;
      S.delta = data.estado.agora - Date.now();
      S.semSessao = false;
    }
    S.carregando = false;
    S.erro = null;
    // Na primeira vez com profissão escolhida, o provador abre sozinho (uma vez por visita à página).
    if (eu()?.profissao && !eu().visual && !E.provadorVisto && S.cfg?.visual) { E.provadorVisto = true; setTimeout(() => abrirProvador(true), 400); }
  }

  async function carregar() {
    S.carregando = true; S.erro = null; pintar();
    try {
      const data = await chamarApi('GET', '/api/v1/game/bootstrap');
      aplicarEstado(data);
      if (!eu().profissao) E.janela = 'carreira';
      pintar();
    } catch (err) {
      S.carregando = false;
      if (err.codigo === 'NAO_AUTENTICADO') {
        S.semSessao = true;
        if (dentro) contar('REQUEST_AUTH', { nonce: nonceAuth });
        else carregarVitrine();
      } else {
        S.erro = err.mensagem || 'Erro ao carregar o jogo.';
      }
      pintar();
    }
  }

  // Fora do graao, a tela de entrada mostra um escritório do bairro funcionando, com o visual de quem joga.
  async function carregarVitrine() {
    try {
      const d = await chamarApi('GET', '/api/v1/game/showcase');
      Object.assign(S, { cfg: d.cfg, local: d.local, vitrine: d, delta: d.agora - Date.now() });
      pintar();
    } catch {}
  }
  function donoVitrine() {
    const v = S.vitrine, V = root.Visual, gente = [...v.visuais];
    for (let i = 0; gente.length < 6; i++) gente.push(V.sorteado(cfg().visual, 'vitrine-sorteado-' + i));
    return { ...v.escritorio, id: 'vitrine-0', visual: gente[0], visitantes: gente.slice(1).map((visual, i) => ({ id: 'vitrine-' + (i + 1), visual })) };
  }

  async function autenticarLocal(nome) {
    if (E.enviando) return;
    E.enviando = true;
    try {
      const data = await chamarApi('POST', '/api/v1/game/auth/local', { nome: nome || 'Você' });
      aplicarEstado(data);
      E.janela = eu().profissao ? null : 'carreira';
      pintar();
      avisar(`Bem-vindo ao escritório, ${eu().nome}!`);
    } catch (err) {
      avisar(err.mensagem);
    } finally {
      E.enviando = false;
    }
  }

  async function autenticarGraao(token) {
    if (E.enviando) return;
    E.enviando = true;
    try {
      const data = await chamarApi('POST', '/api/v1/game/auth/graao', { token });
      aplicarEstado(data);
      E.janela = eu().profissao ? null : 'carreira';
      pintar();
    } catch (err) {
      S.erro = err.mensagem;
      pintar();
    } finally {
      E.enviando = false;
    }
  }

  async function enviar(caminho, body = {}, opcoes = {}) {
    if (E.enviando) return;
    E.enviando = true;
    const chave = novaChave();
    try {
      const data = await chamarApi('POST', caminho, body, chave);
      aplicarEstado(data);
      if (!opcoes.manterJanela && E.janela && !opcoes.irPara) E.janela = null;
      if (opcoes.irPara) E.janela = opcoes.irPara;
      pintar();
      const msg = typeof opcoes.aoSucesso === 'function' ? opcoes.aoSucesso(data.resultado || {}) : opcoes.aoSucesso;
      const novas = data.resultado?.conquistas?.length ? `Conquista: ${data.resultado.conquistas.join(', ')}!` : '';
      if (msg || novas) avisar([msg, novas].filter(Boolean).join(' '));
      return data.resultado;
    } catch (err) {
      pintar();
      avisar(err.mensagem || 'Jogada recusada.');
      return null;
    } finally {
      E.enviando = false;
    }
  }

  /* ---------- avisos, recados e rankings ---------- */
  // Marca os avisos como lidos depois de mostrá-los.
  function lerAvisos() {
    if (S.estado?.avisos?.naoLidos) enviar('/api/v1/game/notifications/read', {}, { manterJanela: true });
  }
  async function carregarRanking() {
    const tipo = E.abaRanking === 'profissao' && !eu()?.profissao ? 'reputacao' : E.abaRanking;
    const q = new URLSearchParams({ tipo, ...(tipo === 'profissao' ? { profissao: eu().profissao } : {}) });
    try { S.ranking = await chamarApi('GET', '/api/v1/game/leaderboards?' + q); }
    catch (err) { S.ranking = { tipo, erro: err.mensagem || 'Não foi possível carregar o ranking.' }; }
    if (E.janela === 'ranking') pintar();
  }

  /* ---------- avisos ---------- */
  let relogioAviso;
  function avisar(texto) {
    const el = $('.aviso');
    el.textContent = texto;
    el.classList.add('vai');
    clearTimeout(relogioAviso);
    relogioAviso = setTimeout(() => el.classList.remove('vai'), 3500);
  }
  function sobe(i, texto) {
    const el = document.createElement('span'), [x, y] = ondeFica(i);
    el.className = 'sobe'; el.ariaHidden = 'true';
    el.innerHTML = icone('verba') + esc(texto);
    el.style.left = x + 'px'; el.style.top = y + 'px';
    $('.cena').append(el);
    setTimeout(() => el.remove(), 1600);
  }

  /* ---------- ferramentas ---------- */
  const FERRAMENTAS = {
    ver: { nome: 'Ver', icone: 'cursor', dica: 'Clique numa mesa para abrir.' },
    aceitar: { nome: 'Tarefas', icone: 'pasta', dica: 'Escolha uma tarefa e clique numa mesa livre.' },
    resolver: { nome: 'Resolver', icone: 'cafe', dica: 'Clique numa mesa com problema.' },
    adiantar: { nome: 'Adiantar', icone: 'raio', dica: 'Clique numa tarefa em andamento.' },
    entregar: { nome: 'Entregar', icone: 'aviao', dica: 'Clique numa tarefa pronta.' }
  };
  const naBarra = () => (E.visita ? ['ver', 'resolver'] : ['ver', 'aceitar', 'resolver', 'adiantar', 'entregar']);

  function serve(uso, mesa) {
    if (mesa === undefined || uso === 'ver') return false;
    const s = G.situacao(mesa, agora());
    if (uso === 'aceitar') return !E.visita && s.fase === 'livre';
    if (uso === 'resolver') return !!s.problema;
    if (uso === 'adiantar') {
      if (E.visita || s.fase !== 'fazendo' || mesa.adiantou?.[s.etapa]) return false;
      const t = G.tarefa(cfg(), mesa.tarefa);
      return t && eu().creditos >= G.precoDeAdiantar(cfg(), t);
    }
    if (uso === 'entregar') return !E.visita && s.fase === 'pronto';
    return false;
  }
  const emQuais = uso => (casa()?.mesas || []).flatMap((m, i) => (serve(uso, m) ? [i] : []));

  /* ---------- HUD ---------- */
  function perfil() {
    if (!eu() || !cfg()) return '<div class="conta"><b>A agência</b></div>';
    const p = eu(), n = G.nivelDe(cfg(), p.xp), de = G.xpDoNivel(cfg(), n), ate = G.xpDoNivel(cfg(), n + 1);
    const en = energiaAtual(), prof = cfg().profissoes.find(x => x.id === p.profissao);
    return `
      <div class="conta xp">${icone('nivel')}<div><b>Nível ${n}</b> <span class="peq">${p.xp - de} de ${ate - de} XP</span><div class="barra"><i style="width:${((p.xp - de) / Math.max(1, ate - de)) * 100}%"></i></div></div></div>
      <div class="conta">${icone('verba')}<div><b>${num(p.creditos)}</b><span class="peq">créditos</span></div></div>
      <div class="conta">${icone('raio')}<div><b>${en.valor}/${cfg().energia.maxima}</b><span class="peq">energia</span></div></div>
      <button class="btn-prof" data-abrir="carreira" title="Profissão e habilidades">${prof ? esc(prof.nome) : 'Escolher profissão'}</button>
    `;
  }

  function placa() {
    if (S.carregando) return '<h1>A agência</h1><p class="peq">Carregando escritório...</p>';
    if (S.semSessao) return '<h1>A agência</h1><p class="peq">Entre para começar a trabalhar.</p>';
    if (S.erro) return '<h1>A agência</h1><p class="peq">Não foi possível conectar.</p>';
    if (E.colocar) {
      const def = G.item(cfg(), E.colocar.item);
      return `<h1>Posicionar</h1><p class="peq">${esc(def?.nome || '')}: clique no piso verde.</p>`;
    }
    const alvo = E.perto !== null && $(`[data-mesa="${E.perto}"]`)?.getAttribute('aria-label')?.split(': ');
    if (alvo) return `<h1>${esc(alvo[0])}</h1><p class="peq">${esc(alvo.slice(1).join(': '))}</p>`;
    const f = FERRAMENTAS[E.uso];
    if (E.uso !== 'ver') {
      const sel = E.uso === 'aceitar' && E.tarefa ? `${G.tarefa(cfg(), E.tarefa)?.nome}: clique numa mesa livre.` : f.dica;
      return `<h1>${icone(f.icone)}${f.nome}</h1><p class="peq">${esc(sel)}</p>`;
    }
    if (E.visita) {
      const v = casa();
      return `<h1>Escritório de ${esc(v.nome)}</h1><p class="peq">Nível ${G.nivelDe(cfg(), v.xp)} · ${esc(G.estagio(cfg(), v.estagio)?.nome || '')}</p>`;
    }
    return `<h1>A agência</h1><p class="peq">${esc(estagioAtual()?.nome || '')}</p>`;
  }

  const atalho = (nome, dados, rotulo) => `<button class="atalho" ${dados} aria-label="${rotulo}" title="${rotulo}">${icone(nome)}</button>`;
  function atalhoAvisos() {
    const n = S.estado.avisos?.naoLidos || 0;
    return `<button class="atalho" data-abrir-diario="${n ? 'avisos' : 'diario'}" aria-label="Diário, avisos e recados${n ? `: ${n} ${n > 1 ? 'avisos novos' : 'aviso novo'}` : ''}" title="Diário, avisos e recados">${icone('jornal')}${n ? `<b class="selo" aria-hidden="true">${n > 9 ? '9+' : n}</b>` : ''}</button>`;
  }
  function atalhos() {
    if (!eu()) return '';
    const cafeteira = S.estado.itens.find(i => i.item === 'cafeteira' && i.x !== null);
    return (
      atalho('casa', 'data-abrir="loja"', 'Loja, estoque e ampliação') +
      atalho('nivel', 'data-abrir="carreira"', 'Profissão e habilidades') +
      `<button class="atalho atalho-eu" data-provador aria-label="Provador: seu visual" title="Provador: seu visual"><img src="${root.Provador.imagem(root.Visual.retrato(visualDe(eu()), cfg().visual))}" width="36" height="36" alt=""></button>` +
      atalhoAvisos() +
      atalho('trofeu', 'data-abrir-ranking', 'Rankings') +
      (eu().profissao ? atalhoAgencia() : '') +
      (cafeteira ? atalho('cafe', `data-jogar-cafe="${cafeteira.id}"`, 'Passar café (+15 energia)') : '') +
      (S.local ? atalho('relogio', 'data-jogar="avancar"', 'Avançar 1 hora (modo local)') : '') +
      (document.fullscreenEnabled || E.telaFora ? atalho('tela', 'data-tela', 'Tela cheia') : '')
    );
  }

  function ferramentas() {
    if (!eu()) return '';
    if (E.colocar) {
      const def = G.item(cfg(), E.colocar.item);
      return `<div class="colocar-barra">${def?.gira ? `<button class="botao" data-girar>Girar (R)</button>` : ''}<button class="botao chama" data-cancelar-colocar>Cancelar (Esc)</button></div>`;
    }
    return naBarra().map(id => {
      const f = FERRAMENTAS[id], n = id === 'adiantar' || id === 'ver' ? 0 : emQuais(id).length;
      return `<button class="ferramenta" data-usar="${id}" aria-pressed="${E.uso === id}">${icone(f.icone)}<span>${f.nome}</span>${n ? `<b class="selo">${n}<span class="oculto"> ${n > 1 ? 'mesas' : 'mesa'}</span></b>` : ''}</button>`;
    }).join('');
  }

  const volta = () => {
    if (!E.visita) return '';
    const v = visitado();
    return `<button class="tabuleta" data-visitar="">${icone('volta')}<span>Meu escritório</span></button>${v?.real ? `<button class="tabuleta" data-abrir="recados">${icone('carta')}<span>Recados${E.recadosVisita.length ? ` (${E.recadosVisita.length})` : ''}</span></button>` : ''}`;
  };

  function amigos() {
    if (!S.estado) return '';
    const todos = S.estado.vizinhos || [], reais = todos.filter(v => v.real), bairro = todos.filter(v => !v.real).sort((a, b) => b.xp - a.xp);
    const botao = v => {
      const precisa = v.mesas.some(m => G.situacao(m, agora()).problema);
      const prof = cfg().profissoes.find(x => x.id === v.profissao)?.nome || '';
      return `<button data-visitar="${esc(v.id)}" aria-pressed="${E.visita === v.id}">${v.real ? retratoDe(v) : rosto(v.id)}<span>${esc(v.nome)}<br><span class="suave peq">nível ${G.nivelDe(cfg(), v.xp)} · ${esc(prof)}</span></span><span class="tem">${precisa ? `${icone('cafe')}<span class="oculto">precisa de ajuda</span>` : ''}</span></button>`;
    };
    return `<button class="aba" data-amigos aria-expanded="${E.amigos}" aria-controls="amigos">${icone('amigos')}<span>Amigos</span></button><div class="caixa gaveta" id="amigos" ${E.amigos ? '' : 'inert'}><header><h2>Amigos</h2><button class="fechar" data-amigos aria-label="Fechar">×</button></header><div class="vizinhos">
      <h3 class="grupo">Jogadores</h3>${reais.length ? reais.map(botao).join('') : '<p class="peq suave">Quando outros jogadores abrirem o escritório, eles aparecem aqui.</p>'}
      <h3 class="grupo">Do bairro</h3>${bairro.map(botao).join('')}
    </div></div>`;
  }

  /* ---------- janelas ---------- */
  function seletorAbordagem() {
    return `<div class="abordagens" role="group" aria-label="Abordagem da tarefa">${cfg().abordagens.map(a => {
      const dt = a.tempo === 1 ? 'normal' : a.tempo < 1 ? `${Math.round((a.tempo - 1) * 100)}% tempo` : `+${Math.round((a.tempo - 1) * 100)}% tempo`;
      const dq = a.qualidade === 0 ? 'padrão' : a.qualidade > 0 ? `+${a.qualidade} qual.` : `${a.qualidade} qual.`;
      return `<button type="button" data-abordagem="${a.id}" aria-pressed="${E.abordagem === a.id}"><strong>${esc(a.nome)}</strong><br><span class="peq suave">${dt} · ${dq}</span></button>`;
    }).join('')}</div>`;
  }

  function listaTarefas(acaoAttr) {
    const p = eu();
    if (!p.profissao) {
      return `<p class="suave">Você ainda não escolheu uma profissão.</p><div class="botoes"><button class="botao chama" data-abrir="carreira">Escolher profissão</button></div>`;
    }
    const prof = cfg().profissoes.find(x => x.id === p.profissao);
    const nivel = G.nivelDe(cfg(), p.xp);
    const en = energiaAtual().valor;
    const itensSala = S.estado.itens.filter(i => i.x !== null || !G.item(cfg(), i.item)?.tamanho).map(i => i.item);
    const bonus = G.bonus(cfg(), itensSala);

    return `
      <p class="peq suave"><strong>${esc(prof.nome)}:</strong> escolha a abordagem e a tarefa.</p>
      ${seletorAbordagem()}
      <div class="jobs">${prof.tarefas.map(t => {
        const imp = G.impede(cfg(), t, { profissao: p.profissao, nivel, creditos: p.creditos, energia: en, itens: itensSala });
        const dura = G.duracao(cfg(), t, E.abordagem, bonus);
        const gastoEn = G.gastoDeEnergia(cfg(), t);
        const minC = G.recompensa(cfg(), t, 40, bonus).creditos;
        const maxC = G.recompensa(cfg(), t, 100, bonus).creditos;
        return `<button ${acaoAttr}="${t.id}" ${imp ? 'disabled' : ''}>
          ${capa(cfg(), t.id)}
          <span><strong>${esc(t.nome)}</strong><br><span class="peq suave">${imp ? esc(imp.mensagem) : `${tempo(dura)} · ${t.custo} créd. · ${gastoEn} ⚡`}</span></span>
          <span class="peq" style="text-align:right">+${minC}–${maxC}<br><span class="suave">${t.xp} XP</span></span>
        </button>`;
      }).join('')}</div>
    `;
  }

  function conteudoMesa(dono, i) {
    const mesa = dono.mesas[i], meu = !E.visita;
    if (mesa === undefined) {
      const prox = cfg().estagios[eu().estagio];
      return `<p class="fala">${balao('cadeado')}<span>Estação bloqueada. Amplie o escritório para abrir mais mesas.${prox ? ` Próximo estágio: <b>${esc(prox.nome)}</b> (nível ${prox.nivel}, ${num(prox.custo)} créditos).` : ''}</span></p>${meu ? `<div class="botoes"><button class="botao chama" data-abrir-loja="ampliar">Ver ampliação</button></div>` : ''}`;
    }
    if (!mesa) {
      return meu ? listaTarefas('data-aceitar') : '<p class="suave">Nenhuma tarefa nesta mesa agora.</p>';
    }
    const s = G.situacao(mesa, agora()), t = G.tarefa(cfg(), mesa.tarefa);
    if (s.fase === 'pronto') {
      if (meu) {
        return `<p class="fala">${balao('pronto')}<span><strong>${esc(t.nome)}</strong> pronta! Clique para entregar e receber créditos, XP e reputação.</span></p><div class="botoes"><button class="botao chama" data-jogar="entregar">Entregar tarefa</button></div>`;
      }
      return `<p><strong>${esc(t.nome)}</strong> pronta, aguardando entrega de ${esc(dono.nome)}.</p>`;
    }
    const prob = s.problema && cfg().problemas.tipos[s.problema.tipo];
    const custoAd = G.precoDeAdiantar(cfg(), t);
    const jaAdiantou = !!mesa.adiantou?.[s.etapa];
    return `
      <p><strong>${esc(t.nome)}</strong> <span class="tag">${esc(G.abordagem(cfg(), mesa.abordagem)?.nome || '')}</span></p>
      <p class="suave peq">${esc(s.etapa)} · Faltam ${tempo(s.falta)}.</p>
      <div class="barra nota"><i style="width:${s.andou * 100}%"></i></div>
      ${prob ? `<p class="cita fala">${balao(s.problema.tipo)}<span><strong>${esc(prob.nome)}.</strong> ${meu ? `Sem solução, tira ${prob.perda} de qualidade.` : `Ajudar rende +${cfg().ajuda.xp} XP e +${cfg().ajuda.creditos} créditos.`}</span></p>` : ''}
      <div class="botoes">
        ${prob ? `<button class="botao chama" data-jogar="resolver">${esc(prob.acao)}</button>` : ''}
        ${meu ? `<button class="botao" data-jogar="adiantar" ${jaAdiantou || eu().creditos < custoAd ? 'disabled' : ''}>${jaAdiantou ? 'Etapa já adiantada' : `Adiantar (${custoAd} créd.)`}</button>` : ''}
      </div>
    `;
  }

  function conteudoCarreira() {
    const p = eu(), nivel = G.nivelDe(cfg(), p.xp), itensSala = S.estado.itens.filter(i => i.x !== null || !G.item(cfg(), i.item)?.tamanho).map(i => i.item);
    const bonus = G.bonus(cfg(), itensSala);
    const trocando = !!p.profissao;
    return `
      <p class="peq suave">${trocando ? `Trocar de profissão custa ${cfg().troca.custo} créditos e preserva seu XP e trilhas.` : 'Escolha sua profissão inicial para liberar suas tarefas:'}</p>
      <div class="card">
        <div class="card-topo"><strong>Seu progresso</strong><span class="tag">Reputação ${p.reputacao}</span></div>
        <p class="peq">Nível geral <b>${nivel}</b> · Rapidez <b>+${Math.round(bonus.rapidez * 100)}%</b> · Qualidade <b>+${bonus.qualidade}</b> · XP extra <b>+${Math.round(bonus.xp * 100)}%</b></p>
      </div>
      ${p.profissao ? social() : ''}
      <div class="lista-cards">${cfg().profissoes.map(pr => {
        const atual = p.profissao === pr.id, xpTrilha = p.trilhas?.[pr.id] || 0, nvTrilha = G.nivelDe(cfg(), xpTrilha);
        const podeTrocar = !atual && (!trocando || p.creditos >= cfg().troca.custo);
        return `<div class="card">
          <div class="card-topo"><strong>${esc(pr.nome)}</strong><span class="tag">${atual ? 'Atual' : `Nível ${nvTrilha} (${xpTrilha} XP)`}</span></div>
          <p class="peq suave">${esc(pr.resumo)}</p>
          ${atual ? '' : `<div><button class="botao ${trocando ? '' : 'chama'}" data-profissao="${pr.id}" ${podeTrocar ? '' : 'disabled'}>${trocando ? `Mudar (${cfg().troca.custo} créd.)` : 'Escolher profissão'}</button></div>`}
        </div>`;
      }).join('')}</div>
    `;
  }

  // Conquistas, privacidade e bloqueios, no fim da janela de carreira.
  function social() {
    const ja = new Map(S.estado.conquistas.map(q => [q.id, q.em])), todas = cfg().conquistas, p = eu();
    return `
      <div class="card">
        <div class="card-topo"><strong>Conquistas</strong><span class="tag">${ja.size} de ${todas.length}</span></div>
        <ul class="conquistas">${todas.map(q => `<li class="${ja.has(q.id) ? 'feita' : ''}">${ja.has(q.id) ? icone('trofeu') : '<span class="vaga" aria-hidden="true"></span>'}<span>${esc(q.nome)}<br><span class="peq suave">${ja.has(q.id) ? 'Conquistada' : `Vale ${q.creditos} créditos`}</span></span></li>`).join('')}</ul>
      </div>
      <div class="card">
        <div class="card-topo"><strong>Escritório aberto</strong><span class="tag">${p.visivel ? 'Sim' : 'Não'}</span></div>
        <p class="peq suave">${p.visivel ? 'Outros jogadores podem visitar, ajudar e deixar recados. Você aparece nos rankings.' : 'Ninguém visita nem deixa recado, e você não aparece nos rankings dos outros.'}</p>
        <div><button class="botao" data-privacidade="${p.visivel ? 'fechar' : 'abrir'}">${p.visivel ? 'Fechar o escritório' : 'Abrir o escritório'}</button></div>
      </div>
      ${S.estado.bloqueados.length ? `<div class="card"><strong>Bloqueados</strong><ul class="diario">${S.estado.bloqueados.map(b => `<li class="recado"><span>${esc(b.nome)}</span><span class="acoes"><button class="link" data-desbloquear="${esc(b.id)}">Desbloquear</button></span></li>`).join('')}</ul></div>` : ''}
    `;
  }

  function conteudoLoja() {
    const p = eu(), nivel = G.nivelDe(cfg(), p.xp), inv = S.estado.itens;
    const temItem = id => inv.some(i => i.item === id);
    const abas = `<div class="abas" role="tablist">
      <button class="aba-janela" role="tab" aria-selected="${E.abaLoja === 'loja'}" data-aba-loja="loja">Loja</button>
      <button class="aba-janela" role="tab" aria-selected="${E.abaLoja === 'estoque'}" data-aba-loja="estoque">Estoque (${inv.length})</button>
      <button class="aba-janela" role="tab" aria-selected="${E.abaLoja === 'ampliar'}" data-aba-loja="ampliar">Ampliação</button>
    </div>`;

    if (E.abaLoja === 'loja') {
      return abas + `<div class="lista-cards">${cfg().itens.map(it => {
        const jaUnico = it.unico && temItem(it.id);
        const faltaReq = it.pede && !temItem(it.pede);
        const faltaNv = nivel < it.nivel;
        const faltaGrana = p.creditos < it.preco;
        const motivo = jaUnico ? 'Já adquirido' : faltaNv ? `Nível ${it.nivel}` : faltaReq ? `Requer ${G.item(cfg(), it.pede)?.nome}` : faltaGrana ? 'Créditos insuficientes' : '';
        return `<div class="card">
          <div class="card-topo"><strong>${esc(it.nome)}</strong><span class="tag">${esc(it.raridade)}</span></div>
          <p class="peq suave">${esc(it.diz)}${it.tamanho ? ` · ${it.tamanho[0]}×${it.tamanho[1]} no piso` : ' · Equipamento de mesa'}</p>
          <div class="card-topo">
            <b>${num(it.preco)} créditos</b>
            <button class="botao ${motivo ? '' : 'chama'}" data-comprar="${it.id}" ${motivo ? 'disabled' : ''}>${motivo || 'Comprar'}</button>
          </div>
        </div>`;
      }).join('')}</div>`;
    }

    if (E.abaLoja === 'estoque') {
      if (!inv.length) {
        return abas + '<p class="suave">Seu estoque está vazio. Compre móveis ou equipamentos na aba Loja.</p>';
      }
      const agoraMs = agora();
      return abas + `<div class="lista-cards">${inv.map(it => {
        const def = G.item(cfg(), it.item);
        const naSala = it.x !== null && it.x !== undefined;
        const podeCafe = def?.acao === 'cafe' && naSala && agoraMs >= (p.cafe || 0);
        const faltaCafe = def?.acao === 'cafe' && naSala && agoraMs < (p.cafe || 0) ? tempo(p.cafe - agoraMs) : '';
        return `<div class="card">
          <div class="card-topo"><strong>${esc(def?.nome || it.item)}</strong><span class="tag">${!def?.tamanho ? 'Equipado' : naSala ? `Na sala (${it.x}, ${it.y})` : 'No estoque'}</span></div>
          <p class="peq suave">${esc(def?.diz || '')}</p>
          <div class="botoes">
            ${def?.tamanho ? `<button class="botao chama" data-posicionar="${it.id}">${naSala ? 'Mover' : 'Colocar na sala'}</button>` : ''}
            ${naSala && def?.gira ? `<button class="botao" data-girar-item="${it.id}">Girar</button>` : ''}
            ${naSala ? `<button class="botao" data-guardar="${it.id}">Guardar</button>` : ''}
            ${def?.acao === 'cafe' && naSala ? `<button class="botao" data-jogar-cafe="${it.id}" ${podeCafe ? '' : 'disabled'}>${faltaCafe ? `Café em ${faltaCafe}` : 'Passar café (+15⚡)'}</button>` : ''}
            ${def?.acao === 'extrato' && naSala ? `<button class="botao" data-abrir-extrato>Abrir extrato</button>` : ''}
          </div>
        </div>`;
      }).join('')}</div>`;
    }

    const atual = estagioAtual(), prox = cfg().estagios[p.estagio];
    if (!prox) {
      return abas + `<div class="card"><strong>${esc(atual.nome)}</strong><p class="peq suave">Você já atingiu o maior estágio de escritório desta fase (${atual.estacoes} estações).</p></div>`;
    }
    const podeAmpliar = nivel >= prox.nivel && p.creditos >= prox.custo;
    return abas + `
      <div class="card">
        <div class="card-topo"><strong>Estágio atual: ${esc(atual.nome)}</strong><span class="tag">${atual.estacoes} ${atual.estacoes > 1 ? 'estações' : 'estação'}</span></div>
      </div>
      <div class="card">
        <div class="card-topo"><strong>Próximo: ${esc(prox.nome)}</strong><span class="tag">${prox.estacoes} estações</span></div>
        <p class="peq suave">Requisitos: nível ${prox.nivel} e ${num(prox.custo)} créditos. Móveis no caminho das novas mesas voltam com segurança ao estoque.</p>
        <div class="botoes"><button class="botao chama" data-jogar="ampliar" ${podeAmpliar ? '' : 'disabled'}>${nivel < prox.nivel ? `Abre no nível ${prox.nivel}` : p.creditos < prox.custo ? `Precisa de ${num(prox.custo)} créditos` : `Ampliar (${num(prox.custo)} créd.)`}</button></div>
      </div>
    `;
  }

  // Um recado na lista. dono: o escritório onde está.
  function linhaRecado(r, dono) {
    const acoes = [
      r.apaga ? `<button class="link" data-apagar-recado="${esc(r.id)}">Apagar</button>` : '',
      !r.meu ? `<button class="link" data-denunciar="${esc(r.autor.id)}" data-recado="${esc(r.id)}" data-nome="${esc(r.autor.nome)}">Denunciar</button>` : '',
      !r.meu && dono === 'meu' ? `<button class="link" data-bloquear="${esc(r.autor.id)}">Bloquear</button>` : ''
    ].join('');
    return `<li class="recado"><span><b>${esc(r.autor.nome)}</b> ${esc(r.texto)} <span class="peq suave">· ${horaFmt(r.em)}</span></span>${acoes ? `<span class="acoes">${acoes}</span>` : ''}</li>`;
  }

  function conteudoDiario() {
    const av = S.estado.avisos, rec = S.estado.recados;
    const aba = (id, nome) => `<button class="aba-janela" role="tab" aria-selected="${E.abaDiario === id}" data-aba-diario="${id}">${nome}</button>`;
    const abas = `<div class="abas" role="tablist">${aba('diario', 'O que aconteceu')}${aba('avisos', `Avisos${av.naoLidos ? ` (${av.naoLidos})` : ''}`)}${aba('recados', `Recados (${rec.length})`)}${aba('extrato', 'Extrato')}</div>`;
    if (E.abaDiario === 'extrato') {
      if (!S.estado.extrato.length) return abas + '<p class="suave">Nenhuma movimentação registrada ainda.</p>';
      return abas + `<ul class="diario">${S.estado.extrato.map(l => `<li class="extrato-linha"><span>${esc(l.texto)} <span class="peq suave">· ${horaFmt(l.em)}</span></span><span class="${l.valor >= 0 ? 'val-pos' : 'val-neg'}">${l.valor >= 0 ? '+' : ''}${num(l.valor)}</span></li>`).join('')}</ul>`;
    }
    if (E.abaDiario === 'avisos') {
      if (!av.lista.length) return abas + '<p class="suave">Nenhum aviso. Quando alguém visitar, ajudar ou deixar recado, aparece aqui.</p>';
      return abas + `<ul class="diario">${av.lista.map(a => `<li class="${a.lido ? '' : 'novo'}">${a.lido ? '' : '<span class="oculto">Novo: </span>'}${esc(a.texto)} <span class="peq suave">· ${horaFmt(a.em)}</span></li>`).join('')}</ul>`;
    }
    if (E.abaDiario === 'recados') {
      if (!rec.length) return abas + '<p class="suave">Ninguém deixou recado no seu escritório ainda.</p>';
      return abas + `<ul class="diario">${rec.map(r => linhaRecado(r, 'meu')).join('')}</ul>`;
    }
    if (!S.estado.diario.length) return abas + '<p class="suave">Seu diário ainda está vazio.</p>';
    return abas + `<ul class="diario">${S.estado.diario.map(d => `<li>${esc(d.texto)} <span class="peq suave">· ${horaFmt(d.em)}</span></li>`).join('')}</ul>`;
  }

  // Os recados do escritório que está sendo visitado.
  function conteudoRecados() {
    const v = visitado(), max = cfg().recados.maxLetras;
    if (!v?.real) return '<p class="suave">Este escritório não recebe recados.</p>';
    return `
      ${E.recadosVisita.length ? `<ul class="diario">${E.recadosVisita.map(r => linhaRecado(r, 'outro')).join('')}</ul>` : `<p class="suave">Ninguém deixou recado para ${esc(v.nome)} ainda. Seja o primeiro.</p>`}
      <label class="peq" for="texto-recado">Seu recado para ${esc(v.nome)}</label>
      <textarea id="texto-recado" class="campo" data-campo="recado" rows="3" maxlength="${max}">${esc(E.textoRecado)}</textarea>
      <p class="peq suave" data-contador>${E.textoRecado.length}/${max}</p>
      <div class="botoes"><button class="botao chama" data-enviar-recado ${E.textoRecado.trim() ? '' : 'disabled'}>Deixar recado</button></div>
      <p class="peq suave nota"><button class="link" data-denunciar="${esc(v.id)}" data-nome="${esc(v.nome)}">Denunciar ${esc(v.nome)}</button> · <button class="link" data-bloquear="${esc(v.id)}">Bloquear</button></p>
    `;
  }

  function conteudoDenuncia() {
    const d = E.denuncia;
    return `
      <p>Por que você quer denunciar <b>${esc(d.nome)}</b>${d.recado ? ' por este recado' : ''}?</p>
      <p class="peq suave">A moderação do graao vai olhar. Quem foi denunciado não fica sabendo quem denunciou.</p>
      <div class="botoes">${Object.entries(cfg().denuncias.motivos).map(([id, nome]) => `<button class="botao" data-motivo="${id}">${esc(nome)}</button>`).join('')}</div>
      <div class="botoes"><button class="botao" data-bloquear="${esc(d.jogador)}">Só bloquear</button><button class="botao" data-fechar>Cancelar</button></div>
    `;
  }

  function conteudoRanking() {
    const p = eu(), prof = cfg().profissoes.find(x => x.id === p.profissao);
    const tipos = [['reputacao', 'Reputação'], ...(prof ? [['profissao', prof.nome]] : []), ['colaboracao', 'Colaboração']];
    const abas = `<div class="abas" role="tablist">${tipos.map(([id, nome]) => `<button class="aba-janela" role="tab" aria-selected="${E.abaRanking === id}" data-aba-ranking="${id}">${esc(nome)}</button>`).join('')}</div>`;
    const r = S.ranking;
    if (!r || r.tipo !== E.abaRanking) return abas + '<p class="suave">Carregando ranking...</p>';
    if (r.erro) return abas + `<p>${esc(r.erro)}</p><div class="botoes"><button class="botao" data-aba-ranking="${E.abaRanking}">Tentar de novo</button></div>`;
    const vizinho = id => S.estado.vizinhos.some(v => v.id === id);
    const linha = x => {
      const nome = `${esc(x.nome)}<br><span class="peq suave">nível ${x.nivel} · ${esc(cfg().profissoes.find(q => q.id === x.profissao)?.nome || '')}</span>`;
      return `<li class="${x.eu ? 'eu' : ''}"><b class="pos">${x.posicao}º</b>${!x.eu && vizinho(x.id) ? `<button class="link nome" data-visitar="${esc(x.id)}">${nome}</button>` : `<span class="nome">${nome}${x.eu ? ' <span class="tag">Você</span>' : ''}</span>`}<b>${num(x.valor)}</b></li>`;
    };
    const fora = r.minha && !r.lista.some(x => x.eu);
    return abas + `
      ${r.lista.length ? `<ol class="ranking">${r.lista.map(linha).join('')}</ol>` : '<p class="suave">Ainda não há ninguém neste ranking.</p>'}
      ${fora ? `<p class="nota">Sua posição: <b>${r.minha.posicao}º</b> (${num(r.minha.valor)})${p.visivel ? '' : ' · seu escritório está fechado e não aparece para os outros'}</p>` : ''}
      <p class="peq suave nota">Critério: ${esc(r.criterio)}, ${esc(r.periodo)}. Atualizado às ${horaFmt(r.atualizadoEm)}. Saldo não conta.</p>
    `;
  }

  /* ---------- agência ---------- */
  const AG = () => cfg().agencias;
  const cargoDe = id => AG().cargos.find(c => c.id === id);
  const tipoDe = id => AG().tipos.find(t => t.id === id);
  const profDe = id => cfg().profissoes.find(p => p.id === id);
  const diaFmt = ms => new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  const pode = p => !!S.estado.agencia?.permissoes.includes(p);
  // Só se dá cargo abaixo do próprio.
  const cargosAbaixo = () => { const g = cargoDe(S.estado.agencia.cargo).grau; return AG().cargos.filter(c => c.grau < g); };
  // O que a pessoa digitou nos formulários da agência fica em E.ag, para a tela poder se repintar sem perder nada.
  const campo = (chave, padrao = '') => E.ag[chave] ?? padrao;
  const limparAg = (...chaves) => chaves.forEach(k => delete E.ag[k]);
  const inteiro = v => (/^\d+$/.test(String(v).trim()) ? Number(v) : NaN);
  const opcoes = (lista, atual) => lista.map(([v, n]) => `<option value="${esc(v)}" ${String(v) === String(atual) ? 'selected' : ''}>${esc(n)}</option>`).join('');
  const rotulo = (para, texto) => `<label class="peq" for="${para}">${texto}</label>`;
  const STATUS_CANDIDATURA = { pending: 'Esperando resposta', offered: 'Virou proposta', rejected: 'Não seguiu', withdrawn: 'Retirada' };

  async function carregarTalentos() {
    if (!pode('ofertas.enviar')) return;
    const profissao = campo('filtroTalentos');
    try { S.talentos = { profissao, lista: (await chamarApi('GET', '/api/v1/game/agency/talents' + (profissao ? '?profissao=' + encodeURIComponent(profissao) : ''))).talentos }; }
    catch (err) { S.talentos = { profissao, erro: err.mensagem || 'Não foi possível carregar os talentos.' }; }
    if (E.janela === 'agencia') pintar();
  }

  function atalhoAgencia() {
    const n = S.estado.trabalho.ofertas.length + (S.estado.agencia?.candidaturas?.length || 0) + (S.estado.etapas || []).filter(e => e.status === 'invited').length
      + (pode('contratos.gerir') ? (S.estado.agencia?.contratos || []).filter(k => k.status === 'active' && k.pronto).length : 0);
    const rot = `Agência${n ? `: ${n} ${n > 1 ? 'novidades' : 'novidade'}` : ''}`;
    return `<button class="atalho" data-abrir-agencia aria-label="${rot}" title="Agência, vagas e propostas">${icone('predio')}${n ? `<b class="selo" aria-hidden="true">${n > 9 ? '9+' : n}</b>` : ''}</button>`;
  }

  function abasAgencia() {
    const a = S.estado.agencia, n = S.estado.trabalho.ofertas.length, mercado = ['mercado', `Vagas e propostas${n ? ` (${n})` : ''}`];
    const lista = a
      ? [['equipe', 'Equipe'], ['contratos', `Contratos${a.contratos.some(k => k.status === 'active') ? ` (${a.contratos.filter(k => k.status === 'active').length})` : ''}`], ...(pode('vagas.gerir') || pode('ofertas.enviar') ? [['recrutar', `Recrutar${a.candidaturas?.length ? ` (${a.candidaturas.length})` : ''}`]] : []), ...(pode('financeiro.ver') ? [['caixa', 'Caixa']] : []), mercado]
      : [mercado, ['fundar', 'Fundar agência']];
    if (!lista.some(([id]) => id === E.ag.aba)) E.ag.aba = lista[0][0];
    return `<div class="abas" role="tablist">${lista.map(([id, nome]) => `<button class="aba-janela" role="tab" aria-selected="${E.ag.aba === id}" data-aba-agencia="${id}">${esc(nome)}</button>`).join('')}</div>`;
  }

  function conteudoAgencia() {
    const abas = abasAgencia();
    return abas + ({ mercado: agMercado, fundar: agFundar, equipe: agEquipe, contratos: agContratos, recrutar: agRecrutar, caixa: agCaixa }[E.ag.aba])();
  }

  // Quem procura trabalho: propostas recebidas, vagas abertas, candidaturas e se recebe propostas.
  function agMercado() {
    const t = S.estado.trabalho, a = S.estado.agencia, p = eu(), nv = G.nivelDe(cfg(), p.xp), fora = (S.estado.etapas || []).filter(e => e.externo);
    const ofertas = t.ofertas.length ? `<h3 class="grupo">Propostas para você</h3><div class="lista-cards">${t.ofertas.map(o => `<div class="card">
        <div class="card-topo"><strong>${esc(o.agencia)}</strong><span class="tag">${esc(tipoDe(o.tipo)?.nome || '')}</span></div>
        <p class="peq">${esc(cargoDe(o.cargo)?.nome)} · <b>${num(o.salario)}</b> créditos por dia · vale até ${diaFmt(o.expira)}</p>
        ${a ? '<p class="peq suave">Para aceitar, saia antes da sua agência.</p>' : ''}
        <div class="botoes"><button class="botao chama" data-responder-oferta="${esc(o.id)}" data-resposta="sim" ${a ? 'disabled' : ''}>Aceitar</button><button class="botao" data-responder-oferta="${esc(o.id)}" data-resposta="nao">Recusar</button></div>
      </div>`).join('')}</div>` : '';
    const vagas = t.vagas.filter(v => !v.minha);
    const lista = vagas.length ? `<div class="lista-cards">${vagas.map(v => {
      const porque = v.jaCandidatei ? 'Você já se candidatou.' : v.profissao !== p.profissao ? `Vaga para ${profDe(v.profissao)?.nome}.` : nv < v.nivelMinimo ? `Pede nível ${v.nivelMinimo}.` : '';
      return `<div class="card">
        <div class="card-topo"><strong>${esc(v.titulo)}</strong><span class="tag">${num(v.salario)} créd./dia</span></div>
        <p class="peq">${esc(v.agencia)} · ${esc(cargoDe(v.cargo)?.nome)} · ${esc(profDe(v.profissao)?.nome)}${v.nivelMinimo > 1 ? ` · nível ${v.nivelMinimo} ou mais` : ''}</p>
        <div class="botoes"><button class="botao" data-candidatar="${esc(v.id)}" ${porque ? 'disabled' : ''}>Candidatar-se</button>${porque ? `<span class="peq suave meio">${esc(porque)}</span>` : ''}</div>
      </div>`;
    }).join('')}</div>` : '<p class="suave">Nenhuma vaga aberta agora. Volte mais tarde.</p>';
    const minhas = t.candidaturas.length ? `<h3 class="grupo">Suas candidaturas</h3><ul class="diario">${t.candidaturas.map(c => `<li class="recado"><span>${esc(c.titulo)} <span class="peq suave">· ${esc(c.agencia)}</span></span><span class="peq suave">${STATUS_CANDIDATURA[c.status] || ''}</span></li>`).join('')}</ul>` : '';
    return `${!a && fora.length ? `<h3 class="grupo">Etapas para agências</h3>${blocoEtapas(fora)}` : ''}${ofertas}
      <h3 class="grupo">Vagas abertas</h3>${lista}${minhas}
      <div class="card nota">
        <div class="card-topo"><strong>Receber propostas</strong><span class="tag">${t.recebePropostas ? 'Sim' : 'Não'}</span></div>
        <p class="peq suave">${t.recebePropostas ? 'Agências podem achar você e mandar propostas. Nada muda sem você aceitar.' : 'Agências não mandam propostas, a não ser para vagas a que você se candidatar.'}</p>
        <div><button class="botao" data-recrutamento="${t.recebePropostas ? 'fechar' : 'abrir'}">${t.recebePropostas ? 'Parar de receber' : 'Voltar a receber'}</button></div>
      </div>`;
  }

  function agFundar() {
    const r = S.estado.trabalho.requisitos, f = AG().fundar;
    const item = (x, texto) => `<li class="${x.ok ? 'feita' : ''}"><span class="marca" aria-hidden="true">${x.ok ? '✓' : ''}</span><span>${texto}${x.tem !== undefined && !x.ok ? ` <span class="peq suave">(você tem ${num(x.tem)})</span>` : ''}</span><span class="oculto">${x.ok ? 'cumprido' : 'falta'}</span></li>`;
    const tipo = campo('tipo', AG().tipos[0].id);
    return `
      <p class="peq suave">Fundar uma agência custa <b>${num(f.taxa)}</b> créditos e põe <b>${num(f.aporte)}</b> no caixa dela. O caixa paga salários e departamentos; ninguém saca dele. Se você fechar a agência vazia, o que sobrar no caixa volta para você.</p>
      <ul class="requisitos">
        ${item(r.nivel, `Nível ${r.nivel.precisa}`)}${item(r.reputacao, `${num(r.reputacao.precisa)} de reputação`)}
        ${item(r.capital, `${num(r.capital.precisa)} créditos guardados`)}${item(r.conquistas, `${r.conquistas.precisa} conquistas`)}
        ${item(r.semAgencia, 'Não estar em outra agência')}
      </ul>
      ${r.ok ? '' : '<p class="peq suave">Quando tudo estiver marcado, você pode fundar.</p>'}
      ${rotulo('ag-nome', 'Nome da agência')}<input id="ag-nome" class="campo" type="text" data-ag="nome" maxlength="${AG().nome.max}" value="${esc(campo('nome'))}">
      ${rotulo('ag-tipo', 'Tipo')}<select id="ag-tipo" class="campo" data-ag="tipo">${opcoes(AG().tipos.map(t => [t.id, t.nome]), tipo)}</select>
      <p class="peq suave">Profissões típicas: ${esc(tipoDe(tipo).profissoes.map(id => profDe(id)?.nome).join(', '))}.</p>
      ${rotulo('ag-descricao', 'Descrição (opcional)')}<textarea id="ag-descricao" class="campo" data-ag="descricao" rows="2" maxlength="${AG().descricao.max}">${esc(campo('descricao'))}</textarea>
      <label class="marcar"><input type="checkbox" data-ag="termos" ${E.ag.termos ? 'checked' : ''}> <span class="peq">Entendo que ninguém entra sem aceitar, que os salários saem do caixa e que quem sai leva o que ganhou.</span></label>
      <div class="botoes"><button class="botao chama" data-fundar ${r.ok && E.ag.termos ? '' : 'disabled'}>Fundar por ${num(f.taxa + f.aporte)} créditos</button></div>`;
  }

  function agEquipe() {
    const a = S.estado.agencia, meuGrau = cargoDe(a.cargo).grau, deps = new Map(a.departamentos.map(d => [d.id, d.nome]));
    const souDono = a.membros.find(m => m.eu)?.dono;
    const membro = m => {
      const abaixo = !m.eu && cargoDe(m.cargo).grau < meuGrau, editando = abaixo && E.ag.editando === m.id, confirma = E.ag.confirmar === 'desligar:' + m.id;
      const botoes = [
        abaixo && pode('membros.cargo') && !editando ? `<button class="link" data-editar-membro="${esc(m.id)}">Mudar cargo</button>` : '',
        abaixo && pode('membros.desligar') ? (confirma ? `<button class="link" data-desligar="${esc(m.id)}">Confirmar desligamento</button><button class="link" data-confirmar="">Cancelar</button>` : `<button class="link" data-confirmar="desligar:${esc(m.id)}">Desligar</button>`) : ''
      ].join('');
      const editor = editando ? `<div class="editor">
          ${rotulo('ag-cargo-m', 'Cargo')}<select id="ag-cargo-m" class="campo" data-ag="cargoMembro">${opcoes(cargosAbaixo().map(c => [c.id, c.nome]), campo('cargoMembro', m.cargo))}</select>
          ${rotulo('ag-salario-m', `Salário por dia (0 a ${num(AG().salario.maximo)})`)}<input id="ag-salario-m" class="campo" type="number" min="0" max="${AG().salario.maximo}" data-ag="salarioMembro" value="${esc(campo('salarioMembro', m.salario ?? 0))}">
          ${a.departamentos.length ? `${rotulo('ag-dep-m', 'Departamento')}<select id="ag-dep-m" class="campo" data-ag="depMembro">${opcoes([['', 'Nenhum'], ...a.departamentos.map(d => [d.id, d.nome])], campo('depMembro', m.departamento ?? ''))}</select>` : ''}
          <div class="botoes"><button class="botao chama" data-salvar-membro="${esc(m.id)}">Salvar</button><button class="botao" data-editar-membro="">Cancelar</button></div>
        </div>` : '';
      const dados = [cargoDe(m.cargo)?.nome, profDe(m.profissao)?.nome, `nível ${m.nivel}`, deps.get(m.departamento), m.salario !== undefined ? `${num(m.salario)} créd./dia` : ''].filter(Boolean).map(esc).join(' · ');
      return `<li class="membro"><span><b>${esc(m.nome)}</b>${m.eu ? ' <span class="tag">Você</span>' : ''}${m.atrasado ? ' <span class="tag alerta">Salário atrasado</span>' : ''}<br><span class="peq suave">${dados}</span></span>${botoes ? `<span class="acoes">${botoes}</span>` : ''}${editor}</li>`;
    };
    const livres = AG().departamentos.tipos.filter(t => !a.departamentos.some(d => d.tipo === t.id));
    const confirmaSaida = E.ag.confirmar === (souDono ? 'fechar' : 'sair');
    return `
      <div class="card">
        <div class="card-topo"><strong>${esc(a.nome)}</strong><span class="tag">${esc(tipoDe(a.tipo)?.nome || '')}</span></div>
        ${a.descricao ? `<p class="peq">${esc(a.descricao)}</p>` : ''}
        <p class="peq suave">Fundada por ${esc(a.dono.nome)} em ${diaFmt(a.criada)} · você é <b>${esc(cargoDe(a.cargo).nome)}</b></p>
      </div>
      <h3 class="grupo">Equipe (${a.membros.length})</h3>
      <ul class="diario equipe">${a.membros.map(membro).join('')}</ul>
      <div class="card nota">
        <div class="card-topo"><strong>Departamentos</strong><span class="tag">${a.departamentos.length}</span></div>
        <p class="peq">${a.departamentos.length ? esc(a.departamentos.map(d => d.nome).join(', ')) : '<span class="suave">Nenhum ainda.</span>'}</p>
        ${pode('departamentos.gerir') && livres.length ? `<div class="linha-form"><select class="campo" aria-label="Novo departamento" data-ag="depNovo">${opcoes(livres.map(t => [t.id, t.nome]), campo('depNovo', livres[0].id))}</select><button class="botao" data-criar-departamento ${a.caixa >= AG().departamentos.custo ? '' : 'disabled'}>Abrir (${num(AG().departamentos.custo)} do caixa)</button></div>` : ''}
      </div>
      ${pode('agencia.editar') ? `<div class="card">
        ${rotulo('ag-desc-nova', 'Descrição da agência')}<textarea id="ag-desc-nova" class="campo" data-ag="descricaoNova" rows="2" maxlength="${AG().descricao.max}">${esc(campo('descricaoNova', a.descricao))}</textarea>
        <div><button class="botao" data-salvar-descricao>Salvar descrição</button></div>
      </div>` : ''}
      <div class="card">
        ${souDono
          ? `<strong>Fechar a agência</strong><p class="peq suave">${a.membros.length > 1 ? 'Só dá para fechar quando não houver mais ninguém na equipe.' : `Os ${num(a.caixa)} créditos do caixa voltam para você.`}</p>`
          : `<strong>Sair da agência</strong><p class="peq suave">O que você ganhou continua seu. O salário para no dia em que você sair.</p>`}
        <div class="botoes">${confirmaSaida
          ? `<button class="botao chama" data-${souDono ? 'fechar-agencia' : 'sair-agencia'}>${souDono ? 'Sim, fechar' : 'Sim, sair'}</button><button class="botao" data-confirmar="">Cancelar</button>`
          : `<button class="botao" data-confirmar="${souDono ? 'fechar' : 'sair'}" ${souDono && a.membros.length > 1 ? 'disabled' : ''}>${souDono ? 'Fechar a agência' : 'Sair da agência'}</button>`}</div>
      </div>`;
  }

  function agRecrutar() {
    const a = S.estado.agencia, abaixo = cargosAbaixo(), partes = [];
    if (pode('vagas.gerir')) {
      const cargoVaga = campo('cargoVaga', abaixo.some(c => c.id === 'junior') ? 'junior' : abaixo[abaixo.length - 1].id);
      partes.push(`<h3 class="grupo">Vagas da agência (${a.vagas.length} de ${AG().vagas.abertas})</h3>
        ${a.vagas.length ? `<ul class="diario">${a.vagas.map(v => `<li class="recado"><span><b>${esc(v.titulo)}</b><br><span class="peq suave">${esc(cargoDe(v.cargo)?.nome)} · ${esc(profDe(v.profissao)?.nome)} · ${num(v.salario)} créd./dia · ${v.pendentes} ${v.pendentes === 1 ? 'candidato' : 'candidatos'} · até ${diaFmt(v.expira)}</span></span><span class="acoes"><button class="link" data-fechar-vaga="${esc(v.id)}">Fechar</button></span></li>`).join('')}</ul>` : '<p class="peq suave">Nenhuma vaga aberta.</p>'}
        ${a.vagas.length < AG().vagas.abertas ? `<details class="card nota" data-ag-detalhe="abrirVaga" ${E.ag.abrirVaga ? 'open' : ''}>
          <summary><strong>Publicar vaga</strong></summary>
          ${rotulo('ag-titulo', 'Título')}<input id="ag-titulo" class="campo" type="text" data-ag="titulo" maxlength="${AG().vagas.titulo}" value="${esc(campo('titulo'))}" placeholder="Ex.: Designer júnior">
          ${rotulo('ag-prof', 'Profissão')}<select id="ag-prof" class="campo" data-ag="profissaoVaga">${opcoes(cfg().profissoes.map(p => [p.id, p.nome]), campo('profissaoVaga', eu().profissao))}</select>
          ${rotulo('ag-cargo-v', 'Cargo')}<select id="ag-cargo-v" class="campo" data-ag="cargoVaga">${opcoes(abaixo.map(c => [c.id, c.nome]), cargoVaga)}</select>
          <div class="dois">
            <span>${rotulo('ag-sal-v', 'Salário por dia')}<input id="ag-sal-v" class="campo" type="number" min="0" max="${AG().salario.maximo}" data-ag="salarioVaga" value="${esc(campo('salarioVaga', 30))}"></span>
            <span>${rotulo('ag-nv-v', 'Nível mínimo')}<input id="ag-nv-v" class="campo" type="number" min="1" max="100" data-ag="nivelVaga" value="${esc(campo('nivelVaga', 1))}"></span>
          </div>
          <p class="peq suave">A vaga fica aberta ${AG().vagas.dias} dias.</p>
          <div><button class="botao chama" data-publicar-vaga>Publicar</button></div>
        </details>` : ''}`);
    }
    if (a.candidaturas) {
      const vaga = id => a.vagas.find(v => v.id === id);
      partes.push(`<h3 class="grupo">Candidaturas (${a.candidaturas.length})</h3>
        ${a.candidaturas.length ? `<div class="lista-cards">${a.candidaturas.map(c => `<div class="card">
          <div class="card-topo"><strong>${esc(c.nome)}</strong><span class="tag">Nível ${c.nivel}</span></div>
          <p class="peq">${esc(profDe(c.profissao)?.nome)} · para <b>${esc(c.titulo)}</b></p>
          ${c.mensagem ? `<p class="peq suave">“${esc(c.mensagem)}”</p>` : ''}
          <div class="botoes">${pode('ofertas.enviar') && vaga(c.vaga) ? `<button class="botao chama" data-propor-candidato="${esc(c.id)}">Propor ${esc(cargoDe(vaga(c.vaga).cargo)?.nome)}, ${num(vaga(c.vaga).salario)}/dia</button>` : ''}<button class="botao" data-recusar-candidatura="${esc(c.id)}">Recusar</button></div>
        </div>`).join('')}</div>` : '<p class="peq suave">Ninguém se candidatou ainda.</p>'}`);
    }
    if (pode('ofertas.enviar')) {
      if (a.ofertas.length) partes.push(`<h3 class="grupo">Propostas enviadas</h3><ul class="diario">${a.ofertas.map(o => `<li class="recado"><span>${esc(o.nome)} <span class="peq suave">· ${esc(cargoDe(o.cargo)?.nome)}, ${num(o.salario)}/dia · até ${diaFmt(o.expira)}</span></span><span class="acoes"><button class="link" data-cancelar-oferta="${esc(o.id)}">Cancelar</button></span></li>`).join('')}</ul>`);
      const t = S.talentos, filtro = campo('filtroTalentos');
      const lista = !t || t.profissao !== filtro ? '<p class="peq suave">Carregando...</p>'
        : t.erro ? `<p class="peq">${esc(t.erro)}</p>`
        : !t.lista.length ? '<p class="peq suave">Ninguém disponível agora.</p>'
        : `<ul class="diario equipe">${t.lista.map(x => {
          const propondo = E.ag.propondo === x.id;
          return `<li class="membro"><span><b>${esc(x.nome)}</b><br><span class="peq suave">${esc(profDe(x.profissao)?.nome)} · nível ${x.nivel} · reputação ${num(x.reputacao)}${x.agencia ? ` · está na ${esc(x.agencia)}` : ''}</span></span>
            <span class="acoes">${x.proposta ? '<span class="tag">Proposta enviada</span>' : propondo ? '' : `<button class="link" data-propor="${esc(x.id)}">Fazer proposta</button>`}</span>
            ${propondo && !x.proposta ? `<div class="editor"><div class="dois">
              <span>${rotulo('ag-cargo-p', 'Cargo')}<select id="ag-cargo-p" class="campo" data-ag="cargoProposta">${opcoes(abaixo.map(c => [c.id, c.nome]), campo('cargoProposta', abaixo.some(c => c.id === 'junior') ? 'junior' : abaixo[0].id))}</select></span>
              <span>${rotulo('ag-sal-p', 'Salário por dia')}<input id="ag-sal-p" class="campo" type="number" min="0" max="${AG().salario.maximo}" data-ag="salarioProposta" value="${esc(campo('salarioProposta', 30))}"></span>
            </div><p class="peq suave">${esc(x.nome)} precisa aceitar. A proposta vale ${AG().ofertas.dias} dias.</p>
            <div class="botoes"><button class="botao chama" data-enviar-proposta="${esc(x.id)}">Enviar proposta</button><button class="botao" data-propor="">Cancelar</button></div></div>` : ''}
          </li>`;
        }).join('')}</ul>`;
      partes.push(`<h3 class="grupo">Talentos</h3>
        <select class="campo" aria-label="Filtrar talentos por profissão" data-ag="filtroTalentos">${opcoes([['', 'Todas as profissões'], ...cfg().profissoes.map(p => [p.id, p.nome])], filtro)}</select>
        ${lista}`);
    }
    return partes.join('');
  }

  function agCaixa() {
    const a = S.estado.agencia, dias = a.folha ? Math.floor(a.caixa / a.folha) : null;
    return `
      <div class="card">
        <div class="card-topo"><strong>Caixa</strong><span class="tag">${num(a.caixa)} créditos</span></div>
        <p class="peq">Folha: <b>${num(a.folha)}</b> créditos por dia · ${dias === null ? 'ninguém recebe salário ainda' : dias ? `dá para <b>${dias}</b> ${dias > 1 ? 'dias' : 'dia'} de salário` : '<b>não dá para o próximo salário</b>'}</p>
        <p class="peq suave">O caixa só paga a agência: salários e departamentos. Quando falta caixa, o salário fica atrasado e sai assim que entrar dinheiro.</p>
        ${pode('financeiro.depositar') ? `<div class="linha-form"><input class="campo" type="number" min="1" aria-label="Quanto depositar" data-ag="valor" value="${esc(campo('valor'))}" placeholder="Quanto"><button class="botao chama" data-depositar>Depositar</button></div><p class="peq suave">Você tem ${num(eu().creditos)} créditos.</p>` : ''}
      </div>
      <h3 class="grupo">Extrato do caixa</h3>
      ${a.extrato.length ? `<ul class="diario">${a.extrato.map(l => `<li class="extrato-linha"><span>${esc(l.texto)} <span class="peq suave">· ${diaFmt(l.em)} ${horaFmt(l.em)}</span></span><span class="${l.valor >= 0 ? 'val-pos' : 'val-neg'}">${l.valor >= 0 ? '+' : ''}${num(l.valor)}</span></li>`).join('')}</ul>` : '<p class="suave">Nada ainda.</p>'}`;
  }

  /* ---------- contratos coletivos ---------- */
  const K = () => cfg().contratos;
  const STATUS_ETAPA = { free: 'Livre', invited: 'Convite enviado', assigned: 'Esperando começar', doing: 'Fazendo', done: 'Pronta' };
  const quandoFmt = ms => `${diaFmt(ms)} às ${horaFmt(ms)}`;
  const energiaDe = minutos => G.gastoDeEnergia(cfg(), { minutos });
  // As etapas nas mãos de quem joga: da própria agência ou de fora (terceirização).
  function blocoEtapas(lista) {
    const ag = agora();
    return `<div class="lista-cards">${lista.map(e => {
      const pronta = e.status === 'doing' && e.termina <= ag;
      const acoes = e.status === 'invited'
        ? `<button class="botao chama" data-responder-etapa="${esc(e.contrato)}" data-cod="${esc(e.etapa)}" data-resposta="sim">Aceitar por ${num(e.valor)}</button><button class="botao" data-responder-etapa="${esc(e.contrato)}" data-cod="${esc(e.etapa)}" data-resposta="nao">Recusar</button>`
        : e.status === 'assigned'
          ? `<button class="botao chama" data-iniciar-etapa="${esc(e.contrato)}" data-cod="${esc(e.etapa)}" ${energiaAtual().valor < energiaDe(e.minutos) ? 'disabled' : ''}>Começar (${tempo(e.minutos * 60000)}, ${energiaDe(e.minutos)} ⚡)</button><button class="botao" data-largar-etapa="${esc(e.contrato)}" data-cod="${esc(e.etapa)}">Largar</button>`
          : pronta ? `<button class="botao chama" data-concluir-etapa="${esc(e.contrato)}" data-cod="${esc(e.etapa)}">Concluir</button>` : `<span class="peq suave meio">Faltam ${tempo(e.termina - ag)}.</span>`;
      return `<div class="card">
        <div class="card-topo"><strong>${esc(e.nome)}</strong><span class="tag">${pronta ? 'Pronta para concluir' : e.status === 'invited' ? 'Convite para você' : STATUS_ETAPA[e.status]}</span></div>
        <p class="peq">${esc(e.titulo)} · ${esc(e.cliente)} · ${esc(e.agencia)}${e.externo ? ` · <b>${num(e.valor)}</b> créditos ao concluir` : ''}</p>
        <p class="peq suave">Prazo do contrato: ${quandoFmt(e.prazo)}</p>
        <div class="botoes">${acoes}</div>
      </div>`;
    }).join('')}</div>`;
  }
  function agContratos() {
    const a = S.estado.agencia, gere = pode('contratos.gerir'), ag = agora(), eu_ = eu(), minhas = S.estado.etapas || [];
    const ocupados = new Set(a.contratos.flatMap(k => k.status === 'active' ? k.etapas.filter(e => ['invited', 'assigned', 'doing'].includes(e.status)).map(e => e.jogador) : []));
    const livre = !minhas.length;
    const etapa = (k, e) => {
      const quem = e.status === 'free' ? '' : ` · ${esc(e.responsavel)}${e.externo ? ` <span class="tag">de fora${e.valor !== undefined ? `, ${num(e.valor)}` : ''}</span>` : ''}`;
      const situacao = e.status === 'doing' ? (e.termina > ag ? `fazendo, faltam ${tempo(e.termina - ag)}` : 'pronta para concluir') : STATUS_ETAPA[e.status].toLowerCase();
      const acoes = [];
      if (e.status === 'free' && eu_.profissao === e.profissao && livre) acoes.push(`<button class="link" data-pegar-etapa="${esc(k.id)}" data-cod="${esc(e.codigo)}">Pegar para mim</button>`);
      if (gere && ['free', 'invited', 'assigned'].includes(e.status)) {
        const chave = `dar:${k.id}:${e.codigo}`, podem = a.membros.filter(m => m.profissao === e.profissao && m.jogador !== e.jogador && !ocupados.has(m.jogador));
        if (podem.length) acoes.push(`<span class="linha-form dar"><select class="campo" aria-label="Quem faz ${esc(e.nome)}" data-ag="${esc(chave)}">${opcoes(podem.map(m => [m.jogador, m.nome]), campo(chave, podem[0].jogador))}</select><button class="link" data-dar-etapa="${esc(k.id)}" data-cod="${esc(e.codigo)}" data-padrao="${esc(podem[0].jogador)}">Dar</button></span>`);
        acoes.push(`<button class="link" data-terceirizar="${esc(k.id)}" data-cod="${esc(e.codigo)}">Terceirizar</button>`);
      }
      if (gere && ['invited', 'assigned', 'doing'].includes(e.status)) acoes.push(`<button class="link" data-largar-etapa="${esc(k.id)}" data-cod="${esc(e.codigo)}">Tirar</button>`);
      const abrindo = E.ag.terceirizando === k.id + '|' + e.codigo;
      return `<li class="membro"><span><b>${e.status === 'done' ? '✓ ' : ''}${esc(e.nome)}</b><br><span class="peq suave">${esc(profDe(e.profissao)?.nome)} · ${tempo(e.minutos * 60000)} · ${situacao}${quem}</span></span>${acoes.length ? `<span class="acoes etapa-acoes">${acoes.join('')}</span>` : ''}${abrindo ? editorTerceirizar(k, e) : ''}</li>`;
    };
    const ativo = k => {
      const atrasado = ag > k.prazo, confirma = E.ag.confirmar === 'desistir:' + k.id;
      return `<div class="card">
        <div class="card-topo"><strong>${esc(k.titulo)}</strong><span class="tag">${num(k.valor)} créditos</span></div>
        <p class="peq">${esc(k.cliente)} · prazo ${quandoFmt(k.prazo)}${atrasado ? ' <span class="tag alerta">Atrasado</span>' : ''}</p>
        <ul class="diario equipe">${k.etapas.map(e => etapa(k, e)).join('')}</ul>
        ${gere ? `<div class="botoes">${k.pronto ? `<button class="botao chama" data-entregar-contrato="${esc(k.id)}">Entregar ao cliente</button>` : ''}${confirma
          ? `<button class="botao" data-desistir-contrato="${esc(k.id)}">Sim, desistir (−${num(Math.round(k.reputacao * K().desistir.reputacao))} de reputação)</button><button class="botao" data-confirmar="">Cancelar</button>`
          : `<button class="botao" data-confirmar="desistir:${esc(k.id)}">Desistir</button>`}</div>` : k.pronto ? '<p class="peq suave">Tudo pronto: quem cuida dos contratos já pode entregar.</p>' : ''}
      </div>`;
    };
    const ativos = a.contratos.filter(k => k.status === 'active'), feitos = a.contratos.filter(k => k.status !== 'active');
    const m = a.mercado, partes = [];
    partes.push(`<p class="peq suave">Nível <b>${a.nivel}</b> · reputação <b>${num(a.reputacao)}</b>${a.proximoNivel ? ` · o nível ${a.nivel + 1} chega com ${num(a.proximoNivel)} e traz contratos maiores` : ''}</p>`);
    if (minhas.length) partes.push(`<h3 class="grupo">Suas etapas</h3>${blocoEtapas(minhas)}`);
    partes.push(`<h3 class="grupo">Em andamento</h3>${ativos.length ? `<div class="lista-cards">${ativos.map(ativo).join('')}</div>` : `<p class="peq suave">Nenhum contrato aberto.${gere ? ' Escolha um no mercado abaixo.' : ' Quem cuida dos contratos escolhe no mercado.'}</p>`}`);
    if (m) {
      const cheio = m.ativos >= m.limite;
      partes.push(`<h3 class="grupo">Mercado de hoje (${m.ativos} de ${m.limite} abertos)</h3>
        ${m.ofertas.length ? `<div class="lista-cards">${m.ofertas.map(o => {
          const porque = cheio ? 'A agência já está no limite de contratos.' : m.equipe < o.equipeMinima ? `Pede equipe de ${o.equipeMinima}.` : '';
          return `<div class="card">
            <div class="card-topo"><strong>${esc(o.titulo)}</strong><span class="tag">${num(o.valor)} créditos</span></div>
            <p class="peq">${esc(o.cliente)} · prazo de ${o.prazoHoras} h · equipe mínima ${o.equipeMinima} · +${o.reputacao} de reputação</p>
            <p class="peq suave">${esc(o.etapas.map(e => `${e.nome} (${profDe(e.profissao)?.nome}, ${tempo(e.minutos * 60000)})`).join(' · '))}</p>
            ${o.faltam.length ? `<p class="peq">Ninguém na equipe é ${esc(o.faltam.map(x => profDe(x)?.nome).join(' ou '))}: essa parte vai precisar de alguém de fora.</p>` : ''}
            <div class="botoes"><button class="botao chama" data-aceitar-contrato="${esc(o.oferta)}" ${porque ? 'disabled' : ''}>Aceitar</button>${porque ? `<span class="peq suave meio">${esc(porque)}</span>` : ''}</div>
          </div>`;
        }).join('')}</div>` : '<p class="peq suave">A agência já pegou tudo o que apareceu hoje.</p>'}
        <p class="peq suave">Novas ofertas em ${quandoFmt(m.renova)}. Atraso custa ${Math.round(K().atraso.porDia * 100)}% do valor por dia, até ${Math.round(K().atraso.maximo * 100)}%.</p>`);
    }
    if (feitos.length) partes.push(`<h3 class="grupo">Fechados</h3><ul class="diario">${feitos.map(k => `<li class="recado"><span>${esc(k.titulo)} <span class="peq suave">· ${esc(k.cliente)} · ${diaFmt(k.entregue)}</span></span><span class="peq">${k.status === 'delivered' ? `+${num(k.pago)} · nota ${k.nota}` : 'Desistência'}</span></li>`).join('')}</ul>`);
    return partes.join('');
  }
  // Uma sugestão de valor: metade do que a etapa vale no contrato.
  const valorSugerido = k => Math.max(K().terceirizar.minimo, Math.min(Math.floor(k.valor * K().terceirizar.maximo), Math.round(k.valor / k.etapas.length / 2)));
  function editorTerceirizar(k, e) {
    const t = S.talentos, max = Math.floor(k.valor * K().terceirizar.maximo);
    const lista = !t || t.profissao !== e.profissao ? '<p class="peq suave">Procurando quem faz isso...</p>' : t.erro ? `<p class="peq">${esc(t.erro)}</p>`
      : !t.lista.length ? '<p class="peq suave">Ninguém de fora disponível com esta profissão.</p>'
      : `${rotulo('ag-terc', 'Quem')}<select id="ag-terc" class="campo" data-ag="tercJogador">${opcoes(t.lista.map(x => [x.id, `${x.nome} · nível ${x.nivel}${x.agencia ? ` · ${x.agencia}` : ''}`]), campo('tercJogador', t.lista[0].id))}</select>
        ${rotulo('ag-terc-v', `Valor (${num(K().terceirizar.minimo)} a ${num(max)}, sai do caixa agora e é pago quando ficar pronto)`)}<input id="ag-terc-v" class="campo" type="number" min="${K().terceirizar.minimo}" max="${max}" data-ag="tercValor" value="${esc(campo('tercValor', valorSugerido(k)))}">
        <div class="botoes"><button class="botao chama" data-enviar-terceirizacao="${esc(k.id)}" data-cod="${esc(e.codigo)}">Convidar</button><button class="botao" data-terceirizar="">Cancelar</button></div>`;
    return `<div class="editor">${lista}</div>`;
  }

  function janela() {
    if (S.semSessao) {
      if (!S.local && dentro) {
        return `<header><h2 id="titulo">A agência</h2></header><div class="corpo"><p>Conectando com sua conta do graao...</p><div class="botoes"><button class="botao chama" data-tentar>Tentar novamente</button></div></div>`;
      }
      const form = S.local
        ? `<label for="nome-local">Seu nome no escritório</label><input id="nome-local" class="campo" type="text" maxlength="40" autocomplete="nickname" value="${esc(E.nomeLocal)}"><button class="botao chama" data-entrar-local>Entrar no escritório</button><p class="peq nota">Seu progresso fica salvo no servidor.</p>`
        : '<p class="cita">Para jogar, abra A agência pela sua conta do graao.</p>';
      return `<div class="corpo entrada"><p class="marca-entrada" aria-hidden="true">A agência</p><h2 id="titulo">Monte seu escritório e cresça com gente de verdade</h2><p class="lead">Comece como freelancer no quarto improvisado, pegue projetos, ajude os vizinhos e, um dia, abra a sua agência.</p>${form}</div>`;
    }
    if (S.erro) {
      return `<header><h2 id="titulo">Ops</h2></header><div class="corpo"><p>${esc(S.erro)}</p><div class="botoes"><button class="botao chama" data-tentar>Tentar de novo</button></div></div>`;
    }
    if (!E.janela || !S.estado) return '';
    const JANELAS = {
      mesa: () => [`Mesa ${E.mesa + 1}`, conteudoMesa(casa(), E.mesa)],
      jobs: () => ['Tarefas', `<p class="suave peq">Escolha uma tarefa para aplicar ao clicar nas mesas livres.</p>${listaTarefas('data-escolher')}`],
      carreira: () => ['Profissão e carreira', conteudoCarreira()],
      loja: () => ['Escritório e Loja', conteudoLoja()],
      diario: () => ['Diário', conteudoDiario()],
      recados: () => [`Recados de ${esc(visitado()?.nome || '')}`, conteudoRecados()],
      denuncia: () => ['Denunciar', conteudoDenuncia()],
      ranking: () => ['Rankings', conteudoRanking()],
      agencia: () => [S.estado.agencia ? esc(S.estado.agencia.nome) : 'Agências', conteudoAgencia()]
    };
    const [titulo, corpo] = JANELAS[E.janela]();
    const podeFechar = !(E.janela === 'carreira' && !eu()?.profissao);
    return `<header><h2 id="titulo">${titulo}</h2>${podeFechar ? '<button class="fechar" data-fechar aria-label="Fechar">×</button>' : ''}</header><div class="corpo">${corpo}</div>`;
  }

  // A placa fica no meio de cima. Se a barra do perfil chega até ela, vai para o lado; sem espaço do lado, desce.
  function encaixaPlaca() {
    const pl = $('.placa'), pf = $('.perfil');
    Object.assign(pl.style, { left: '', top: '', translate: '', maxWidth: '' });
    if (pl.offsetParent === null) return;
    const a = pf.getBoundingClientRect(), b = pl.getBoundingClientRect();
    if (b.left >= a.right + 8 || b.top >= a.bottom + 8) return;
    const livre = innerWidth - a.right - 24;
    if (livre >= 220) Object.assign(pl.style, { left: a.right + 12 + 'px', translate: 'none', maxWidth: Math.min(320, livre) + 'px' });
    else pl.style.top = a.bottom + 8 + 'px';
  }

  function posiciona() {
    const el = $('.janela'), perto = E.janela === 'mesa' && innerWidth > 700 && !S.semSessao && !S.erro;
    el.classList.toggle('perto', perto);
    if (!perto) return el.removeAttribute('style');
    const [x, y] = ondeFica(E.mesa), l = el.offsetWidth, a = el.offsetHeight, folga = innerWidth / 14, cabe = x + folga + l < innerWidth - 60;
    el.style.left = Math.max(12, cabe ? x + folga : x - folga - l) + 'px';
    el.style.top = Math.max(12, Math.min(y - a / 2, innerHeight - a - 104)) + 'px';
  }

  let quemAbriu = null;
  const marcaDe = el => { const [k, v] = Object.entries(el?.dataset ?? {})[0] ?? []; return k ? `[data-${k}="${v}"]` : null; };
  function abrir(qual) {
    if (!E.janela) quemAbriu = marcaDe(document.activeElement);
    E.janela = qual;
    if (innerWidth <= 700) E.amigos = false;
    pintar();
    $('.janela').focus({ preventScroll: true });
  }
  function fechar() {
    if (!E.janela || (E.janela === 'carreira' && !eu()?.profissao)) return;
    const tinhaFoco = $('.janela').contains(document.activeElement);
    E.janela = null;
    pintar();
    if (tinhaFoco && quemAbriu) $(quemAbriu)?.focus({ preventScroll: true });
  }

  /* ---------- jogadas ---------- */
  const jogadas = {
    async aceitar() {
      const r = await enviar('/api/v1/game/tasks/accept', { tarefa: E.tarefa, mesa: E.mesa, abordagem: E.abordagem }, {
        aoSucesso: 'Tarefa iniciada na mesa!'
      });
      return r;
    },
    async entregar() {
      const m = S.estado.mesas[E.mesa];
      if (!m) return;
      const t = G.tarefa(cfg(), m.tarefa);
      const r = await enviar(`/api/v1/game/tasks/${encodeURIComponent(m.id)}/claim`, {}, {
        aoSucesso: res => res.subiu ? `Você chegou ao nível ${res.subiu}!` : `Entregue (${res.qualidade} qual.): +${num(res.creditos)} créditos e +${res.xp} XP.`
      });
      if (r?.creditos) sobe(E.mesa, `+${num(r.creditos)}`);
    },
    async resolver() {
      const m = casa()?.mesas[E.mesa];
      if (!m) return;
      if (E.visita) {
        const r = await enviar('/api/v1/game/social/help', { vizinho: E.visita, mesa: E.mesa }, {
          aoSucesso: res => `${res.vizinho} agradece! +${res.xp} XP e +${res.creditos} créditos.`
        });
        if (r?.creditos) sobe(E.mesa, `+${r.creditos}`);
      } else {
        await enviar(`/api/v1/game/tasks/${encodeURIComponent(m.id)}/resolve`, {}, { aoSucesso: 'Problema resolvido!' });
      }
    },
    async adiantar() {
      const m = S.estado.mesas[E.mesa];
      if (!m) return;
      await enviar(`/api/v1/game/tasks/${encodeURIComponent(m.id)}/speedup`, {}, { aoSucesso: 'Etapa adiantada!' });
    },
    async ampliar() {
      await enviar('/api/v1/game/office/upgrade', {}, {
        irPara: 'loja',
        aoSucesso: res => res.guardados ? `Escritório ampliado! ${res.guardados} móvel(is) voltou para o estoque.` : 'Escritório ampliado!'
      });
    },
    async avancar() {
      await enviar('/api/v1/game/dev/advance', {}, { manterJanela: true, aoSucesso: 'Avançou 1 hora no relógio local.' });
    }
  };

  /* ---------- pintura ---------- */
  const pintado = {};
  function por(parte, html) {
    if (pintado[parte] === html) return;
    pintado[parte] = html;
    const el = $(`[data-parte="${parte}"]`);
    const ativo = document.activeElement, foco = el.contains(ativo) && marcaDe(ativo);
    // Só campos de texto têm cursor; caixa de marcar e número não.
    const selecao = foco && ativo.matches('input,textarea') && ativo.selectionStart !== null ? [ativo.selectionStart, ativo.selectionEnd] : null;
    const rola = [...el.querySelectorAll('.corpo,.vizinhos')].map(x => x.scrollTop);
    el.innerHTML = html;
    el.querySelectorAll('.corpo,.vizinhos').forEach((x, i) => { x.scrollTop = rola[i] ?? 0; });
    if (foco) { const novo = $(foco); novo?.focus({ preventScroll: true }); if (selecao && novo?.setSelectionRange) novo.setSelectionRange(...selecao); }
  }

  const retrato = () => {
    if (!S.estado || !cfg()) return '';
    const en = energiaAtual().valor;
    const etapas = E.janela === 'agencia' ? (S.estado.etapas || []).concat(S.estado.agencia?.contratos?.flatMap(k => k.etapas) || []).map(e => (e.termina ? Math.ceil((e.termina - agora()) / 60000) : '')).join(',') : '';
    return en + '|' + etapas + '|' + (casa()?.mesas || []).map(m => {
      const s = G.situacao(m, agora());
      return s.fase + (s.etapa || '') + (s.problema?.tipo || '') + Math.ceil((s.falta || 0) / 60000);
    }).join('|');
  };

  let ultimo = '';
  function pintar() {
    ultimo = retrato();
    if (S.estado && E.visita && !visitado()) { E.visita = null; E.recadosVisita = []; if (['recados', 'mesa'].includes(E.janela)) E.janela = null; }
    if (E.janela === 'denuncia' && !E.denuncia) E.janela = null;
    if (S.estado && !naBarra().includes(E.uso)) E.uso = 'ver';
    for (const [parte, html] of Object.entries({ perfil, atalhos, ferramentas, volta, amigos, janela })) por(parte, html());
    document.documentElement.classList.toggle('com-amigos', E.amigos);
    const jEl = $('.janela');
    const mostraJanela = !!(S.semSessao || S.erro || (E.janela && S.estado));
    jEl.hidden = !mostraJanela;
    jEl.dataset.qual = S.semSessao ? 'login' : S.erro ? 'erro' : (E.janela ?? '');
    document.documentElement.classList.toggle('na-entrada', S.semSessao && !dentro);
    if (S.semSessao && !dentro && S.vitrine && cfg()) mostra(cfg(), donoVitrine(), S.vitrine.escritorio.mesas.length, null, [], null, false);
    if (S.estado && cfg()) {
      const dono = casa();
      mostra(cfg(), dono, quantas(), E.janela === 'mesa' ? E.mesa : null, E.janela === 'mesa' ? [E.mesa] : emQuais(E.uso), E.colocar, !E.visita);
    }
    por('placa', placa());
    encaixaPlaca();
    posiciona();
  }

  setInterval(() => {
    if (!document.hidden && S.estado && retrato() !== ultimo) pintar();
  }, 1000);
  setInterval(() => {
    if (!document.hidden && S.estado && !S.semSessao && !E.enviando && !E.colocar) {
      chamarApi('GET', '/api/v1/game/state').then(d => { aplicarEstado(d); pintar(); }).catch(() => {});
    }
  }, 30_000);

  /* ---------- toques e teclado ---------- */
  const toques = {
    mesa(v) {
      if (E.colocar) return;
      E.mesa = +v;
      const m = casa()?.mesas[E.mesa];
      if (E.uso === 'ver' || m === undefined) abrir('mesa');
      else if (E.uso === 'aceitar' && !E.tarefa) abrir('jobs');
      else { E.janela = null; jogadas[E.uso]?.(); }
    },
    usar(v) {
      E.colocar = null;
      E.uso = v;
      E.janela = null;
      if (v !== 'aceitar') E.tarefa = null;
      seta(FERRAMENTAS[v].icone).then(u => $('.cena').style.setProperty('--seta', `url(${u}) ${v === 'ver' ? '0 0' : '8 8'}, pointer`));
      if (v === 'aceitar') abrir('jobs'); else pintar();
    },
    abordagem(v) { E.abordagem = v; pintar(); },
    escolher(v) { E.tarefa = v; fechar(); },
    aceitar(v) { E.tarefa = v; jogadas.aceitar(); if (E.uso !== 'aceitar') E.tarefa = null; },
    profissao(v) {
      enviar('/api/v1/game/profile/profession', { profissao: v }, {
        aoSucesso: () => `Profissão definida: ${cfg().profissoes.find(x => x.id === v)?.nome}!`
      });
    },
    comprar(v) {
      const def = G.item(cfg(), v);
      enviar('/api/v1/game/office/items/purchase', { item: v }, {
        irPara: 'loja',
        aoSucesso: () => `${def?.nome} adicionado ao estoque!`
      }).then(res => { if (res) { E.abaLoja = 'estoque'; pintar(); } });
    },
    posicionar(id) {
      const it = S.estado.itens.find(x => x.id === id);
      if (!it) return;
      E.janela = null;
      E.colocar = { id: it.id, item: it.item, giro: it.giro || 0, hover: null };
      pintar();
    },
    girar() {
      if (!E.colocar) return;
      const def = G.item(cfg(), E.colocar.item);
      if (def?.gira) { E.colocar.giro = E.colocar.giro ? 0 : 1; pintaCena(); }
    },
    cancelarColocar() { E.colocar = null; pintar(); },
    girarItem(id) {
      const it = S.estado.itens.find(x => x.id === id);
      if (!it || it.x === null) return;
      enviar('/api/v1/game/office/items/place', { id, x: it.x, y: it.y, giro: it.giro ? 0 : 1 }, { irPara: 'loja', aoSucesso: 'Móvel girado.' });
    },
    guardar(id) {
      enviar('/api/v1/game/office/items/store', { id }, { irPara: 'loja', aoSucesso: 'Móvel guardado no estoque.' });
    },
    jogarCafe(id) {
      enviar('/api/v1/game/office/coffee', { id }, { manterJanela: true, aoSucesso: res => `Café passado! +${res.energia} de energia.` });
    },
    abrirExtrato() { E.abaDiario = 'extrato'; abrir('diario'); },
    abrirLoja(aba) { E.abaLoja = aba; abrir('loja'); },
    abaLoja(v) { E.abaLoja = v; pintar(); },
    abaDiario(v) { E.abaDiario = v; pintar(); if (v === 'avisos') lerAvisos(); },
    itemAcao(acao, el) {
      if (acao === 'cafe') toques.jogarCafe(el.dataset.itemId);
      else if (acao === 'extrato') toques.abrirExtrato();
    },
    visitar(v) {
      E.colocar = null;
      Object.assign(E, { visita: v || null, mesa: 0, janela: null, uso: 'ver', tarefa: null, perto: null, recadosVisita: [], textoRecado: '' });
      if (innerWidth <= 700) E.amigos = false;
      toques.usar('ver');
      if (v) enviar('/api/v1/game/social/visit', { vizinho: v }, {
        manterJanela: true,
        aoSucesso: res => (res.subiu ? `Você chegou ao nível ${res.subiu}!` : res.xp ? `+${res.xp} XP pela visita.` : null)
      }).then(r => { if (r && E.visita === v) { E.recadosVisita = r.recados || []; pintar(); } });
    },
    abrirDiario(aba) { E.abaDiario = aba; abrir('diario'); if (aba === 'avisos') lerAvisos(); },
    abrirRanking() { abrir('ranking'); carregarRanking(); },
    abaRanking(v) { E.abaRanking = v; pintar(); carregarRanking(); },
    async enviarRecado() {
      const texto = E.textoRecado.trim();
      if (!texto || !E.visita) return;
      const r = await enviar('/api/v1/game/social/notes', { vizinho: E.visita, texto }, { manterJanela: true, aoSucesso: 'Recado deixado!' });
      if (r) { E.recadosVisita = r.recados; E.textoRecado = ''; pintar(); }
    },
    async apagarRecado(id) {
      const r = await enviar(`/api/v1/game/social/notes/${encodeURIComponent(id)}/remove`, {}, { manterJanela: true, aoSucesso: 'Recado apagado.' });
      if (r && E.visita) { E.recadosVisita = r.recados; pintar(); }
    },
    denunciar(jogador, b) {
      E.denuncia = { jogador, recado: b.dataset.recado || null, nome: b.dataset.nome || '', volta: E.janela };
      abrir('denuncia');
    },
    async motivo(m) {
      const d = E.denuncia;
      if (!d) return;
      const r = await enviar('/api/v1/game/social/report', { jogador: d.jogador, motivo: m, recado: d.recado }, { irPara: d.volta, aoSucesso: 'Denúncia enviada. Obrigado por avisar.' });
      if (r) E.denuncia = null;
    },
    async bloquear(jogador) {
      const r = await enviar('/api/v1/game/social/block', { jogador }, { aoSucesso: res => `${res.nome} foi bloqueado.` });
      if (r && E.visita === jogador) toques.visitar('');
      E.denuncia = null;
    },
    desbloquear(jogador) {
      enviar('/api/v1/game/social/unblock', { jogador }, { manterJanela: true, aoSucesso: res => `${res.nome} foi desbloqueado.` });
    },
    privacidade(v) {
      enviar('/api/v1/game/profile/privacy', { visivel: v === 'abrir' }, { manterJanela: true, aoSucesso: res => (res.visivel ? 'Seu escritório está aberto.' : 'Seu escritório está fechado para visitas.') });
    },
    // Agência
    abrirAgencia() { abrir('agencia'); if (E.ag.aba === 'recrutar') carregarTalentos(); },
    abaAgencia(v) { E.ag.aba = v; E.ag.confirmar = ''; pintar(); if (v === 'recrutar') carregarTalentos(); },
    confirmar(v) { E.ag.confirmar = v; pintar(); },
    async fundar() {
      const r = await enviar('/api/v1/game/agency/found', { nome: campo('nome'), tipo: campo('tipo', AG().tipos[0].id), descricao: campo('descricao'), aceitoTermos: !!E.ag.termos }, {
        manterJanela: true, aoSucesso: () => `A ${S.estado.agencia.nome} foi fundada! Você é o CEO.`
      });
      if (r) { limparAg('nome', 'tipo', 'descricao', 'termos'); E.ag.aba = 'equipe'; pintar(); }
    },
    responderOferta(id, b) {
      const aceitar = b.dataset.resposta === 'sim';
      enviar(`/api/v1/game/agency/offers/${encodeURIComponent(id)}/respond`, { aceitar }, {
        manterJanela: true, aoSucesso: res => (res.aceitou ? `Bem-vindo à ${res.agencia}!` : 'Proposta recusada.')
      }).then(r => { if (r?.aceitou) { E.ag.aba = 'equipe'; pintar(); } });
    },
    candidatar(vaga) { enviar(`/api/v1/game/agency/jobs/${encodeURIComponent(vaga)}/apply`, {}, { manterJanela: true, aoSucesso: 'Candidatura enviada. Quem contrata foi avisado.' }); },
    recrutamento(v) {
      enviar('/api/v1/game/profile/recruitment', { aberto: v === 'abrir' }, { manterJanela: true, aoSucesso: res => (res.aberto ? 'Agências podem mandar propostas.' : 'Você não recebe mais propostas.') });
    },
    editarMembro(id) {
      E.ag.editando = id || null;
      limparAg('cargoMembro', 'salarioMembro', 'depMembro');
      pintar();
    },
    async salvarMembro(id) {
      const m = S.estado.agencia.membros.find(x => x.id === id);
      if (!m) return;
      const r = await enviar(`/api/v1/game/agency/members/${encodeURIComponent(id)}/update`, {
        cargo: campo('cargoMembro', m.cargo), salario: inteiro(campo('salarioMembro', m.salario ?? 0)), departamento: campo('depMembro', m.departamento ?? '') || null
      }, { manterJanela: true, aoSucesso: `${m.nome} foi atualizado.` });
      if (r) toques.editarMembro('');
    },
    async desligar(id) {
      const m = S.estado.agencia.membros.find(x => x.id === id);
      const r = await enviar(`/api/v1/game/agency/members/${encodeURIComponent(id)}/remove`, {}, { manterJanela: true, aoSucesso: `${m?.nome || 'A pessoa'} foi desligado.` });
      if (r) { E.ag.confirmar = ''; pintar(); }
    },
    criarDepartamento() {
      const livre = AG().departamentos.tipos.find(t => !S.estado.agencia.departamentos.some(d => d.tipo === t.id));
      enviar('/api/v1/game/agency/departments', { tipo: campo('depNovo', livre?.id) }, { manterJanela: true, aoSucesso: 'Departamento aberto.' }).then(r => { if (r) { limparAg('depNovo'); pintar(); } });
    },
    salvarDescricao() {
      enviar('/api/v1/game/agency/update', { descricao: campo('descricaoNova', S.estado.agencia.descricao) }, { manterJanela: true, aoSucesso: 'Descrição salva.' }).then(r => { if (r) { limparAg('descricaoNova'); pintar(); } });
    },
    async sairAgencia() {
      const r = await enviar('/api/v1/game/agency/leave', {}, { manterJanela: true, aoSucesso: 'Você saiu da agência. O que você ganhou continua seu.' });
      if (r) { E.ag.confirmar = ''; E.ag.aba = 'mercado'; pintar(); }
    },
    async fecharAgencia() {
      const r = await enviar('/api/v1/game/agency/close', {}, { manterJanela: true, aoSucesso: res => `Agência fechada. ${num(res.sobra)} créditos voltaram para você.` });
      if (r) { E.ag.confirmar = ''; E.ag.aba = 'mercado'; pintar(); }
    },
    async publicarVaga() {
      const abaixo = cargosAbaixo();
      const r = await enviar('/api/v1/game/agency/jobs', {
        titulo: campo('titulo'), profissao: campo('profissaoVaga', eu().profissao),
        cargo: campo('cargoVaga', abaixo.some(c => c.id === 'junior') ? 'junior' : abaixo[abaixo.length - 1].id),
        salario: inteiro(campo('salarioVaga', 30)), nivelMinimo: inteiro(campo('nivelVaga', 1))
      }, { manterJanela: true, aoSucesso: 'Vaga publicada.' });
      if (r) { limparAg('titulo', 'profissaoVaga', 'cargoVaga', 'salarioVaga', 'nivelVaga', 'abrirVaga'); pintar(); }
    },
    fecharVaga(id) { enviar(`/api/v1/game/agency/jobs/${encodeURIComponent(id)}/close`, {}, { manterJanela: true, aoSucesso: 'Vaga fechada.' }); },
    proporCandidato(id) {
      const a = S.estado.agencia, c = a.candidaturas.find(x => x.id === id), v = c && a.vagas.find(x => x.id === c.vaga);
      if (!v) return;
      enviar('/api/v1/game/agency/offers', { jogador: c.jogador, cargo: v.cargo, salario: v.salario, vaga: v.id }, { manterJanela: true, aoSucesso: `Proposta enviada para ${c.nome}.` });
    },
    recusarCandidatura(id) { enviar(`/api/v1/game/agency/applications/${encodeURIComponent(id)}/reject`, {}, { manterJanela: true, aoSucesso: 'Candidatura recusada.' }); },
    propor(id) { E.ag.propondo = id || null; limparAg('cargoProposta', 'salarioProposta'); pintar(); },
    async enviarProposta(jogador) {
      const abaixo = cargosAbaixo(), nome = S.talentos?.lista?.find(x => x.id === jogador)?.nome || '';
      const r = await enviar('/api/v1/game/agency/offers', {
        jogador, cargo: campo('cargoProposta', abaixo.some(c => c.id === 'junior') ? 'junior' : abaixo[0].id), salario: inteiro(campo('salarioProposta', 30))
      }, { manterJanela: true, aoSucesso: `Proposta enviada para ${nome}. Falta só o aceite.` });
      if (r) { toques.propor(''); carregarTalentos(); }
    },
    cancelarOferta(id) { enviar(`/api/v1/game/agency/offers/${encodeURIComponent(id)}/cancel`, {}, { manterJanela: true, aoSucesso: 'Proposta cancelada.' }).then(r => { if (r) carregarTalentos(); }); },
    // Contratos coletivos
    aceitarContrato(oferta) { enviar(`/api/v1/game/agency/contracts/${encodeURIComponent(oferta)}/accept`, {}, { manterJanela: true, aoSucesso: 'Contrato aceito. Agora divida as etapas.' }); },
    pegarEtapa(k, b) { enviar(`/api/v1/game/contracts/${encodeURIComponent(k)}/assignments`, { etapa: b.dataset.cod, jogador: eu().id }, { manterJanela: true, aoSucesso: 'A etapa é sua. Comece quando quiser.' }); },
    darEtapa(k, b) {
      const e = b.dataset.cod, a = S.estado.agencia, jogador = campo(`dar:${k}:${e}`, b.dataset.padrao);
      enviar(`/api/v1/game/contracts/${encodeURIComponent(k)}/assignments`, { etapa: e, jogador }, { manterJanela: true, aoSucesso: `Etapa dada a ${a.membros.find(m => m.jogador === jogador)?.nome || 'quem faz'}.` });
    },
    terceirizar(k, b) {
      E.ag.terceirizando = k ? k + '|' + b.dataset.cod : null;
      limparAg('tercJogador', 'tercValor');
      pintar();
      if (!k) return;
      const prof = S.estado.agencia.contratos.find(x => x.id === k)?.etapas.find(x => x.codigo === b.dataset.cod)?.profissao;
      if (S.talentos?.profissao !== prof) { E.ag.filtroTalentos = prof; S.talentos = null; carregarTalentos(); }
    },
    async enviarTerceirizacao(k, b) {
      const jogador = campo('tercJogador', S.talentos?.lista?.[0]?.id), nome = S.talentos?.lista?.find(x => x.id === jogador)?.nome || '';
      const r = await enviar(`/api/v1/game/contracts/${encodeURIComponent(k)}/outsource`, { etapa: b.dataset.cod, jogador, valor: inteiro(campo('tercValor', valorSugerido(S.estado.agencia.contratos.find(x => x.id === k)))) }, { manterJanela: true, aoSucesso: `Convite enviado para ${nome}. O valor ficou reservado.` });
      if (r) { E.ag.terceirizando = null; limparAg('tercJogador', 'tercValor'); pintar(); }
    },
    largarEtapa(k, b) { enviar(`/api/v1/game/contracts/${encodeURIComponent(k)}/stages/${encodeURIComponent(b.dataset.cod)}/release`, {}, { manterJanela: true, aoSucesso: 'A etapa ficou livre.' }); },
    iniciarEtapa(k, b) { enviar(`/api/v1/game/contracts/${encodeURIComponent(k)}/stages/${encodeURIComponent(b.dataset.cod)}/start`, {}, { manterJanela: true, aoSucesso: res => `Mãos à obra! Fica pronta às ${horaFmt(res.termina)}.` }); },
    concluirEtapa(k, b) {
      enviar(`/api/v1/game/contracts/${encodeURIComponent(k)}/stages/${encodeURIComponent(b.dataset.cod)}/complete`, {}, {
        manterJanela: true, aoSucesso: res => `Etapa pronta: +${res.xp} XP${res.pago ? `, +${num(res.pago)} créditos` : ''}.${res.faltam ? '' : ' O contrato está pronto para entregar.'}`
      });
    },
    responderEtapa(k, b) {
      enviar(`/api/v1/game/contracts/${encodeURIComponent(k)}/stages/${encodeURIComponent(b.dataset.cod)}/respond`, { aceitar: b.dataset.resposta === 'sim' }, {
        manterJanela: true, aoSucesso: res => (res.aceitou ? 'Etapa aceita. Comece quando quiser.' : 'Convite recusado.')
      });
    },
    entregarContrato(k) {
      enviar(`/api/v1/game/contracts/${encodeURIComponent(k)}/deliver`, {}, {
        manterJanela: true, aoSucesso: res => `Entregue! +${num(res.pago)} créditos no caixa${res.multa ? ` (${Math.round(res.multa * 100)}% a menos pelo atraso)` : ''}, nota ${res.nota} de 5.`
      });
    },
    async desistirContrato(k) {
      const r = await enviar(`/api/v1/game/contracts/${encodeURIComponent(k)}/abandon`, {}, { manterJanela: true, aoSucesso: res => `Contrato largado. A agência perdeu ${res.perda} de reputação.` });
      if (r) { E.ag.confirmar = ''; pintar(); }
    },
    async depositar() {
      const valor = inteiro(campo('valor'));
      if (!(valor > 0)) return avisar('Diga quanto depositar.');
      const r = await enviar('/api/v1/game/agency/deposit', { valor }, { manterJanela: true, aoSucesso: `${num(valor)} créditos foram para o caixa.` });
      if (r) { limparAg('valor'); pintar(); }
    },
    amigos() {
      E.amigos = !E.amigos;
      if (E.amigos && innerWidth <= 700) E.janela = null;
      pintar();
      if (!E.amigos) $('.aba')?.focus({ preventScroll: true });
    },
    abrir(v) { E.janela === v ? fechar() : abrir(v); },
    fechar,
    jogar(v) { jogadas[v]?.(); },
    entrarLocal() {
      const nome = $('#nome-local')?.value?.trim() || 'Você';
      E.nomeLocal = nome;
      autenticarLocal(nome);
    },
    tentar() { carregar(); },
    provador() { abrirProvador(); },
    tela() {
      if (E.telaFora) return contar('tela');
      (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => avisar('Este navegador não deixou abrir em tela cheia.'));
    }
  };

  $('.cena').addEventListener('pointermove', e => {
    if (!E.colocar || !S.estado) return;
    const g = telaParaGrade(e.clientX, e.clientY);
    if (!g) return;
    const prev = E.colocar.hover;
    if (!prev || prev[0] !== g[0] || prev[1] !== g[1]) {
      E.colocar.hover = g;
      pintaCena();
    }
  });

  document.addEventListener('click', e => {
    if (E.colocar && e.target.closest('.cena') && !e.target.closest('.janela,.ferramentas,.atalhos')) {
      const g = telaParaGrade(e.clientX, e.clientY);
      if (g) {
        const postos = S.estado.itens.filter(i => i.x !== null && i.id !== E.colocar.id);
        if (!G.cabe(cfg(), eu().estagio, postos, { item: E.colocar.item, x: g[0], y: g[1], giro: E.colocar.giro })) {
          avisar('Não cabe nesse espaço.');
          return;
        }
        const colocado = E.colocar;
        E.colocar = null;
        enviar('/api/v1/game/office/items/place', { id: colocado.id, x: g[0], y: g[1], giro: colocado.giro }, {
          aoSucesso: 'Móvel posicionado na sala!'
        });
      }
      return;
    }
    const b = e.target.closest('button,g[data-mesa],g[data-item-acao]');
    if (!b && e.target.closest('.cena')) return E.janela ? fechar() : E.amigos ? toques.amigos() : undefined;
    if (!b || b.disabled) return;
    for (const [chave, valor] of Object.entries(b.dataset)) {
      if (Object.hasOwn(toques, chave)) return toques[chave](valor, b);
    }
  });

  document.addEventListener('input', e => {
    if (e.target.id === 'nome-local') E.nomeLocal = e.target.value;
    if (e.target.dataset?.campo === 'recado') {
      E.textoRecado = e.target.value;
      const n = $('[data-contador]'), b = $('[data-enviar-recado]');
      if (n) n.textContent = `${E.textoRecado.length}/${cfg().recados.maxLetras}`;
      if (b) b.disabled = !E.textoRecado.trim();
    }
  });

  // Formulários da agência: guarda o que foi digitado. Escolhas (caixa de marcar, lista) repintam a janela.
  function guardaAg(e) {
    const chave = e.target.dataset?.ag;
    if (!chave) return;
    E.ag[chave] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    if (e.type === 'change' && (e.target.type === 'checkbox' || e.target.tagName === 'SELECT')) {
      pintar();
      if (chave === 'filtroTalentos') carregarTalentos();
    }
  }
  document.addEventListener('input', guardaAg);
  document.addEventListener('change', guardaAg);
  document.addEventListener('toggle', e => { const k = e.target.dataset?.agDetalhe; if (k) E.ag[k] = e.target.open; }, true);

  document.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('g[data-mesa],g[data-item-acao]')) {
      e.preventDefault(); e.target.focus(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }
    if (e.key === 'Enter' && e.target.id === 'nome-local') {
      e.preventDefault(); toques.entrarLocal();
    }
    if (E.colocar && (e.key === 'r' || e.key === 'R')) { e.preventDefault(); toques.girar(); }
    if (e.key === 'Escape') {
      if (E.colocar) toques.cancelarColocar();
      else if (E.janela) fechar();
      else if (E.amigos) toques.amigos();
      else if (E.uso !== 'ver') toques.usar('ver');
    }
  });

  /* ---------- começo ---------- */
  usarTema(new URLSearchParams(location.search).get('tema'));
  palco($('.cena'), agora, pintar, n => { E.perto = n; por('placa', placa()); encaixaPlaca(); });
  addEventListener('resize', encaixaPlaca);
  document.fonts?.ready.then(encaixaPlaca);
  seta(FERRAMENTAS.ver.icone).then(u => $('.cena').style.setProperty('--seta', `url(${u}) 0 0, pointer`));
  if (dentro) {
    contar('GAME_READY');
    contarAltura();
    addEventListener('resize', contarAltura);
  }
  carregar();
})(globalThis);
