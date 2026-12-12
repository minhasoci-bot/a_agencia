import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { abrir } from '../servidor/banco.mjs';
import { criar } from '../servidor/jogo.mjs';
import { lancar } from '../servidor/dominio/carteira.mjs';

const cfg = JSON.parse(readFileSync(new URL('../config/jogo.json', import.meta.url), 'utf8'));
const MIN = 60e3, H = 60 * MIN, T0 = Date.UTC(2026, 11, 11, 12);

// As contas de cada sistema ficam separadas: sem conquistas, que pagam créditos por conta própria (testes/social.test.mjs).
const SEM_CONQUISTAS = { ...cfg, conquistas: [] };
// Uma partida nova, com o relógio e a sorte na mão.
function partida({ local = true, sorte = 0.5, caminho = ':memory:', config = SEM_CONQUISTAS } = {}) {
  const banco = abrir(caminho), p = { t: T0, sorte, banco };
  const jogo = criar({ banco, cfg: config, relogio: () => p.t, sorteio: () => p.sorte, local });
  let n = 0;
  return Object.assign(p, {
    jogo, entrar: (quem = 'ana') => jogo.entrar('graao:' + quem, quem),
    faz: (id, comando, dados = {}, chave = 'chave-' + ++n) => jogo.fazer(id, comando, dados, chave).resultado,
    ve: id => jogo.estado(id),
    // dá créditos (pelo extrato, como tudo) e XP, para testar o que só acontece mais tarde no jogo
    rico: (id, creditos, xp = 0) => { if (creditos) lancar({ banco, id, agora: p.t }, creditos, 'test.adjustment', 'Ajuste de teste'); banco.prepare('update game_profiles set general_xp = general_xp + ? where id = ?').run(xp, id); },
    comeca(quem = 'ana', profissao = 'designer') { const id = p.entrar(quem); p.faz(id, 'profissao', { profissao }); return id; }
  });
}
const falha = (f, codigo) => assert.throws(f, e => { assert.equal(e.codigo, codigo, e.stack); return true; });
const aceitar = (p, id, tarefa = 'designer-post', mesa = 0, abordagem = 'equilibrada') => p.faz(id, 'aceitar', { tarefa, mesa, abordagem });

/* ---------- perfil e carreira ---------- */
test('o perfil é criado uma única vez', () => {
  const p = partida(); assert.equal(p.entrar('ana'), p.entrar('ana')); assert.notEqual(p.entrar('ana'), p.entrar('bia'));
});

test('quem chega tem créditos, energia cheia, uma mesa e nenhuma profissão', () => {
  const p = partida(), e = p.ve(p.entrar());
  assert.equal(e.jogador.creditos, cfg.inicio.creditos); assert.equal(e.jogador.energia.valor, 100); assert.equal(e.jogador.profissao, null); assert.deepEqual(e.mesas, [null]);
});

test('a profissão precisa existir', () => {
  const p = partida(), id = p.entrar();
  falha(() => p.faz(id, 'profissao', { profissao: 'astronauta' }), 'PROFISSAO_INVALIDA');
  p.faz(id, 'profissao', { profissao: 'dev' }); assert.equal(p.ve(id).jogador.profissao, 'dev');
});

test('trocar de profissão custa créditos e não apaga o que já foi aprendido', () => {
  const p = partida(), id = p.comeca(); aceitar(p, id); p.t += 15 * MIN; p.faz(id, 'entregar', { id: p.ve(id).mesas[0].id });
  const antes = p.ve(id).jogador;
  p.faz(id, 'profissao', { profissao: 'copy' });
  const depois = p.ve(id).jogador;
  assert.equal(depois.creditos, antes.creditos - cfg.troca.custo); assert.equal(depois.xp, antes.xp); assert.equal(depois.trilhas.designer, 10);
});

test('não dá para trocar de profissão com tarefa em andamento', () => {
  const p = partida(), id = p.comeca(); aceitar(p, id);
  falha(() => p.faz(id, 'profissao', { profissao: 'copy' }), 'TAREFA_EM_ANDAMENTO');
});

