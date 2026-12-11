// Fase 2: o que acontece entre jogadores de verdade.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { abrir } from '../servidor/banco.mjs';
import { criar } from '../servidor/jogo.mjs';
import { lancar } from '../servidor/dominio/carteira.mjs';

const cfg = JSON.parse(readFileSync(new URL('../config/jogo.json', import.meta.url), 'utf8'));
const MIN = 60e3, H = 60 * MIN, DIA = 24 * H, T0 = Date.UTC(2026, 11, 11, 12);
const SEM_CONQUISTAS = { ...cfg, conquistas: [] };

function partida({ config = SEM_CONQUISTAS } = {}) {
  const banco = abrir(':memory:'), p = { t: T0, banco };
  const jogo = criar({ banco, cfg: config, relogio: () => p.t, sorteio: () => 0.5, local: false });
  let n = 0;
  return Object.assign(p, {
    jogo,
    faz: (id, comando, dados = {}, chave = 'chave-' + ++n) => jogo.fazer(id, comando, dados, chave).resultado,
    ve: id => jogo.estado(id),
    rico: (id, creditos, xp = 0) => { if (creditos) lancar({ banco, id, agora: p.t }, creditos, 'test.adjustment', 'Ajuste de teste'); banco.prepare('update game_profiles set general_xp = general_xp + ?, reputation = reputation + ? where id = ?').run(xp, 0, id); },
    comeca(quem, profissao = 'designer') { const id = jogo.entrar('graao:' + quem, quem); p.faz(id, 'profissao', { profissao }); return id; }
  });
}
const falha = (f, codigo) => assert.throws(f, e => { assert.equal(e.codigo, codigo, e.stack); return true; });
const real = (p, quem, de) => p.ve(quem).vizinhos.find(v => v.id === de);
// Ana começa um post de 15 minutos; com a sorte em 0,5, o problema aparece perto dos 5 minutos.
function comProblema(p, ana) { p.faz(ana, 'aceitar', { tarefa: 'designer-post', mesa: 0, abordagem: 'equilibrada' }); p.t += 6 * MIN; }

/* ---------- vizinhos reais ---------- */
test('outro jogador aparece como vizinho real, antes dos vizinhos do bairro', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia');
  const v = p.ve(bia).vizinhos;
  assert.equal(v[0].id, ana); assert.equal(v[0].real, true); assert.equal(v[0].nome, 'ana');
  assert.ok(v.slice(1).every(x => x.real === false)); assert.equal(v.length, 1 + cfg.vizinhos.length);
  assert.equal(v[0].creditos, undefined, 'o saldo de ninguém aparece para os outros');
});

test('quem ainda não escolheu profissão, fechou o escritório ou bloqueou não aparece', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia');
  p.jogo.entrar('graao:caio', 'caio');
  assert.equal(p.ve(bia).vizinhos.filter(v => v.real).length, 1);
  p.faz(ana, 'privacidade', { visivel: false }); assert.equal(real(p, bia, ana), undefined); assert.equal(p.ve(ana).jogador.visivel, false);
  p.faz(ana, 'privacidade', { visivel: true }); assert.ok(real(p, bia, ana));
  p.faz(ana, 'bloquear', { jogador: bia }); assert.equal(real(p, bia, ana), undefined); assert.equal(real(p, ana, bia), undefined);
  assert.deepEqual(p.ve(ana).bloqueados, [{ id: bia, nome: 'bia' }]);
  p.faz(ana, 'desbloquear', { jogador: bia }); assert.ok(real(p, bia, ana));
});

test('o vizinho mostra as mesas, mas não o problema que ainda vai acontecer', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia');
  p.faz(ana, 'aceitar', { tarefa: 'designer-post', mesa: 0, abordagem: 'equilibrada' });
  assert.deepEqual(real(p, bia, ana).mesas[0].problemas, []);
  p.t += 6 * MIN; assert.equal(real(p, bia, ana).mesas[0].problemas.length, 1);
});

/* ---------- ajuda ---------- */
test('ajudar um jogador resolve o problema na mesa dele, paga quem ajudou e avisa o dono', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia'); comProblema(p, ana);
  const antes = p.ve(bia).jogador, r = p.faz(bia, 'ajudar', { vizinho: ana, mesa: 0 });
  assert.equal(r.vizinho, 'ana'); const depois = p.ve(bia).jogador;
  assert.equal(depois.xp, antes.xp + cfg.ajuda.xp); assert.equal(depois.creditos, antes.creditos + cfg.ajuda.creditos);
  const prob = p.ve(ana).mesas[0].problemas[0]; assert.equal(prob.resolvido, true); assert.equal(prob.ajudou, 'bia');
  const aviso = p.ve(ana).avisos; assert.equal(aviso.naoLidos, 1); assert.match(aviso.lista[0].texto, /bia resolveu/);
  falha(() => p.faz(bia, 'ajudar', { vizinho: ana, mesa: 0 }), 'SEM_PROBLEMA');
  falha(() => p.faz(ana, 'resolver', { id: p.ve(ana).mesas[0].id }), 'SEM_PROBLEMA');
});

