// Os vizinhos e o que se faz entre escritórios: visitar, ajudar, deixar recado, bloquear e denunciar.
// Há dois tipos de vizinho. Os reais são outros jogadores. Os do bairro são fictícios (config.vizinhos), para o bairro
// nunca ficar vazio: o que fazem sai da hora, sempre igual.
import { randomUUID } from 'node:crypto';
import { R, exige, perfilDe, registrar, avisar, inicioDoDia } from './base.mjs';
import { lancar } from './carteira.mjs';
import { ganhar } from './carreira.mjs';
import { mesas, naMesa, guardar } from './tarefas.mjs';
import { itens } from './escritorio.mjs';

/* ---------- vizinhos do bairro (fictícios) ---------- */
const sorte = n => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const semente = texto => [...texto].reduce((s, l) => (s * 31 + l.charCodeAt(0)) % 9973, 7);
const FOLGA = 45 * R.MIN; // quanto o vizinho demora para entregar e começar de novo

// O que o vizinho v faz agora na mesa i. chave: muda a cada tarefa nova, para a ajuda só valer uma vez.
function mesaDe(c, v, i) {
  const t = R.tarefa(c.cfg, v.tarefas[i]), dura = t.minutos * R.MIN, ciclo = dura + FOLGA, s = semente(v.id + i);
  const desloca = Math.floor(sorte(s) * ciclo), volta = Math.floor((c.agora + desloca) / ciclo), inicio = volta * ciclo - desloca;
  const tipos = Object.keys(c.cfg.problemas.tipos), em = Math.round(inicio + dura * (0.2 + 0.3 * sorte(s + volta * 5.7))), chave = `help:${c.id}:${v.id}:${i}:${volta}`;
  const ajudado = () => c.banco.prepare('select 1 from game_social_interactions where idempotency_key = ?').get(chave);
  const tem = t.minutos > c.cfg.problemas.semAteMinutos && em <= c.agora && sorte(s + volta * 7.3) < 0.7 && !ajudado();
  const problemas = tem ? [{ tipo: tipos[Math.floor(sorte(s + volta * 3.1) * tipos.length)], em, resolvido: false }] : [];
  return { chave, mesa: { id: `${v.id}-${i}-${volta}`, tarefa: t.id, abordagem: 'equilibrada', inicio, dura, adiantou: {}, problemas } };
}
const doBairro = (c, id) => c.cfg.vizinhos.find(x => x.id === id);

/* ---------- vizinhos reais ---------- */
const bloqueio = (c, outro) => c.banco.prepare('select 1 from game_blocks where (player_id = ? and blocked_player_id = ?) or (player_id = ? and blocked_player_id = ?)').get(c.id, outro, outro, c.id);
// Outro jogador que dá para ver: existe, escolheu profissão, mostra o escritório e ninguém bloqueou ninguém.
function real(c, id) {
  const p = typeof id === 'string' && id !== c.id ? c.banco.prepare('select * from game_profiles where id = ?').get(id) : null;
  exige(p && p.primary_profession && p.public_office && !bloqueio(c, p.id), 'NAO_ENCONTRADO', 'Este escritório não está aberto para você.', 404);
  return p;
}
// Qualquer outro jogador, mesmo sem escritório aberto (para bloquear e denunciar).
function outroJogador(c, id) {
  const p = typeof id === 'string' && id !== c.id ? c.banco.prepare('select id, display_name_snapshot from game_profiles where id = ?').get(id) : null;
  exige(p, 'NAO_ENCONTRADO', 'Este jogador não existe.', 404);
  return p;
}
const meuNome = c => perfilDe(c).display_name_snapshot;

