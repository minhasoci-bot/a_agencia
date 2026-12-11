// Regras de "A agência". Funções puras: recebem a configuração (config/jogo.json), o estado e a hora, e devolvem o
// resultado. Quem decide é o servidor; a página usa as mesmas contas só para mostrar a previsão.
(function (root) {
  const MIN = 60e3, HORA = 60 * MIN;
  const ETAPAS = ['Briefing', 'Criação', 'Revisão', 'Aprovação'];
  const entre = (v, a, b) => Math.max(a, Math.min(b, v));
  const inteiro = v => Math.round(v + 1e-9); // 31,4999999 é 31,5

  /* ---------- catálogo ---------- */
  const tarefa = (cfg, id) => cfg.profissoes.flatMap(p => p.tarefas).find(t => t.id === id);
  const profissaoDa = (cfg, id) => cfg.profissoes.find(p => p.tarefas.some(t => t.id === id));
  const item = (cfg, id) => cfg.itens.find(i => i.id === id);
  const estagio = (cfg, n) => cfg.estagios[n - 1];

  /* ---------- nível e energia ---------- */
  const nivelDe = (cfg, xp) => 1 + Math.floor(Math.sqrt(xp / cfg.nivel.divisor));
  const xpDoNivel = (cfg, nivel) => cfg.nivel.divisor * (nivel - 1) ** 2;
  // em: até quando a energia já foi contada. Os minutos que sobram ficam para a próxima conta.
  function energia(cfg, { valor, em }, agora) {
    const { maxima, ganho, cadaMinutos } = cfg.energia, voltas = Math.max(0, Math.floor((agora - em) / (cadaMinutos * MIN))), novo = valor + voltas * ganho;
    return novo >= maxima ? { valor: maxima, em: agora } : { valor: novo, em: em + voltas * cadaMinutos * MIN };
  }
  const gastoDeEnergia = (cfg, t) => cfg.energia.faixas.find(([ate]) => ate === null || t.minutos <= ate)[1];

  /* ---------- preparo ---------- */
  // ids: os itens que contam, os equipamentos e os móveis que estão na sala.
  function bonus(cfg, ids) {
    const soma = chave => ids.reduce((s, id) => s + (item(cfg, id)?.efeito?.[chave] ?? 0), 0);
    return { rapidez: Math.min(cfg.tetos.rapidez, soma('rapidez')), xp: Math.min(cfg.tetos.xp, soma('xp')), qualidade: Math.min(cfg.qualidade.tetoItens, soma('qualidade')) };
  }
  const abordagem = (cfg, id) => cfg.abordagens.find(a => a.id === id);
  const duracao = (cfg, t, qual, { rapidez = 0 }) => inteiro(t.minutos * MIN * abordagem(cfg, qual).tempo * (1 - rapidez));
  // Por que esta pessoa não pode aceitar esta tarefa, ou null se pode.
  function impede(cfg, t, p) {
    if (!t.id.startsWith(p.profissao + '-')) return { codigo: 'OUTRA_PROFISSAO', mensagem: 'Esta tarefa é de outra profissão.' };
    if (p.nivel < t.nivel) return { codigo: 'NIVEL_BAIXO', mensagem: `Abre no nível ${t.nivel}.` };
    if (t.pede && !p.itens.includes(t.pede)) return { codigo: 'FALTA_ITEM', mensagem: `Precisa de ${item(cfg, t.pede).nome.toLowerCase()} na sala.` };
    if (p.creditos < t.custo) return { codigo: 'SEM_CREDITOS', mensagem: 'Faltam créditos.' };
    if (p.energia < gastoDeEnergia(cfg, t)) return { codigo: 'SEM_ENERGIA', mensagem: 'Falta energia.' };
    return null;
  }

  /* ---------- produção ---------- */
  function sortearProblemas(cfg, inicio, dura, sorteio) {
    const tipos = Object.keys(cfg.problemas.tipos), minutos = dura / MIN;
    const quantos = minutos <= cfg.problemas.semAteMinutos ? 0 : minutos <= cfg.problemas.umAteMinutos || sorteio() < 0.55 ? 1 : 2;
    return Array.from({ length: quantos }, (_, i) => ({ tipo: tipos[Math.floor(sorteio() * tipos.length)], em: Math.round(inicio + dura * (0.2 + 0.35 * i + 0.25 * sorteio())), resolvido: false }));
  }
  const pendentes = (mesa, agora) => mesa.problemas.filter(p => !p.resolvido && p.em <= agora);
  function situacao(mesa, agora) {
    if (!mesa) return { fase: 'livre' };
    const andou = entre((agora - mesa.inicio) / mesa.dura, 0, 1);
    if (andou >= 1) return { fase: 'pronto', andou: 1, problema: null, falta: 0 };
    return { fase: 'fazendo', andou, etapa: ETAPAS[Math.min(3, Math.floor(andou * 4))], problema: pendentes(mesa, agora)[0] ?? null, falta: mesa.dura - (agora - mesa.inicio) };
  }
  // Quanto tempo um adiantamento corta agora.
  const adianta = (cfg, mesa, agora) => Math.min(mesa.dura * cfg.adiantar.corte, cfg.adiantar.horas * HORA, situacao(mesa, agora).falta);
  const precoDeAdiantar = (cfg, t) => Math.max(cfg.adiantar.minimo, inteiro(t.recompensa * cfg.adiantar.parte));

  /* ---------- resultado ---------- */
  // nivel: o da profissão. itens: o bônus dos itens. perdas: dos problemas sem cuidado. sorte: de 0 a 1.
  function qualidade(cfg, { nivel, itens, abordagem: qual, perdas, sorte }) {
    const q = cfg.qualidade;
    return entre(inteiro(q.base + Math.min(q.tetoNivel, (nivel - 1) * q.porNivel) + Math.min(q.tetoItens, itens) + abordagem(cfg, qual).qualidade - perdas + (sorte * 2 - 1) * q.sorte), 0, 100);
  }
  const perdas = (cfg, mesa, agora) => pendentes(mesa, Math.min(agora, mesa.inicio + mesa.dura)).reduce((s, p) => s + cfg.problemas.tipos[p.tipo].perda, 0);
  function recompensa(cfg, t, nota, { xp = 0 }) {
    const { minimo, maximo } = cfg.recompensa, q = cfg.qualidade;
    return { creditos: inteiro(t.recompensa * (minimo + (maximo - minimo) * nota / 100)), xp: inteiro(t.xp * (1 + xp)), reputacao: nota < q.boa ? 0 : t.reputacao + (nota >= q.otima ? 1 : 0) };
  }

  /* ---------- a sala, em quadrados do piso ---------- */
  const area = (cfg, { item: id, x, y, giro }) => { const [l, p] = item(cfg, id).tamanho; return giro ? [x, y, p, l] : [x, y, l, p]; };
  const bate = ([x, y, l, p], [X, Y, L, P]) => x < X + L && X < x + l && y < Y + P && Y < y + p;
  const ocupadas = (cfg, n) => [cfg.sala.porta, ...estagio(cfg, n).fixos, ...cfg.sala.estacoes.slice(0, estagio(cfg, n).estacoes)];
  function cabe(cfg, n, postos, novo) {
    if (!item(cfg, novo.item)?.tamanho || !Number.isInteger(novo.x) || !Number.isInteger(novo.y)) return false;
    const a = area(cfg, novo), [x, y, l, p] = a;
    return x >= 0 && y >= 0 && x + l <= cfg.sala.colunas && y + p <= cfg.sala.linhas && ![...ocupadas(cfg, n), ...postos.map(q => area(cfg, q))].some(b => bate(a, b));
  }

  // O piso em quadrados: 1 onde há porta, estação ou móvel. postos: os móveis colocados no chão.
  function ocupacao(cfg, n, postos) {
    const { colunas: C, linhas: L } = cfg.sala, g = new Uint8Array(C * L);
    for (const [x, y, l, p] of [...ocupadas(cfg, n), ...postos.filter(q => item(cfg, q.item)?.tamanho && Number.isInteger(q.x)).map(q => area(cfg, q))])
      for (let j = Math.max(0, y); j < Math.min(L, y + p); j++) for (let i = Math.max(0, x); i < Math.min(C, x + l); i++) g[j * C + i] = 1;
    return g;
  }

  root.Agencia = { MIN, HORA, ETAPAS, tarefa, profissaoDa, item, estagio, nivelDe, xpDoNivel, energia, gastoDeEnergia, bonus, abordagem, duracao, impede, sortearProblemas, situacao, adianta, precoDeAdiantar, qualidade, perdas, recompensa, area, cabe, ocupacao };
})(globalThis);