test('a ajuda conta na entrega: o problema resolvido não tira qualidade', () => {
  const com = partida(), sem = partida();
  for (const p of [com, sem]) { p.ana = p.comeca('ana'); p.bia = p.comeca('bia'); comProblema(p, p.ana); }
  com.faz(com.bia, 'ajudar', { vizinho: com.ana, mesa: 0 });
  const entrega = p => { p.t += H; return p.faz(p.ana, 'entregar', { id: p.ve(p.ana).mesas[0].id }).qualidade; };
  assert.equal(entrega(com) - entrega(sem), cfg.problemas.tipos.refacao.perda);
});

test('dois ajudantes no mesmo problema: só o primeiro ganha', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia'), caio = p.comeca('caio'); comProblema(p, ana);
  p.faz(bia, 'ajudar', { vizinho: ana, mesa: 0 }); falha(() => p.faz(caio, 'ajudar', { vizinho: ana, mesa: 0 }), 'SEM_PROBLEMA');
});

test('ninguém ajuda a si mesmo, um escritório fechado ou quem bloqueou', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia'); comProblema(p, ana);
  falha(() => p.faz(ana, 'ajudar', { vizinho: ana, mesa: 0 }), 'NAO_ENCONTRADO');
  p.faz(ana, 'bloquear', { jogador: bia }); falha(() => p.faz(bia, 'ajudar', { vizinho: ana, mesa: 0 }), 'NAO_ENCONTRADO');
  p.faz(ana, 'desbloquear', { jogador: bia }); p.faz(ana, 'privacidade', { visivel: false }); falha(() => p.faz(bia, 'ajudar', { vizinho: ana, mesa: 0 }), 'NAO_ENCONTRADO');
});

test('a ajuda ao mesmo jogador tem limite por dia, para dois amigos não virarem fazenda', () => {
  const p = partida({ config: { ...SEM_CONQUISTAS, ajuda: { ...cfg.ajuda, porVizinhoPorDia: 1 } } }), ana = p.comeca('ana'), bia = p.comeca('bia');
  comProblema(p, ana); p.faz(bia, 'ajudar', { vizinho: ana, mesa: 0 });
  p.t += H; p.faz(ana, 'entregar', { id: p.ve(ana).mesas[0].id }); comProblema(p, ana);
  falha(() => p.faz(bia, 'ajudar', { vizinho: ana, mesa: 0 }), 'LIMITE_DO_VIZINHO');
  p.t += DIA; p.faz(ana, 'entregar', { id: p.ve(ana).mesas[0].id }); comProblema(p, ana);
  assert.equal(p.faz(bia, 'ajudar', { vizinho: ana, mesa: 0 }).vizinho, 'ana');
});

/* ---------- visitas ---------- */
test('a visita dá um pouco de XP uma vez por escritório por dia e avisa o dono', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia');
  assert.equal(p.faz(bia, 'visitar', { vizinho: ana }).xp, cfg.visita.xp);
  assert.equal(p.faz(bia, 'visitar', { vizinho: ana }).xp, 0);
  assert.equal(p.ve(ana).avisos.lista.filter(a => a.tipo === 'social.visit').length, 1);
  assert.equal(p.faz(bia, 'visitar', { vizinho: 'nando' }).xp, cfg.visita.xp, 'visitar o bairro também conta');
  p.t += DIA; assert.equal(p.faz(bia, 'visitar', { vizinho: ana }).xp, cfg.visita.xp);
});

test('as visitas que rendem XP têm teto por dia', () => {
  const p = partida({ config: { ...SEM_CONQUISTAS, visita: { xp: 1, porDia: 2 } } }), bia = p.comeca('bia');
  assert.deepEqual(['nando', 'caio', 'malu'].map(v => p.faz(bia, 'visitar', { vizinho: v }).xp), [1, 1, 0]);
});