export function vizinhos(c) {
  // Primeiro quem fez alguma coisa há menos tempo.
  const reais = c.banco.prepare(`
    select p.* from game_profiles p
    where p.id != ? and p.primary_profession is not null and p.public_office = 1
      and not exists (select 1 from game_blocks b where (b.player_id = ? and b.blocked_player_id = p.id) or (b.player_id = p.id and b.blocked_player_id = ?))
    order by (select max(id) from game_audit_logs a where a.player_id = p.id) desc
    limit ?`).all(c.id, c.id, c.id, c.cfg.social.vizinhosReais);
  return [
    ...reais.map(p => ({
      id: p.id, nome: p.display_name_snapshot, profissao: p.primary_profession, xp: p.general_xp, reputacao: p.reputation, estagio: p.office_level, real: true,
      mesas: mesas(c, p.id), itens: itens(c, p.id).filter(i => i.x !== null || !R.item(c.cfg, i.item)?.tamanho) // o estoque não aparece
    })),
    ...c.cfg.vizinhos.map(v => ({
      id: v.id, nome: v.nome, profissao: v.profissao, xp: v.xp, estagio: v.estagio, real: false,
      mesas: v.tarefas.map((_, i) => mesaDe(c, v, i).mesa),
      itens: v.itens.map(([item, x, y, giro], i) => ({ id: `${v.id}-${i}`, item, x, y, giro }))
    }))
  ];
}

/* ---------- recados ---------- */
// Os recados que aparecem num escritório, do mais novo ao mais velho.
// Os recados de um escritório, para quem pode vê-lo.
export const recadosAbertos = (c, dono) => recadosDe(c, dono === c.id ? c.id : real(c, dono).id);
export function recadosDe(c, dono) {
  return c.banco.prepare(`
    select n.id, n.text texto, n.created_at em, n.author_player_id autor, a.display_name_snapshot nome from game_notes n join game_profiles a on a.id = n.author_player_id
    where n.office_player_id = ? and n.removed_at is null
      and not exists (select 1 from game_blocks b where b.player_id = ? and b.blocked_player_id = n.author_player_id)
    order by n.created_at desc, n.rowid desc limit ?`).all(dono, c.id, c.cfg.recados.mostrar)
    .map(n => ({ id: n.id, texto: n.texto, em: n.em, autor: { id: n.autor, nome: n.nome }, meu: n.autor === c.id, apaga: n.autor === c.id || dono === c.id }));
}
// Tira o que não é texto e junta os espaços.
const limpar = texto => String(texto ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e]/g, ' ').replace(/\s+/g, ' ').trim();

/* ---------- quanto já fez hoje ---------- */
const hoje = (c, tipo, alvo) => c.banco.prepare(`select count(*) n from game_social_interactions where actor_player_id = ? and interaction_type = ? and created_at >= ?${alvo ? ' and target = ?' : ''}`).get(c.id, tipo, inicioDoDia(c), ...(alvo ? [alvo] : [])).n;
const interagir = (c, alvo, tipo, chave) => c.banco.prepare('insert into game_social_interactions (actor_player_id, target, interaction_type, idempotency_key, created_at) values (?, ?, ?, ?, ?)').run(c.id, alvo, tipo, chave, c.agora);