test('escolher a mesma profissão de novo não cobra nada', () => {
  const p = partida(), id = p.comeca(); falha(() => p.faz(id, 'profissao', { profissao: 'designer' }), 'MESMA_PROFISSAO'); assert.equal(p.ve(id).jogador.creditos, cfg.inicio.creditos);
});

/* ---------- tarefas ---------- */
test('sem profissão não dá para aceitar tarefa', () => { const p = partida(), id = p.entrar(); falha(() => aceitar(p, id), 'OUTRA_PROFISSAO'); });

test('aceitar desconta créditos e energia e ocupa a mesa', () => {
  const p = partida(), id = p.comeca(); aceitar(p, id); const e = p.ve(id);
  assert.equal(e.jogador.creditos, cfg.inicio.creditos - 12); assert.equal(e.jogador.energia.valor, 90); assert.equal(e.mesas[0].tarefa, 'designer-post'); assert.equal(e.mesas[0].dura, 15 * MIN);
});

test('tarefa, mesa e abordagem inválidas são recusadas', () => {
  const p = partida(), id = p.comeca();
  falha(() => aceitar(p, id, 'nada'), 'TAREFA_INVALIDA'); falha(() => aceitar(p, id, 'designer-post', 1), 'MESA_INVALIDA'); falha(() => aceitar(p, id, 'designer-post', -1), 'MESA_INVALIDA'); falha(() => aceitar(p, id, 'designer-post', '0'), 'MESA_INVALIDA'); falha(() => aceitar(p, id, 'designer-post', 0, 'magica'), 'ABORDAGEM_INVALIDA');
  aceitar(p, id); falha(() => aceitar(p, id), 'MESA_OCUPADA');
});

test('uma recusa não gasta nada', () => {
  const p = partida(), id = p.comeca(); falha(() => aceitar(p, id, 'designer-landing'), 'NIVEL_BAIXO');
  assert.equal(p.ve(id).jogador.creditos, cfg.inicio.creditos); assert.equal(p.ve(id).jogador.energia.valor, 100);
});

test('antes da hora não dá para entregar', () => {
  const p = partida(), id = p.comeca(); aceitar(p, id); p.t += 15 * MIN - 1;
  falha(() => p.faz(id, 'entregar', { id: p.ve(id).mesas[0].id }), 'AINDA_NAO');
});

test('a entrega paga créditos, XP e reputação e libera a mesa', () => {
  const p = partida(), id = p.comeca(); aceitar(p, id); const tarefa = p.ve(id).mesas[0].id; p.t += 3 * H;
  p.ve(id); p.faz(id, 'entregar', { id: tarefa }); const e = p.ve(id);
  assert.equal(e.jogador.xp, 10); assert.equal(e.jogador.trilhas.designer, 10); assert.equal(e.jogador.reputacao, 1); assert.deepEqual(e.mesas, [null]); assert.ok(e.jogador.creditos > cfg.inicio.creditos);
});

test('a mesma tarefa só paga uma vez', () => {
  const p = partida(), id = p.comeca(); aceitar(p, id); const tarefa = p.ve(id).mesas[0].id; p.t += H; p.faz(id, 'entregar', { id: tarefa });
  const creditos = p.ve(id).jogador.creditos; falha(() => p.faz(id, 'entregar', { id: tarefa }), 'JA_ENTREGUE'); assert.equal(p.ve(id).jogador.creditos, creditos);
});

test('repetir a chave devolve o mesmo resultado e não repete a jogada', () => {
  const p = partida(), id = p.comeca(); aceitar(p, id); const tarefa = p.ve(id).mesas[0].id; p.t += H;
  const um = p.faz(id, 'entregar', { id: tarefa }, 'igual-igual'), creditos = p.ve(id).jogador.creditos, dois = p.faz(id, 'entregar', { id: tarefa }, 'igual-igual');
  assert.deepEqual(dois, um); assert.equal(p.ve(id).jogador.creditos, creditos);
});

