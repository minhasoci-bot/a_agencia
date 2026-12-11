// Rankings. Nunca por saldo: reputação, domínio de uma profissão e colaboração recente.
// Só entra quem escolheu profissão e deixa o escritório aberto. Quem joga vê a própria posição mesmo fechado.
import { R, exige } from './base.mjs';

const TIPOS = {
  reputacao: { criterio: 'Reputação acumulada', valor: () => 'p.reputation' },
  profissao: { criterio: 'XP na profissão', valor: () => `coalesce((select t.xp from game_player_progression t where t.player_id = p.id and t.track_code = @profissao), 0)` },
  colaboracao: { criterio: 'Ajudas a outros escritórios', valor: () => `(select count(*) from game_social_interactions s where s.actor_player_id = p.id and s.interaction_type = 'help' and s.created_at >= @desde)` }
};

// O SQLite do Node recusa parâmetro que a consulta não usa.
const so = (sql, params) => Object.fromEntries(Object.entries(params).filter(([k]) => sql.includes('@' + k)));
const consulta = (c, metodo, sql, params) => c.banco.prepare(sql)[metodo](so(sql, params));

export function placar(c, { tipo = 'reputacao', profissao = null } = {}) {
  const def = TIPOS[tipo];
  exige(def, 'RANKING_INVALIDO', 'Este ranking não existe.', 400);
  if (tipo === 'profissao') exige(c.cfg.profissoes.some(p => p.id === profissao), 'PROFISSAO_INVALIDA', 'Esta profissão não existe.', 400);
  const dias = c.cfg.ranking.colaboracaoDias, desde = c.agora - dias * 24 * R.HORA;
  const params = { profissao: profissao ?? '', desde, eu: c.id, tamanho: c.cfg.ranking.tamanho };
  const base = `select p.id, p.display_name_snapshot nome, p.primary_profession profissao, p.general_xp xp, p.created_at, ${def.valor()} valor from game_profiles p where p.primary_profession is not null`;
  const lista = consulta(c, 'all', `select * from (${base} and p.public_office = 1) order by valor desc, created_at asc limit @tamanho`, params);
  const minha = consulta(c, 'get', `select valor from (${base}) where id = @eu`, params);
  const posicao = minha ? consulta(c, 'get', `select count(*) + 1 n from (${base} and p.public_office = 1 and p.id != @eu) where valor > @valor`, { ...params, valor: minha.valor }).n : null;
  const nivelDe = x => R.nivelDe(c.cfg, tipo === 'profissao' ? x.valor : x.xp);
  return {
    tipo, profissao, criterio: def.criterio, periodo: tipo === 'colaboracao' ? `últimos ${dias} dias` : 'desde o começo', atualizadoEm: c.agora,
    lista: lista.map((x, i) => ({ posicao: i + 1, id: x.id, nome: x.nome, profissao: x.profissao, nivel: nivelDe(x), valor: x.valor, eu: x.id === c.id })),
    minha: minha ? { posicao, valor: minha.valor } : null
  };
}