export const comandos = {
  ajudar(c, { vizinho, mesa }) {
    exige(Number.isInteger(mesa) && mesa >= 0, 'NAO_ENCONTRADO', 'Esta mesa não existe.', 404);
    const v = doBairro(c, vizinho), alvo = v ? null : real(c, vizinho);
    exige(hoje(c, 'help') < c.cfg.ajuda.porDia, 'LIMITE_DO_DIA', 'Você já ajudou bastante hoje. Volte amanhã.');
    let chave, nome, problema;
    if (v) {
      exige(v.tarefas[mesa], 'NAO_ENCONTRADO', 'Esta mesa não existe.', 404);
      const m = mesaDe(c, v, mesa);
      problema = R.situacao(m.mesa, c.agora).problema;
      exige(problema, 'SEM_PROBLEMA', 'Não há nada para resolver aqui.');
      chave = m.chave; nome = v.nome;
    } else {
      exige(hoje(c, 'help', alvo.id) < c.cfg.ajuda.porVizinhoPorDia, 'LIMITE_DO_VIZINHO', `Você já ajudou ${alvo.display_name_snapshot} bastante hoje.`);
      const m = naMesa(c, alvo.id, mesa);
      problema = m && R.situacao(m, c.agora).problema;
      exige(problema, 'SEM_PROBLEMA', 'Não há nada para resolver aqui.');
      chave = `help:${c.id}:${m.id}:${m.problemas.indexOf(problema)}`; nome = alvo.display_name_snapshot;
      problema.resolvido = true; problema.ajudou = meuNome(c); guardar(c, m);
      const t = R.tarefa(c.cfg, m.tarefa), tipo = c.cfg.problemas.tipos[problema.tipo];
      avisar(c, alvo.id, 'social.help', `${meuNome(c)} resolveu "${tipo.nome}" na sua mesa ${mesa + 1} (${t.nome}).`, { de: c.id, mesa });
    }
    interagir(c, v ? v.id : alvo.id, 'help', chave);
    lancar(c, c.cfg.ajuda.creditos, 'social.help', `Ajuda a ${nome}`, chave);
    registrar(c, 'social.help', `Você ajudou ${nome}.`, { vizinho });
    return { vizinho: nome, xp: c.cfg.ajuda.xp, creditos: c.cfg.ajuda.creditos, subiu: ganhar(c, { xp: c.cfg.ajuda.xp }) };
  },

  // Uma visita por escritório por dia conta. As primeiras do dia dão um pouco de XP.
  visitar(c, { vizinho }) {
    const v = doBairro(c, vizinho), alvo = v ? null : real(c, vizinho), id = v ? v.id : alvo.id;
    const chave = `visit:${c.id}:${id}:${inicioDoDia(c)}`, recados = alvo ? recadosDe(c, alvo.id) : [];
    if (c.banco.prepare('select 1 from game_social_interactions where idempotency_key = ?').get(chave)) return { xp: 0, recados };
    const xp = hoje(c, 'visit') < c.cfg.visita.porDia ? c.cfg.visita.xp : 0;
    interagir(c, id, 'visit', chave);
    registrar(c, 'social.visit', null, { vizinho: id });
    if (alvo) avisar(c, alvo.id, 'social.visit', `${meuNome(c)} visitou seu escritório.`, { de: c.id });
    return { xp, recados, subiu: xp ? ganhar(c, { xp }) : null };
  },

  recado(c, { vizinho, texto }) {
    const alvo = real(c, vizinho), limpo = limpar(texto), max = c.cfg.recados.maxLetras;
    exige(limpo.length >= 1, 'RECADO_VAZIO', 'Escreva alguma coisa.', 400);
    exige(limpo.length <= max, 'RECADO_LONGO', `O recado pode ter até ${max} letras.`, 400);
    exige(hoje(c, 'note') < c.cfg.recados.porDia, 'LIMITE_DO_DIA', 'Você já deixou muitos recados hoje.');
    exige(hoje(c, 'note', alvo.id) < c.cfg.recados.porVizinhoPorDia, 'LIMITE_DO_VIZINHO', `Você já deixou recados para ${alvo.display_name_snapshot} hoje.`);
    const id = randomUUID();
    c.banco.prepare('insert into game_notes (id, author_player_id, office_player_id, text, created_at) values (?, ?, ?, ?, ?)').run(id, c.id, alvo.id, limpo, c.agora);
    interagir(c, alvo.id, 'note', 'note:' + id);
    registrar(c, 'social.note', `Você deixou um recado para ${alvo.display_name_snapshot}.`, { vizinho: alvo.id });
    avisar(c, alvo.id, 'social.note', `${meuNome(c)} deixou um recado: "${limpo.length > 60 ? limpo.slice(0, 59) + '…' : limpo}"`, { de: c.id, recado: id });
    return { id, recados: recadosDe(c, alvo.id) };
  },

  // Quem escreveu e o dono do escritório podem apagar.
  apagarRecado(c, { id }) {
    const n = c.banco.prepare('select * from game_notes where id = ? and removed_at is null').get(String(id ?? ''));
    exige(n && (n.author_player_id === c.id || n.office_player_id === c.id), 'NAO_ENCONTRADO', 'Este recado não existe.', 404);
    c.banco.prepare('update game_notes set removed_at = ? where id = ?').run(c.agora, n.id);
    registrar(c, 'social.note_removed', null, { recado: n.id });
    return { recados: recadosDe(c, n.office_player_id) };
  },

  bloquear(c, { jogador }) {
    const p = outroJogador(c, jogador);
    const { n } = c.banco.prepare('select count(*) n from game_blocks where player_id = ?').get(c.id);
    exige(n < c.cfg.social.bloqueios, 'LIMITE_BLOQUEIOS', 'Você chegou ao limite de bloqueios.');
    c.banco.prepare('insert into game_blocks (player_id, blocked_player_id, created_at) values (?, ?, ?) on conflict do nothing').run(c.id, p.id, c.agora);
    registrar(c, 'social.block', `Você bloqueou ${p.display_name_snapshot}.`, { jogador: p.id });
    return { nome: p.display_name_snapshot };
  },
  desbloquear(c, { jogador }) {
    const p = outroJogador(c, jogador);
    c.banco.prepare('delete from game_blocks where player_id = ? and blocked_player_id = ?').run(c.id, p.id);
    registrar(c, 'social.unblock', null, { jogador: p.id });
    return { nome: p.display_name_snapshot };
  },

  // Vai para a moderação. Uma denúncia por jogador por dia; o recado, se houver, tem de ser dele.
  denunciar(c, { jogador, motivo, recado = null }) {
    const p = outroJogador(c, jogador);
    exige(Object.hasOwn(c.cfg.denuncias.motivos, motivo), 'MOTIVO_INVALIDO', 'Escolha o motivo da denúncia.', 400);
    if (recado !== null) exige(c.banco.prepare('select 1 from game_notes where id = ? and author_player_id = ?').get(String(recado), p.id), 'NAO_ENCONTRADO', 'Este recado não existe.', 404);
    const chave = `report:${c.id}:${p.id}:${inicioDoDia(c)}`;
    exige(!c.banco.prepare('select 1 from game_reports where idempotency_key = ?').get(chave), 'JA_DENUNCIADO', 'Você já denunciou este jogador hoje.');
    const { n } = c.banco.prepare('select count(*) n from game_reports where reporter_player_id = ? and created_at >= ?').get(c.id, inicioDoDia(c));
    exige(n < c.cfg.denuncias.porDia, 'LIMITE_DO_DIA', 'Você já fez muitas denúncias hoje.');
    c.banco.prepare('insert into game_reports (reporter_player_id, target_player_id, reason, note_id, idempotency_key, created_at) values (?, ?, ?, ?, ?, ?)').run(c.id, p.id, motivo, recado === null ? null : String(recado), chave, c.agora);
    registrar(c, 'social.report', null, { jogador: p.id, motivo });
    return { nome: p.display_name_snapshot };
  },

  privacidade(c, { visivel }) {
    exige(typeof visivel === 'boolean', 'DADO_INVALIDO', 'Diga se o escritório fica aberto.', 400);
    c.banco.prepare('update game_profiles set public_office = ? where id = ?').run(visivel ? 1 : 0, c.id);
    registrar(c, 'player.privacy', visivel ? 'Seu escritório está aberto para visitas.' : 'Seu escritório está fechado para visitas.', { visivel });
    return { visivel };
  },

  lerAvisos(c) {
    c.banco.prepare('update game_notifications set read_at = ? where player_id = ? and read_at is null').run(c.agora, c.id);
  }
};

/* ---------- o que vai no estado de quem joga ---------- */
export function avisos(c) {
  const lista = c.banco.prepare('select id, type tipo, text texto, created_at em, read_at lido from game_notifications where player_id = ? order by id desc limit ?').all(c.id, c.cfg.social.avisos).map(a => ({ ...a, lido: a.lido !== null }));
  const { n } = c.banco.prepare('select count(*) n from game_notifications where player_id = ? and read_at is null').get(c.id);
  return { naoLidos: n, lista };
}
export const bloqueados = c => c.banco.prepare('select p.id, p.display_name_snapshot nome from game_blocks b join game_profiles p on p.id = b.blocked_player_id where b.player_id = ? order by b.created_at desc').all(c.id).map(x => ({ ...x }));