/* ---------- recados ---------- */
test('o recado fica no escritório do outro, limpo, e o dono é avisado', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia');
  const r = p.faz(bia, 'recado', { vizinho: ana, texto: '  Que   escritório\nbonito!\u0000 ' });
  assert.equal(r.recados[0].texto, 'Que escritório bonito!'); assert.equal(r.recados[0].meu, true);
  const meus = p.ve(ana).recados; assert.equal(meus.length, 1); assert.equal(meus[0].autor.nome, 'bia'); assert.equal(meus[0].apaga, true);
  assert.match(p.ve(ana).avisos.lista[0].texto, /bia deixou um recado: "Que escritório bonito!"/);
  assert.equal(p.faz(bia, 'visitar', { vizinho: ana }).recados.length, 1);
});

test('recado vazio, longo, para o bairro, para si mesmo ou de quem foi bloqueado é recusado', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia');
  falha(() => p.faz(bia, 'recado', { vizinho: ana, texto: '   ' }), 'RECADO_VAZIO');
  falha(() => p.faz(bia, 'recado', { vizinho: ana, texto: 'a'.repeat(cfg.recados.maxLetras + 1) }), 'RECADO_LONGO');
  falha(() => p.faz(bia, 'recado', { vizinho: 'nando', texto: 'oi' }), 'NAO_ENCONTRADO');
  falha(() => p.faz(ana, 'recado', { vizinho: ana, texto: 'oi' }), 'NAO_ENCONTRADO');
  p.faz(ana, 'bloquear', { jogador: bia }); falha(() => p.faz(bia, 'recado', { vizinho: ana, texto: 'oi' }), 'NAO_ENCONTRADO');
});

test('recados têm limite por escritório por dia', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia');
  for (let i = 0; i < cfg.recados.porVizinhoPorDia; i++) p.faz(bia, 'recado', { vizinho: ana, texto: 'oi ' + i });
  falha(() => p.faz(bia, 'recado', { vizinho: ana, texto: 'mais um' }), 'LIMITE_DO_VIZINHO');
});

test('o dono e quem escreveu apagam o recado; os outros, não', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia'), caio = p.comeca('caio');
  const um = p.faz(bia, 'recado', { vizinho: ana, texto: 'um' }).id, dois = p.faz(bia, 'recado', { vizinho: ana, texto: 'dois' }).id;
  falha(() => p.faz(caio, 'apagarRecado', { id: um }), 'NAO_ENCONTRADO');
  p.faz(ana, 'apagarRecado', { id: um }); p.faz(bia, 'apagarRecado', { id: dois });
  assert.deepEqual(p.ve(ana).recados, []); falha(() => p.faz(ana, 'apagarRecado', { id: um }), 'NAO_ENCONTRADO');
});

/* ---------- moderação e avisos ---------- */
test('denunciar pede motivo, vale uma vez por dia por jogador e o recado tem de ser dele', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia'), caio = p.comeca('caio');
  const recado = p.faz(bia, 'recado', { vizinho: ana, texto: 'compre seguidores' }).id;
  falha(() => p.faz(ana, 'denunciar', { jogador: bia, motivo: 'chato' }), 'MOTIVO_INVALIDO');
  falha(() => p.faz(ana, 'denunciar', { jogador: caio, motivo: 'spam', recado }), 'NAO_ENCONTRADO');
  falha(() => p.faz(ana, 'denunciar', { jogador: ana, motivo: 'spam' }), 'NAO_ENCONTRADO');
  p.faz(ana, 'denunciar', { jogador: bia, motivo: 'spam', recado }); falha(() => p.faz(ana, 'denunciar', { jogador: bia, motivo: 'ofensivo' }), 'JA_DENUNCIADO');
  assert.deepEqual({ ...p.banco.prepare('select reason, note_id, status from game_reports').get() }, { reason: 'spam', note_id: recado, status: 'open' });
});

test('ler os avisos zera a contagem', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia');
  p.faz(bia, 'visitar', { vizinho: ana }); assert.equal(p.ve(ana).avisos.naoLidos, 1);
  p.faz(ana, 'lerAvisos'); const a = p.ve(ana).avisos; assert.equal(a.naoLidos, 0); assert.equal(a.lista[0].lido, true);
});

/* ---------- rankings ---------- */
test('o ranking de reputação ignora saldo, quem fechou o escritório e quem não tem profissão', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia'), caio = p.comeca('caio');
  p.jogo.entrar('graao:duda', 'duda');
  const rep = (id, n) => p.banco.prepare('update game_profiles set reputation = ? where id = ?').run(n, id);
  rep(ana, 5); rep(bia, 30); rep(caio, 12); p.rico(ana, 99999);
  let r = p.jogo.placar(ana, { tipo: 'reputacao' });
  assert.deepEqual(r.lista.map(x => x.nome), ['bia', 'caio', 'ana']); assert.deepEqual(r.minha, { posicao: 3, valor: 5 }); assert.equal(r.lista[2].eu, true);
  p.faz(bia, 'privacidade', { visivel: false });
  r = p.jogo.placar(ana, { tipo: 'reputacao' }); assert.deepEqual(r.lista.map(x => x.nome), ['caio', 'ana']); assert.equal(r.minha.posicao, 2);
  assert.deepEqual(p.jogo.placar(bia, { tipo: 'reputacao' }).minha, { posicao: 1, valor: 30 }, 'quem fechou ainda vê a própria posição');
});

