// Perfil, profissão, XP e energia.
import { randomUUID } from 'node:crypto';
import { R, exige, perfilDe, registrar } from './base.mjs';
import { abrirCarteira, lancar } from './carteira.mjs';
import { emAndamento } from './tarefas.mjs';

export function criarPerfil(c, hospede, nome) {
  c.id = randomUUID();
  c.banco.prepare('insert into game_profiles (id, host_user_id, display_name_snapshot, energy, energy_updated_at, created_at) values (?, ?, ?, ?, ?, ?)').run(c.id, hospede, nome, c.cfg.inicio.energia, c.agora, c.agora);
  abrirCarteira(c);
  lancar(c, c.cfg.inicio.creditos, 'welcome', 'Para começar', c.id);
  registrar(c, 'player.created');
}
export const energia = c => { const p = perfilDe(c); return R.energia(c.cfg, { valor: p.energy, em: p.energy_updated_at }, c.agora); };
export function mudarEnergia(c, quanto) {
  const e = energia(c), novo = Math.min(c.cfg.energia.maxima, e.valor + quanto);
  exige(novo >= 0, 'SEM_ENERGIA', 'Falta energia.');
  c.banco.prepare('update game_profiles set energy = ?, energy_updated_at = ? where id = ?').run(novo, e.em, c.id);
}
export const trilhas = c => Object.fromEntries(c.banco.prepare('select track_code, xp from game_player_progression where player_id = ?').all(c.id).map(t => [t.track_code, t.xp]));
// Soma XP e reputação e devolve o nível novo, se subiu. trilha: a profissão que aprendeu, se foi trabalho.
export function ganhar(c, { xp, reputacao = 0, trilha }) {
  const antes = R.nivelDe(c.cfg, perfilDe(c).general_xp);
  c.banco.prepare('update game_profiles set general_xp = general_xp + ?, reputation = reputation + ? where id = ?').run(xp, reputacao, c.id);
  if (trilha) c.banco.prepare('insert into game_player_progression (player_id, track_code, xp) values (?, ?, ?) on conflict (player_id, track_code) do update set xp = game_player_progression.xp + excluded.xp').run(c.id, trilha, xp);
  const depois = R.nivelDe(c.cfg, perfilDe(c).general_xp);
  if (depois > antes) registrar(c, 'player.level_up', `Você chegou ao nível ${depois}.`, { nivel: depois });
  return depois > antes ? depois : null;
}

export const comandos = {
  profissao(c, { profissao }) {
    const nova = c.cfg.profissoes.find(p => p.id === profissao), atual = perfilDe(c).primary_profession;
    exige(nova, 'PROFISSAO_INVALIDA', 'Esta profissão não existe.', 400);
    exige(atual !== profissao, 'MESMA_PROFISSAO', 'Esta já é a sua profissão.');
    if (atual) {
      exige(!emAndamento(c).length, 'TAREFA_EM_ANDAMENTO', 'Entregue as tarefas em andamento antes de trocar.');
      lancar(c, -c.cfg.troca.custo, 'profession_change', `Mudança para ${nova.nome}`);
    }
    c.banco.prepare('update game_profiles set primary_profession = ? where id = ?').run(profissao, c.id);
    registrar(c, 'player.profession_selected', `Agora você trabalha como ${nova.nome}.`, { profissao });
  },
  // Só no jogo local, para testar sem esperar.
  avancar(c) { c.banco.prepare('update game_profiles set dev_offset_ms = dev_offset_ms + ? where id = ?').run(R.HORA, c.id); }
};
