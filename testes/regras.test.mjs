import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../js/regras.js';

const cfg = JSON.parse(readFileSync(new URL('../config/jogo.json', import.meta.url), 'utf8'));
const G = globalThis.Agencia, MIN = 60e3, H = 60 * MIN;
const tarefas = cfg.profissoes.flatMap(p => p.tarefas);
const post = G.tarefa(cfg, 'designer-post'), landing = G.tarefa(cfg, 'designer-landing');

/* ---------- o catálogo ---------- */
test('são oito profissões com seis tarefas cada, e nenhum código se repete', () => {
  assert.equal(cfg.profissoes.length, 8);
  for (const p of cfg.profissoes) assert.equal(p.tarefas.length, 6, p.id);
  const ids = [...tarefas, ...cfg.itens].map(x => x.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('toda profissão começa com duas tarefas e toda tarefa dá lucro até no pior resultado', () => {
  for (const p of cfg.profissoes) assert.equal(p.tarefas.filter(t => t.nivel === 1).length, 2, p.id);
  for (const t of tarefas) assert.ok(G.recompensa(cfg, t, 0, {}).creditos > t.custo, t.id);
});

test('tudo o que uma tarefa ou item pede existe na loja', () => {
  for (const x of [...tarefas, ...cfg.itens]) if (x.pede) assert.ok(G.item(cfg, x.pede), x.id);
});

/* ---------- nível e energia ---------- */
test('o nível sobe com o XP e cada nível custa mais que o anterior', () => {
  assert.equal(G.nivelDe(cfg, 0), 1); assert.equal(G.nivelDe(cfg, 24), 1); assert.equal(G.nivelDe(cfg, 25), 2); assert.equal(G.nivelDe(cfg, 100), 3);
  for (let n = 2; n < 50; n++) assert.ok(G.xpDoNivel(cfg, n + 1) - G.xpDoNivel(cfg, n) > G.xpDoNivel(cfg, n) - G.xpDoNivel(cfg, n - 1));
});

test('a energia volta 5 pontos a cada 30 minutos', () => {
  assert.equal(G.energia(cfg, { valor: 40, em: 0 }, 29 * MIN).valor, 40);
  assert.equal(G.energia(cfg, { valor: 40, em: 0 }, 30 * MIN).valor, 45);
  assert.equal(G.energia(cfg, { valor: 40, em: 0 }, 95 * MIN).valor, 55);
});

test('a energia não passa do limite', () => {
  assert.equal(G.energia(cfg, { valor: 98, em: 0 }, 100 * H).valor, 100);
});

test('os minutos que sobram contam para o próximo ponto de energia', () => {
  const e = G.energia(cfg, { valor: 40, em: 0 }, 50 * MIN);
  assert.equal(G.energia(cfg, e, 60 * MIN).valor, 50);
});

test('tarefa rápida gasta 5 de energia, média 10 e longa 20', () => {
  const gasta = minutos => G.gastoDeEnergia(cfg, { minutos });
  assert.deepEqual([3, 5, 15, 60, 120].map(gasta), [5, 5, 10, 10, 20]);
});

/* ---------- preparo ---------- */
test('a abordagem muda o tempo da tarefa', () => {
  assert.equal(G.duracao(cfg, post, 'equilibrada', {}), 15 * MIN);
  assert.equal(G.duracao(cfg, post, 'rapida', {}), 12 * MIN);
  assert.equal(G.duracao(cfg, post, 'caprichada', {}), 18.75 * MIN);
});

test('os bônus dos itens somam até o teto', () => {
  assert.equal(G.bonus(cfg, ['computador-2']).rapidez, 0.05);
  assert.equal(G.bonus(cfg, []).rapidez, 0);
  const tudo = G.bonus(cfg, cfg.itens.flatMap(i => [i.id, i.id, i.id]));
  assert.equal(tudo.rapidez, cfg.tetos.rapidez); assert.equal(tudo.xp, cfg.tetos.xp); assert.equal(tudo.qualidade, cfg.qualidade.tetoItens);
});

test('a rapidez dos itens encurta a tarefa', () => {
  assert.equal(G.duracao(cfg, post, 'equilibrada', { rapidez: 0.2 }), 12 * MIN);
});

test('cada motivo para não aceitar uma tarefa tem a sua mensagem', () => {
  const pode = (tarefa, p) => G.impede(cfg, tarefa, { profissao: 'designer', nivel: 9, creditos: 9999, energia: 100, itens: [], ...p });
  assert.equal(pode(post, {}), null);
  assert.equal(pode(post, { profissao: 'copy' }).codigo, 'OUTRA_PROFISSAO');
  assert.equal(pode(landing, { nivel: 6 }).codigo, 'NIVEL_BAIXO');
  assert.equal(pode(post, { creditos: 11 }).codigo, 'SEM_CREDITOS');
  assert.equal(pode(post, { energia: 9 }).codigo, 'SEM_ENERGIA');
  const automacao = G.tarefa(cfg, 'dev-automacao');
  assert.equal(pode(automacao, { profissao: 'dev' }).codigo, 'FALTA_ITEM');
  assert.equal(pode(automacao, { profissao: 'dev', itens: ['servidor'] }), null);
});

/* ---------- produção ---------- */
const mesa = (extra = {}) => ({ tarefa: post.id, inicio: 0, dura: 15 * MIN, problemas: [], adiantou: {}, ...extra });

test('a tarefa anda com o relógio e fica pronta no fim', () => {
  assert.equal(G.situacao(null, 0).fase, 'livre');
  assert.equal(G.situacao(mesa(), 0).etapa, 'Briefing');
  assert.equal(G.situacao(mesa(), 14 * MIN).fase, 'fazendo');
  assert.equal(G.situacao(mesa(), 15 * MIN).fase, 'pronto');
});

test('tarefa curta não tem problema, média tem um e longa até dois', () => {
  const quantos = (minutos, sorte) => G.sortearProblemas(cfg, 0, minutos * MIN, () => sorte).length;
  assert.equal(quantos(5, 0.9), 0); assert.equal(quantos(30, 0.9), 1); assert.equal(quantos(180, 0.1), 1); assert.equal(quantos(180, 0.9), 2);
});

test('todo problema aparece durante a tarefa', () => {
  for (const s of [0, 0.5, 0.999]) for (const p of G.sortearProblemas(cfg, 1000, 180 * MIN, () => s)) {
    assert.ok(p.em > 1000 && p.em < 1000 + 180 * MIN); assert.ok(cfg.problemas.tipos[p.tipo]);
  }
});

test('adiantar corta um quarto do tempo, no máximo 2 horas, e nunca passa do fim', () => {
  assert.equal(G.adianta(cfg, mesa(), 0), 15 * MIN / 4);
  assert.equal(G.adianta(cfg, mesa({ dura: 20 * H }), 0), 2 * H);
  assert.equal(G.adianta(cfg, mesa(), 14 * MIN), MIN);
});

/* ---------- resultado ---------- */
const nota = extra => G.qualidade(cfg, { nivel: 1, itens: 0, abordagem: 'equilibrada', perdas: 0, sorte: 0.5, ...extra });

test('a qualidade parte da base e sobe com nível, itens e capricho', () => {
  assert.equal(nota({}), 60);
  assert.equal(nota({ nivel: 3 }), 64);
  assert.equal(nota({ nivel: 50 }), 75);
  assert.equal(nota({ itens: 4 }), 64);
  assert.equal(nota({ abordagem: 'caprichada' }), 70);
  assert.equal(nota({ abordagem: 'rapida' }), 50);
});

test('problema sem cuidado tira qualidade', () => { assert.equal(nota({ perdas: 18 }), 42); });

test('a sorte mexe pouco e a qualidade fica entre 0 e 100', () => {
  assert.equal(nota({ sorte: 0 }), 52); assert.equal(nota({ sorte: 1 }), 68);
  assert.equal(nota({ perdas: 500 }), 0); assert.equal(nota({ nivel: 99, itens: 10, abordagem: 'caprichada', sorte: 1, perdas: -90 }), 100);
});

test('qualidade comum paga o valor de tabela; melhor paga até 20% a mais', () => {
  assert.equal(G.recompensa(cfg, post, 60, {}).creditos, 45);
  assert.equal(G.recompensa(cfg, post, 100, {}).creditos, 54);
  assert.equal(G.recompensa(cfg, post, 0, {}).creditos, 32);
});

test('trabalho ótimo dá reputação a mais e trabalho ruim não dá nenhuma', () => {
  assert.equal(G.recompensa(cfg, post, 90, {}).reputacao, 2); assert.equal(G.recompensa(cfg, post, 60, {}).reputacao, 1); assert.equal(G.recompensa(cfg, post, 40, {}).reputacao, 0);
});

test('a estante aumenta o XP', () => { assert.equal(G.recompensa(cfg, landing, 60, { xp: 0.05 }).xp, 147); });

/* ---------- a sala ---------- */
const cabe = (estagio, novo, postos = []) => G.cabe(cfg, estagio, postos, { giro: 0, ...novo });

test('um móvel cabe no chão livre', () => { assert.ok(cabe(1, { item: 'planta', x: 12, y: 8 })); });

test('um móvel não sai da sala', () => {
  for (const [x, y] of [[-1, 8], [21, 8], [12, -1], [12, 17]]) assert.ok(!cabe(1, { item: 'planta', x, y }), `${x},${y}`);
});

test('um móvel não fica na frente da porta, sobre a mesa nem sobre outro móvel', () => {
  assert.ok(!cabe(1, { item: 'planta', x: 0, y: 14 })); assert.ok(!cabe(1, { item: 'planta', x: 4, y: 4 })); assert.ok(!cabe(1, { item: 'planta', x: 1, y: 6 }));
  assert.ok(!cabe(1, { item: 'planta', x: 12, y: 8 }, [{ item: 'estante', x: 11, y: 9, giro: 0 }]));
});

test('o lugar de uma mesa que ainda não existe está livre', () => {
  assert.ok(cabe(1, { item: 'planta', x: 9, y: 4 })); assert.ok(!cabe(2, { item: 'planta', x: 9, y: 4 }));
});

test('girar troca a largura pela profundidade', () => {
  assert.ok(cabe(1, { item: 'estante', x: 18, y: 0 })); assert.ok(!cabe(1, { item: 'estante', x: 20, y: 0 })); assert.ok(cabe(1, { item: 'estante', x: 20, y: 0, giro: 1 }));
});

test('equipamento de mesa não vai para o chão', () => { assert.ok(!cabe(1, { item: 'monitor', x: 12, y: 8 })); });

test('o escritório dos vizinhos de exemplo respeita as regras da sala', () => {
  for (const v of cfg.vizinhos) { const postos = []; for (const [item, x, y, giro] of v.itens) { assert.ok(cabe(v.estagio, { item, x, y, giro }, postos), `${v.id}: ${item}`); postos.push({ item, x, y, giro }); } }
});

test('problema marcado para depois do fim não conta, mesmo se a entrega demorar', () => {
  const m = mesa({ problemas: [{ tipo: 'cafe', em: 20 * MIN, resolvido: false }, { tipo: 'reuniao', em: 5 * MIN, resolvido: false }] });
  assert.equal(G.perdas(cfg, m, 99 * MIN), cfg.problemas.tipos.reuniao.perda);
});