test('a mesma chave não serve para outra jogada, mas serve para outra pessoa', () => {
  const p = partida(), ana = p.entrar('ana'), bia = p.entrar('bia'); p.faz(ana, 'profissao', { profissao: 'dev' }, 'mesma-chave');
  falha(() => p.faz(ana, 'comprar', { item: 'planta' }, 'mesma-chave'), 'CHAVE_REPETIDA');
  p.faz(bia, 'profissao', { profissao: 'copy' }, 'mesma-chave'); assert.equal(p.ve(bia).jogador.profissao, 'copy');
});

test('ninguém mexe na tarefa de outra pessoa', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia'); aceitar(p, ana); const tarefa = p.ve(ana).mesas[0].id; p.t += H;
  for (const c of ['entregar', 'adiantar', 'resolver']) falha(() => p.faz(bia, c, { id: tarefa }), 'NAO_ENCONTRADO');
});

test('o problema que ainda vai acontecer é segredo', () => {
  const p = partida(), id = p.comeca(); aceitar(p, id); assert.deepEqual(p.ve(id).mesas[0].problemas, []);
  p.t += 14 * MIN; assert.equal(p.ve(id).mesas[0].problemas.length, 1);
});

test('resolver o problema salva a qualidade', () => {
  const nota = resolve => { const p = partida(), id = p.comeca(); aceitar(p, id); const tarefa = p.ve(id).mesas[0].id; p.t += 14 * MIN; if (resolve) p.faz(id, 'resolver', { id: tarefa }); p.t += H; return p.faz(id, 'entregar', { id: tarefa }).qualidade; };
  assert.equal(nota(true), 60); assert.ok(nota(false) < 60);
});

test('sem problema não há o que resolver', () => { const p = partida(), id = p.comeca(); aceitar(p, id); falha(() => p.faz(id, 'resolver', { id: p.ve(id).mesas[0].id }), 'SEM_PROBLEMA'); });

test('adiantar custa créditos e encurta a tarefa, até ela ficar pronta', () => {
  const p = partida(), id = p.comeca(); aceitar(p, id); const tarefa = p.ve(id).mesas[0].id, antes = p.ve(id).jogador.creditos;
  p.faz(id, 'adiantar', { id: tarefa }); assert.equal(p.ve(id).jogador.creditos, antes - 7); assert.equal(p.ve(id).mesas[0].inicio, T0 - 15 * MIN / 4);
  for (let i = 0; i < 3; i++) p.faz(id, 'adiantar', { id: tarefa });
  falha(() => p.faz(id, 'adiantar', { id: tarefa }), 'SEM_ANDAMENTO'); p.faz(id, 'entregar', { id: tarefa });
});

test('cada etapa só pode ser adiantada uma vez', () => {
  const p = partida({ config: { ...cfg, adiantar: { ...cfg.adiantar, corte: 0.1 } } }), id = p.comeca(); aceitar(p, id); const tarefa = p.ve(id).mesas[0].id;
  p.faz(id, 'adiantar', { id: tarefa }); falha(() => p.faz(id, 'adiantar', { id: tarefa }), 'JA_ADIANTADA');
});

test('a tarefa anda com o jogo fechado', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'agencia-')), caminho = join(pasta, 'jogo.sqlite');
  try {
    const a = partida({ caminho }), id = a.comeca(); aceitar(a, id); a.banco.close();
    const b = partida({ caminho }); b.t = T0 + 8 * H;
    assert.equal(b.entrar('ana'), id); b.faz(id, 'entregar', { id: b.ve(id).mesas[0].id }, 'outro-dia'); assert.equal(b.ve(id).jogador.xp, 10); b.banco.close();
  } finally { rmSync(pasta, { recursive: true }); }
});

/* ---------- créditos ---------- */
const somas = banco => banco.prepare(`select w.id, w.balance, coalesce(sum(case e.entry_type when 'credit' then e.amount else -e.amount end), 0) soma from game_wallets w left join game_ledger_entries e on e.wallet_id = w.id group by w.id`).all();

test('o saldo de toda carteira bate com o extrato, e cada lançamento fecha em zero', () => {
  const p = partida(), id = p.comeca(); aceitar(p, id); p.t += H; p.faz(id, 'entregar', { id: p.ve(id).mesas[0].id }); p.faz(id, 'comprar', { item: 'planta' });
  for (const w of somas(p.banco)) assert.equal(w.balance, w.soma);
  for (const t of p.banco.prepare(`select sum(case entry_type when 'credit' then amount else -amount end) s from game_ledger_entries group by transaction_id`).all()) assert.equal(t.s, 0);
});

