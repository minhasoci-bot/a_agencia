// Aceitar, cuidar e entregar tarefas. O tempo é sempre o do servidor.
import { randomUUID } from 'node:crypto';
import { R, exige, perfilDe, registrar } from './base.mjs';
import { lancar, saldo } from './carteira.mjs';
import { energia, ganhar, mudarEnergia, trilhas } from './carreira.mjs';
import { idsQueContam } from './escritorio.mjs';

const ler = r => ({ id: r.id, tarefa: r.catalog_task_id, posto: r.desk, abordagem: r.approach, inicio: r.started_at, dura: r.duration_ms, ...JSON.parse(r.result) });
export const emAndamento = (c, quem = c.id) => c.banco.prepare(`select * from game_task_instances where player_id = ? and status = 'in_progress'`).all(quem).map(ler);
// As mesas para mostrar, de quem joga ou de um vizinho. O problema que ainda vai acontecer fica em segredo.
export function mesas(c, quem = c.id) {
  const nivel = c.banco.prepare('select office_level from game_profiles where id = ?').get(quem).office_level;
  const lista = Array(R.estagio(c.cfg, nivel).estacoes).fill(null);
  for (const { posto, ...m } of emAndamento(c, quem)) lista[posto] = { ...m, problemas: m.problemas.filter(p => p.em <= c.agora) };
  return lista;
}
// A tarefa em andamento numa mesa de alguém, com os problemas todos (para o servidor decidir).
export function naMesa(c, quem, mesa) {
  const r = c.banco.prepare(`select * from game_task_instances where player_id = ? and desk = ? and status = 'in_progress'`).get(quem, mesa);
  return r ? ler(r) : null;
}
function minha(c, id) {
  const r = c.banco.prepare('select * from game_task_instances where id = ? and player_id = ?').get(String(id), c.id);
  exige(r, 'NAO_ENCONTRADO', 'Esta tarefa não existe.', 404);
  exige(r.status === 'in_progress', 'JA_ENTREGUE', 'Esta tarefa já foi entregue.');
  return ler(r);
}
export const guardar = (c, m) => c.banco.prepare('update game_task_instances set started_at = ?, result = ? where id = ?').run(Math.round(m.inicio), JSON.stringify({ problemas: m.problemas, adiantou: m.adiantou }), m.id);

export const comandos = {
  aceitar(c, { tarefa: qual, mesa, abordagem }) {
    const t = R.tarefa(c.cfg, qual), p = perfilDe(c), contam = idsQueContam(c);
    exige(t, 'TAREFA_INVALIDA', 'Esta tarefa não existe.', 400);
    exige(R.abordagem(c.cfg, abordagem), 'ABORDAGEM_INVALIDA', 'Escolha como fazer a tarefa.', 400);
    exige(Number.isInteger(mesa) && mesa >= 0 && mesa < R.estagio(c.cfg, p.office_level).estacoes, 'MESA_INVALIDA', 'Esta mesa não existe.', 400);
    exige(!emAndamento(c).some(m => m.posto === mesa), 'MESA_OCUPADA', 'Esta mesa já está ocupada.');
    const nao = R.impede(c.cfg, t, { profissao: p.primary_profession, nivel: R.nivelDe(c.cfg, p.general_xp), creditos: saldo(c), energia: energia(c).valor, itens: contam });
    exige(!nao, nao?.codigo, nao?.mensagem);
    const id = randomUUID(), dura = R.duracao(c.cfg, t, abordagem, R.bonus(c.cfg, contam));
    lancar(c, -t.custo, 'task.accepted', t.nome, id);
    mudarEnergia(c, -R.gastoDeEnergia(c.cfg, t));
    c.banco.prepare('insert into game_task_instances (id, catalog_task_id, player_id, desk, approach, started_at, duration_ms, result, created_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(id, t.id, c.id, mesa, abordagem, c.agora, dura, JSON.stringify({ problemas: R.sortearProblemas(c.cfg, c.agora, dura, c.sorteio), adiantou: {} }), c.agora);
    registrar(c, 'task.accepted', null, { tarefa: t.id });
    return { id };
  },
  resolver(c, { id }) {
    const m = minha(c, id), { problema } = R.situacao(m, c.agora);
    exige(problema, 'SEM_PROBLEMA', 'Não há nada para resolver aqui.');
    problema.resolvido = true; guardar(c, m);
    registrar(c, 'task.problem_solved', null, { tipo: problema.tipo });
    return { tipo: problema.tipo };
  },
  adiantar(c, { id }) {
    const m = minha(c, id), s = R.situacao(m, c.agora), t = R.tarefa(c.cfg, m.tarefa);
    exige(s.fase === 'fazendo', 'SEM_ANDAMENTO', 'Só dá para adiantar uma tarefa em andamento.');
    exige(!m.adiantou[s.etapa], 'JA_ADIANTADA', 'Esta etapa já foi adiantada.');
    lancar(c, -R.precoDeAdiantar(c.cfg, t), 'task.sped_up', `Adiantar ${t.nome}`);
    m.inicio -= R.adianta(c.cfg, m, c.agora); m.adiantou[s.etapa] = true; guardar(c, m);
    registrar(c, 'task.sped_up', null, { tarefa: t.id });
  },
  entregar(c, { id }) {
    const m = minha(c, id), t = R.tarefa(c.cfg, m.tarefa), trilha = R.profissaoDa(c.cfg, m.tarefa).id, bonus = R.bonus(c.cfg, idsQueContam(c));
    exige(R.situacao(m, c.agora).fase === 'pronto', 'AINDA_NAO', 'A tarefa ainda não está pronta.');
    const qualidade = R.qualidade(c.cfg, { nivel: R.nivelDe(c.cfg, trilhas(c)[trilha] ?? 0), itens: bonus.qualidade, abordagem: m.abordagem, perdas: R.perdas(c.cfg, m, c.agora), sorte: c.sorteio() });
    const r = R.recompensa(c.cfg, t, qualidade, bonus);
    c.banco.prepare(`update game_task_instances set status = 'claimed', claimed_at = ?, quality_score = ? where id = ?`).run(c.agora, qualidade, m.id);
    lancar(c, r.creditos, 'task.claimed', t.nome, m.id);
    registrar(c, 'task.claimed', `Você entregou ${t.nome} com qualidade ${qualidade} e recebeu ${r.creditos} créditos.`, { tarefa: t.id, qualidade, ...r });
    return { tarefa: t.id, qualidade, ...r, subiu: ganhar(c, { ...r, trilha }) };
  }
};
