// Conquistas: marcos contados no diário do servidor (config.conquistas). Cada uma sai uma vez e paga uma vez.
import { avisar, registrar } from './base.mjs';
import { lancar } from './carteira.mjs';

export const minhas = c => c.banco.prepare('select achievement_code id, unlocked_at em from game_player_achievements where player_id = ? order by unlocked_at, achievement_code').all(c.id).map(x => ({ ...x }));

// Olha o que mudou depois de uma jogada. Devolve os nomes das conquistas novas.
export function verificar(c) {
  const ja = new Set(minhas(c).map(x => x.id)), faltam = c.cfg.conquistas.filter(q => !ja.has(q.id));
  if (!faltam.length) return [];
  const tipos = [...new Set(faltam.map(q => q.conta))];
  const contas = Object.fromEntries(c.banco.prepare(`select type, count(*) n from game_audit_logs where player_id = ? and type in (${tipos.map(() => '?').join(',')}) group by type`).all(c.id, ...tipos).map(r => [r.type, r.n]));
  const novas = faltam.filter(q => (contas[q.conta] ?? 0) >= q.meta);
  for (const q of novas) {
    c.banco.prepare('insert into game_player_achievements (player_id, achievement_code, unlocked_at) values (?, ?, ?)').run(c.id, q.id, c.agora);
    lancar(c, q.creditos, 'achievement.unlocked', `Conquista: ${q.nome}`, q.id);
    registrar(c, 'achievement.unlocked', `Conquista: ${q.nome} (+${q.creditos} créditos).`, { conquista: q.id });
    avisar(c, c.id, 'achievement.unlocked', `Nova conquista: ${q.nome}.`, { conquista: q.id });
  }
  return novas.map(q => q.nome);
}