test('o extrato mostra o que entrou e o que saiu, do mais novo para o mais velho', () => {
  const p = partida(), id = p.comeca(); p.t += 1; aceitar(p, id);
  const [a, b] = p.ve(id).extrato; assert.equal(a.valor, -12); assert.match(a.texto, /Criar post/); assert.equal(b.valor, cfg.inicio.creditos);
});

test('lançamento feito não muda nem some', () => {
  const p = partida(); p.entrar();
  for (const tabela of ['game_ledger_entries', 'game_ledger_transactions']) { assert.throws(() => p.banco.exec(`update ${tabela} set created_at = 0`), /imutável/); assert.throws(() => p.banco.exec(`delete from ${tabela}`), /imutável/); }
});

test('o banco recusa saldo negativo', () => {
  const p = partida(); p.entrar(); assert.throws(() => p.banco.exec(`update game_wallets set balance = -1 where owner_type = 'player'`), /constraint/i);
});

test('se a jogada falha no meio, nada fica gravado', () => {
  const p = partida(), id = p.comeca(), antes = p.ve(id);
  p.banco.exec(`create function quebra() returns trigger language plpgsql as $$ begin raise exception 'quebrou'; end $$; create trigger quebra before insert on game_task_instances for each row execute function quebra()`);
  assert.throws(() => aceitar(p, id), /quebrou/); p.banco.exec('drop trigger quebra on game_task_instances; drop function quebra()');
  assert.deepEqual(p.ve(id), antes); for (const w of somas(p.banco)) assert.equal(w.balance, w.soma);
});

/* ---------- loja e escritório ---------- */
const compra = (p, id, item) => p.faz(id, 'comprar', { item }).id;
const poe = (p, id, qual, x, y, giro = 0) => p.faz(id, 'posicionar', { id: qual, x, y, giro });

test('comprar desconta e o item vai para o estoque', () => {
  const p = partida(), id = p.comeca(); compra(p, id, 'planta'); const e = p.ve(id);
  assert.equal(e.jogador.creditos, cfg.inicio.creditos - 35); assert.equal(e.itens.length, 1); assert.equal(e.itens[0].item, 'planta'); assert.equal(e.itens[0].x, null);
});

test('a loja recusa item que não existe, caro, de nível alto, repetido ou sem o anterior', () => {
  const p = partida(), id = p.comeca();
  falha(() => compra(p, id, 'nada'), 'ITEM_INVALIDO'); falha(() => compra(p, id, 'aquario'), 'NIVEL_BAIXO');
  p.rico(id, 0, 400); falha(() => compra(p, id, 'sofa'), 'SEM_CREDITOS');
  p.rico(id, 50000, 5000); falha(() => compra(p, id, 'computador-3'), 'FALTA_ITEM'); compra(p, id, 'computador-2'); compra(p, id, 'computador-3'); falha(() => compra(p, id, 'computador-2'), 'JA_TEM');
});

test('o móvel vai para o lugar escolhido, muda de lugar e volta para o estoque', () => {
  const p = partida(), id = p.comeca(), v = compra(p, id, 'planta');
  poe(p, id, v, 12, 8); assert.equal(p.ve(id).itens[0].x, 12);
  poe(p, id, v, 13, 8); assert.equal(p.ve(id).itens[0].x, 13);
  p.faz(id, 'guardar', { id: v }); assert.equal(p.ve(id).itens[0].x, null);
});

test('o servidor recusa lugar ocupado, fora da sala ou inventado', () => {
  const p = partida(), id = p.comeca(), a = compra(p, id, 'planta'), b = compra(p, id, 'planta'); poe(p, id, a, 12, 8);
  for (const [x, y, g] of [[13, 9, 0], [4, 4, 0], [30, 2, 0], ['12', 2, 0], [1.5, 12, 0], [null, 2, 0]]) falha(() => poe(p, id, b, x, y, g), 'NAO_CABE');
  falha(() => p.faz(id, 'posicionar', { id: b, x: 18, y: 8, giro: 7 }), 'NAO_CABE');
});