test('o ranking da profissão usa o XP daquela profissão, e o de colaboração, as ajudas recentes', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia', 'copy');
  p.faz(ana, 'aceitar', { tarefa: 'designer-post', mesa: 0, abordagem: 'equilibrada' }); p.t += H; p.faz(ana, 'entregar', { id: p.ve(ana).mesas[0].id });
  const d = p.jogo.placar(bia, { tipo: 'profissao', profissao: 'designer' });
  assert.equal(d.lista[0].nome, 'ana'); assert.equal(d.lista[0].valor, 10); assert.equal(d.minha.valor, 0);
  comProblema(p, ana); p.faz(bia, 'ajudar', { vizinho: ana, mesa: 0 });
  assert.equal(p.jogo.placar(ana, { tipo: 'colaboracao' }).lista[0].nome, 'bia');
  p.t += (cfg.ranking.colaboracaoDias + 1) * DIA; assert.equal(p.jogo.placar(ana, { tipo: 'colaboracao' }).minha.valor, 0);
  assert.equal(p.jogo.placar(ana, { tipo: 'colaboracao' }).lista.find(x => x.nome === 'bia').valor, 0);
  falha(() => p.jogo.placar(ana, { tipo: 'saldo' }), 'RANKING_INVALIDO'); falha(() => p.jogo.placar(ana, { tipo: 'profissao', profissao: 'astronauta' }), 'PROFISSAO_INVALIDA');
});

/* ---------- conquistas ---------- */
test('a conquista sai uma vez, paga uma vez e aparece no resultado, no diário e nos avisos', () => {
  const p = partida({ config: cfg }), ana = p.comeca('ana');
  p.faz(ana, 'aceitar', { tarefa: 'designer-post', mesa: 0, abordagem: 'equilibrada' }); p.t += H;
  const antes = p.ve(ana).jogador.creditos, tarefa = p.ve(ana).mesas[0].id, r = p.faz(ana, 'entregar', { id: tarefa }, 'entrega-1');
  assert.deepEqual(r.conquistas, ['Primeiro projeto entregue']);
  const e = p.ve(ana), primeira = cfg.conquistas.find(q => q.id === 'primeira-entrega');
  assert.equal(e.jogador.creditos, antes + r.creditos + primeira.creditos);
  assert.deepEqual(e.conquistas.map(q => q.id), ['primeira-entrega']); assert.match(e.avisos.lista[0].texto, /Primeiro projeto entregue/);
  assert.deepEqual(p.jogo.fazer(ana, 'entregar', { id: tarefa }, 'entrega-1').resultado.conquistas, ['Primeiro projeto entregue'], 'a mesma jogada repete a resposta');
  p.faz(ana, 'aceitar', { tarefa: 'designer-post', mesa: 0, abordagem: 'equilibrada' }); p.t += H;
  assert.equal(p.faz(ana, 'entregar', { id: p.ve(ana).mesas[0].id }).conquistas, undefined);
  assert.equal(p.banco.prepare(`select count(*) n from game_ledger_transactions where transaction_type = 'achievement.unlocked'`).get().n, 1);
});

test('as conquistas sociais contam ajudas, visitas e recados', () => {
  const p = partida({ config: cfg }), ana = p.comeca('ana'), bia = p.comeca('bia');
  assert.deepEqual(p.faz(bia, 'recado', { vizinho: ana, texto: 'oi' }).conquistas, ['Primeiro recado']);
  comProblema(p, ana); assert.deepEqual(p.faz(bia, 'ajudar', { vizinho: ana, mesa: 0 }).conquistas, ['Mão amiga']);
});

test('o vizinho mostra os móveis da sala, não o estoque', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia'); p.rico(ana, 500);
  const na = p.faz(ana, 'comprar', { item: 'planta' }).id; p.faz(ana, 'comprar', { item: 'planta' });
  p.faz(ana, 'posicionar', { id: na, x: 12, y: 8, giro: 0 });
  assert.deepEqual(real(p, bia, ana).itens.map(i => i.id), [na]);
});
