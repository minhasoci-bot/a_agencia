// A partida no navegador: conversa com a API do servidor, mantém o HUD e controla o iframe.
(function (root) {
  const G = root.Agencia;
  const { rosto, icone, balao, capa, seta, palco, mostra, ondeFica, telaParaGrade, pinta: pintaCena, tempo } = root.Desenho;
  const $ = sel => document.querySelector(sel);
  const num = n => Number(n || 0).toLocaleString('pt-BR');
  const esc = texto => String(texto ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const novaChave = () => (root.crypto?.randomUUID ? root.crypto.randomUUID() : Math.random().toString(36).slice(2) + '-' + Date.now());
  const horaFmt = ms => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  const S = { carregando: true, erro: null, semSessao: false, local: true, cfg: null, estado: null, delta: 0, ranking: null };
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
    denuncia: null
  };

  const agora = () => Date.now() + S.delta;
  const cfg = () => S.cfg;
  const eu = () => S.estado?.jogador;
  const casa = () => (E.visita ? S.estado?.vizinhos?.find(v => v.id === E.visita) : { ...S.estado.jogador, mesas: S.estado.mesas, itens: S.estado.itens });
  const quantas = () => (E.visita ? casa()?.mesas.length || 0 : S.estado?.mesas.length || 0);
  const energiaAtual = () => (eu() && cfg() ? G.energia(cfg(), eu().energia, agora()) : { valor: 0, em: 0 });
  const visitado = () => (E.visita ? casa() : null);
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
      } else {
        S.erro = err.mensagem || 'Erro ao carregar o jogo.';
      }
      pintar();
    }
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
      atalhoAvisos() +
      atalho('trofeu', 'data-abrir-ranking', 'Rankings') +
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
      return `<button data-visitar="${esc(v.id)}" aria-pressed="${E.visita === v.id}">${rosto(v.id)}<span>${esc(v.nome)}<br><span class="suave peq">nível ${G.nivelDe(cfg(), v.xp)} · ${esc(prof)}</span></span><span class="tem">${precisa ? `${icone('cafe')}<span class="oculto">precisa de ajuda</span>` : ''}</span></button>`;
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

  function janela() {
    if (S.semSessao) {
      if (!S.local && dentro) {
        return `<header><h2 id="titulo">A agência</h2></header><div class="corpo"><p>Conectando com sua conta do graao...</p><div class="botoes"><button class="botao chama" data-tentar>Tentar novamente</button></div></div>`;
      }
      return `<header><h2 id="titulo">Entrar em A agência</h2></header><div class="corpo"><p class="suave">Você começa como freelancer no quarto improvisado. Seu progresso fica salvo no servidor.</p><label class="peq" for="nome-local">Seu nome no escritório</label><input id="nome-local" class="campo" type="text" maxlength="40" value="${esc(E.nomeLocal)}"><div class="botoes"><button class="botao chama" data-entrar-local>Entrar no escritório</button></div></div>`;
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
      ranking: () => ['Rankings', conteudoRanking()]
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
    const selecao = foco && ativo.matches('input,textarea') ? [ativo.selectionStart, ativo.selectionEnd] : null;
    const rola = [...el.querySelectorAll('.corpo,.vizinhos')].map(x => x.scrollTop);
    el.innerHTML = html;
    el.querySelectorAll('.corpo,.vizinhos').forEach((x, i) => { x.scrollTop = rola[i] ?? 0; });
    if (foco) { const novo = $(foco); novo?.focus({ preventScroll: true }); if (selecao && novo?.setSelectionRange) novo.setSelectionRange(...selecao); }
  }

  const retrato = () => {
    if (!S.estado || !cfg()) return '';
    const en = energiaAtual().valor;
    return en + '|' + (casa()?.mesas || []).map(m => {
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