test('ninguém põe nem guarda o móvel de outra pessoa', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia'), v = compra(p, ana, 'planta');
  falha(() => poe(p, bia, v, 12, 8), 'NAO_ENCONTRADO'); falha(() => p.faz(bia, 'guardar', { id: v }), 'NAO_ENCONTRADO');
});

test('móvel só dá bônus na sala; equipamento de mesa vale na hora', () => {
  const p = partida(), id = p.comeca(); p.rico(id, 9000, 900); const estante = compra(p, id, 'estante');
  assert.equal(p.ve(id).jogador.bonus.xp, 0); poe(p, id, estante, 12, 8); assert.equal(p.ve(id).jogador.bonus.xp, 0.05);
  compra(p, id, 'computador-2'); assert.equal(p.ve(id).jogador.bonus.rapidez, 0.05);
});

test('tarefa técnica pede o servidor na sala', () => {
  const p = partida(), id = p.comeca('ana', 'dev'); p.rico(id, 9000, 900); falha(() => aceitar(p, id, 'dev-automacao'), 'FALTA_ITEM');
  const s = compra(p, id, 'servidor'); falha(() => aceitar(p, id, 'dev-automacao'), 'FALTA_ITEM'); poe(p, id, s, 12, 8); aceitar(p, id, 'dev-automacao');
});

test('ampliar pede nível e créditos e traz mais mesas', () => {
  const p = partida(), id = p.comeca(); falha(() => p.faz(id, 'ampliar'), 'NIVEL_BAIXO');
  p.rico(id, 0, 100); falha(() => p.faz(id, 'ampliar'), 'SEM_CREDITOS');
  p.rico(id, 400); p.faz(id, 'ampliar'); const e = p.ve(id); assert.equal(e.jogador.estagio, 2); assert.equal(e.mesas.length, 2); assert.equal(e.jogador.creditos, cfg.inicio.creditos + 400 - 350);
  p.rico(id, 99999, 90000); p.faz(id, 'ampliar'); p.faz(id, 'ampliar'); falha(() => p.faz(id, 'ampliar'), 'ULTIMO_ESTAGIO');
});

test('na mudança, o móvel que ficou no caminho da mesa nova volta para o estoque', () => {
  const p = partida(), id = p.comeca(); p.rico(id, 5000, 100); const noCaminho = compra(p, id, 'planta'), livre = compra(p, id, 'planta'); poe(p, id, noCaminho, 9, 3); poe(p, id, livre, 12, 16);
  assert.equal(p.faz(id, 'ampliar').guardados, 1); const x = q => p.ve(id).itens.find(i => i.id === q).x; assert.equal(x(noCaminho), null); assert.equal(x(livre), 12);
});

test('o café dá energia, uma vez a cada 4 horas, e só com a cafeteira na sala', () => {
  const p = partida(), id = p.comeca(); p.rico(id, 5000, 100); for (let i = 0; i < 3; i++) { aceitar(p, id); p.t += 15 * MIN; p.faz(id, 'entregar', { id: p.ve(id).mesas[0].id }); }
  const c = compra(p, id, 'cafeteira'); falha(() => p.faz(id, 'cafe', { id: c }), 'GUARDADO'); poe(p, id, c, 12, 8);
  const antes = p.ve(id).jogador.energia.valor; p.faz(id, 'cafe', { id: c }); assert.equal(p.ve(id).jogador.energia.valor, antes + 15);
  falha(() => p.faz(id, 'cafe', { id: c }), 'CAFE_PASSANDO'); p.t += 4 * H; p.faz(id, 'cafe', { id: c });
});

test('duas cafeteiras não dão dois cafés', () => {
  const p = partida(), id = p.comeca(); p.rico(id, 5000, 100); aceitar(p, id); const a = compra(p, id, 'cafeteira'), b = compra(p, id, 'cafeteira'); poe(p, id, a, 12, 8); poe(p, id, b, 12, 10);
  p.faz(id, 'cafe', { id: a }); falha(() => p.faz(id, 'cafe', { id: b }), 'CAFE_PASSANDO');
});

