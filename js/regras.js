// Regras de "A agência". Funções puras: recebem o estado e a hora, devolvem o resultado.
// Na rede de verdade quem calcula é o servidor; aqui roda na página, só para a prévia.
(function (root) {
  const HORA = 3600e3;
  const ETAPAS = ['Briefing', 'Criação', 'Revisão', 'Aprovação'];
  // entregas > 1 é contrato recorrente: depois da primeira, volta para a Criação.
  const JOBS = [
    { id: 'post', nome: 'Post para rede social', horas: 1, custo: 40, pecas: 12, valor: 8, nivel: 1, xp: 6, entregas: 1 },
    { id: 'reels', nome: 'Roteiro de reels', horas: 3, custo: 110, pecas: 14, valor: 19, nivel: 1, xp: 12, entregas: 1 },
    { id: 'news', nome: 'Newsletter', horas: 6, custo: 200, pecas: 16, valor: 30, nivel: 2, xp: 20, entregas: 1 },
    { id: 'lp', nome: 'Landing page', horas: 10, custo: 330, pecas: 18, valor: 46, nivel: 3, xp: 30, entregas: 1 },
    { id: 'trafego', nome: 'Gestão de tráfego', horas: 16, custo: 950, pecas: 16, valor: 50, nivel: 5, xp: 36, entregas: 3 },
    { id: 'video', nome: 'Vídeo institucional', horas: 24, custo: 820, pecas: 20, valor: 102, nivel: 7, xp: 55, entregas: 1 },
    { id: 'marca', nome: 'Identidade de marca', horas: 36, custo: 1300, pecas: 24, valor: 134, nivel: 9, xp: 80, entregas: 1 },
    { id: 'lancamento', nome: 'Lançamento completo', horas: 48, custo: 2900, pecas: 22, valor: 84, nivel: 12, xp: 95, entregas: 4 }
  ];
  const PROBLEMAS = {
    cafe: { nome: 'Acabou o café', acao: 'Passar um café', perda: 0.08 },
    refacao: { nome: 'Cliente pediu refação', acao: 'Resolver a refação', perda: 0.1 },
    reuniao: { nome: 'Reunião que podia ser um e-mail', acao: 'Cancelar a reunião', perda: 0.06 }
  };
  const GARANTIDO = 0.6;      // o dono nunca entrega menos que isso do job
  const MULTA = 0.5;          // do valor da peça que a pessoa tentou pegar
  const nivelDe = xp => 1 + Math.floor(Math.sqrt(xp / 25));
  const xpDoNivel = nivel => 25 * (nivel - 1) ** 2;
  const job = id => JOBS.find(item => item.id === id);

  // sorteio(): número de 0 a 1. O servidor sorteia uma vez, ao aceitar o job, e guarda.
  function aceitar(agencia, mesaId, jobId, agora, sorteio) {
    const tipo = job(jobId), mesa = agencia.mesas[mesaId];
    if (!tipo || !mesa) return { erro: 'Este job não existe.' };
    if (mesa.job) return { erro: 'Esta mesa já está ocupada.' };
    if (nivelDe(agencia.xp) < tipo.nivel) return { erro: `Este job abre no nível ${tipo.nivel}.` };
    if (agencia.verba < tipo.custo) return { erro: 'A verba não cobre este job.' };
    agencia.verba -= tipo.custo;
    agencia.mesas[mesaId] = { job: jobId, inicio: agora, dura: tipo.horas * HORA, entrega: 1, levadas: {}, adiantou: {}, problemas: sortear(agora, tipo.horas * HORA, sorteio) };
    return { ok: true };
  }
  function sortear(inicio, dura, sorteio) {
    const tipos = Object.keys(PROBLEMAS), quantos = sorteio() < 0.55 ? 1 : 2;
    return Array.from({ length: quantos }, (_, i) => ({
      tipo: tipos[Math.floor(sorteio() * tipos.length) % tipos.length],
      em: inicio + dura * (0.2 + 0.35 * i + 0.25 * sorteio()), resolvido: false
    }));
  }
  function situacao(mesa, agora) {
    if (!mesa || !mesa.job) return { fase: 'livre' };
    const andou = Math.min(1, Math.max(0, (agora - mesa.inicio) / mesa.dura));
    const problema = mesa.problemas.find(item => !item.resolvido && item.em <= agora);
    if (andou >= 1) return { fase: 'pronto', andou: 1, problema: null, falta: 0 };
    return { fase: 'fazendo', andou, etapa: ETAPAS[Math.min(3, Math.floor(andou * 4))], problema, falta: mesa.dura - (agora - mesa.inicio) };
  }
  // Peças que sobraram para o dono: perdas por descuido e peças levadas, com piso garantido.
  function rende(mesa, agora) {
    const tipo = job(mesa.job), piso = Math.ceil(tipo.pecas * GARANTIDO);
    const perda = mesa.problemas.filter(item => !item.resolvido && item.em <= agora).reduce((soma, item) => soma + PROBLEMAS[item.tipo].perda, 0);
    const produzidas = Math.max(piso, Math.round(tipo.pecas * (1 - perda)));
    const levadas = Object.values(mesa.levadas).reduce((a, b) => a + b, 0);
    return { pecas: Math.max(piso, produzidas - levadas), livres: Math.max(0, produzidas - levadas - piso), piso };
  }
  function resolver(agencia, mesaId, agora) {
    const atual = situacao(agencia.mesas[mesaId], agora);
    if (!atual.problema) return { erro: 'Não há nada para resolver aqui.' };
    atual.problema.resolvido = true;
    return { ok: true, tipo: atual.problema.tipo };
  }
  // Uma vez por etapa, como o adubo do jogo original: corta um quarto do tempo total, no máximo 2 horas.
  function adiantar(agencia, mesaId, agora) {
    const mesa = agencia.mesas[mesaId], atual = situacao(mesa, agora);
    if (atual.fase !== 'fazendo') return { erro: 'Só dá para adiantar um job em andamento.' };
    if (mesa.adiantou[atual.etapa]) return { erro: 'Esta etapa já foi adiantada.' };
    const custo = Math.max(10, Math.round(job(mesa.job).custo * 0.15));
    if (agencia.verba < custo) return { erro: 'A verba não cobre o adiantamento.' };
    agencia.verba -= custo; mesa.adiantou[atual.etapa] = true;
    mesa.inicio -= Math.min(mesa.dura / 4, 2 * HORA, atual.falta);
    return { ok: true, custo };
  }
  function entregar(agencia, mesaId, agora, sorteio) {
    const mesa = agencia.mesas[mesaId];
    if (situacao(mesa, agora).fase !== 'pronto') return { erro: 'O job ainda não está pronto.' };
    const tipo = job(mesa.job), { pecas } = rende(mesa, agora), ganho = pecas * tipo.valor, antes = nivelDe(agencia.xp);
    agencia.verba += ganho; agencia.xp += tipo.xp;
    if (mesa.entrega < tipo.entregas) {
      const dura = tipo.horas * HORA / 2;
      Object.assign(mesa, { inicio: agora, dura, entrega: mesa.entrega + 1, levadas: {}, adiantou: {}, problemas: sortear(agora, dura, sorteio) });
    } else agencia.mesas[mesaId] = { job: null };
    return { ok: true, pecas, ganho, subiu: nivelDe(agencia.xp) > antes };
  }
  // Uma peça por pessoa em cada entrega, só do que passa do garantido. O cachorro pode flagrar.
  function pegar(alvo, mesaId, visitante, agora, sorteio) {
    const mesa = alvo.mesas[mesaId];
    if (situacao(mesa, agora).fase !== 'pronto') return { erro: 'Só dá para pegar peça de job pronto.' };
    if (mesa.levadas[visitante.id]) return { erro: 'Você já pegou uma peça deste job.' };
    if (!rende(mesa, agora).livres) return { erro: 'O que sobrou é do dono. Passe outra hora.' };
    const tipo = job(mesa.job);
    if (alvo.cao && alvo.cao.ate > agora && sorteio() < alvo.cao.chance) {
      const multa = Math.min(visitante.agencia.verba, Math.round(tipo.valor * MULTA));
      visitante.agencia.verba -= multa; alvo.verba += multa;
      return { flagrado: true, multa };
    }
    mesa.levadas[visitante.id] = 1; visitante.agencia.verba += tipo.valor; visitante.agencia.xp += 1;
    return { ok: true, ganho: tipo.valor };
  }
  function ajudar(alvo, mesaId, visitante, agora) {
    const feito = resolver(alvo, mesaId, agora);
    if (feito.erro) return feito;
    visitante.agencia.xp += 2; visitante.agencia.verba += 5;
    return feito;
  }
  root.Agencia = { HORA, ETAPAS, JOBS, PROBLEMAS, GARANTIDO, job, nivelDe, xpDoNivel, aceitar, situacao, rende, resolver, adiantar, entregar, pegar, ajudar };
})(typeof globalThis !== 'undefined' ? globalThis : this);