/* ---------- visitas ---------- */
const comProblema = (p, id) => p.ve(id).vizinhos.flatMap(v => v.mesas.map((m, mesa) => ({ vizinho: v.id, mesa, m }))).find(x => x.m?.problemas.length && x.m.inicio + x.m.dura > p.t);
const esperaProblema = (p, id) => { for (let i = 0; i < 400; i++) { const x = comProblema(p, id); if (x) return x; p.t += 10 * MIN; } assert.fail('nenhum vizinho teve problema'); };

test('ajudar um vizinho rende XP e créditos, uma vez por problema', () => {
  const p = partida(), id = p.comeca(), { vizinho, mesa } = esperaProblema(p, id), antes = p.ve(id).jogador;
  p.faz(id, 'ajudar', { vizinho, mesa }); const e = p.ve(id); assert.equal(e.jogador.xp, antes.xp + cfg.ajuda.xp); assert.equal(e.jogador.creditos, antes.creditos + cfg.ajuda.creditos);
  assert.deepEqual(e.vizinhos.find(v => v.id === vizinho).mesas[mesa].problemas, []); falha(() => p.faz(id, 'ajudar', { vizinho, mesa }), 'SEM_PROBLEMA');
});

test('a ajuda tem limite por dia', () => {
  const p = partida({ config: { ...SEM_CONQUISTAS, ajuda: { ...cfg.ajuda, porDia: 1 } } }), id = p.comeca();
  const { vizinho, mesa } = esperaProblema(p, id); p.faz(id, 'ajudar', { vizinho, mesa }); const dia = new Date(p.t).toISOString().slice(0, 10);
  for (let i = 0; i < 400; i++) { p.t += MIN; if (new Date(p.t).toISOString().slice(0, 10) !== dia) return; const x = comProblema(p, id); if (x) return falha(() => p.faz(id, 'ajudar', x), 'LIMITE_DO_DIA'); }
  assert.fail('não apareceu outro problema no mesmo dia');
});

test('vizinho ou mesa que não existe é recusado', () => {
  const p = partida(), id = p.comeca(); falha(() => p.faz(id, 'ajudar', { vizinho: 'ninguem', mesa: 0 }), 'NAO_ENCONTRADO'); falha(() => p.faz(id, 'ajudar', { vizinho: 'nando', mesa: 99 }), 'NAO_ENCONTRADO');
});

test('o vizinho nunca mostra saldo', () => { const p = partida(); assert.doesNotMatch(JSON.stringify(p.ve(p.entrar()).vizinhos), /creditos|saldo|energia/); });

/* ---------- o resto ---------- */
test('comando desconhecido é recusado', () => { const p = partida(), id = p.entrar(); for (const c of ['nada', 'constructor', '__proto__']) falha(() => p.faz(id, c), 'COMANDO_INVALIDO'); });

test('avançar o tempo só existe no jogo local', () => {
  const a = partida(), id = a.comeca(); aceitar(a, id); a.faz(id, 'avancar'); a.faz(id, 'entregar', { id: a.ve(id).mesas[0].id });
  const b = partida({ local: false }), x = b.comeca(); falha(() => b.faz(x, 'avancar'), 'COMANDO_INVALIDO');
});

test('o diário conta o que aconteceu, e cada jogada fica registrada', () => {
  const p = partida(), id = p.comeca(); aceitar(p, id); p.t += H; p.faz(id, 'entregar', { id: p.ve(id).mesas[0].id });
  assert.match(p.ve(id).diario[0].texto, /Criar post/); assert.deepEqual(p.banco.prepare('select type from game_audit_logs where player_id = ? order by id').all(id).map(x => x.type), ['player.created', 'player.profession_selected', 'task.accepted', 'task.claimed']);
});

test('subir de nível aparece no resultado', () => {
  const p = partida(), id = p.comeca(); p.rico(id, 1000, 24); aceitar(p, id); p.t += H; assert.equal(p.faz(id, 'entregar', { id: p.ve(id).mesas[0].id }).subiu, 2);
});
