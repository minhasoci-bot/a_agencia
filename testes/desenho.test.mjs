import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
for (const f of ['regras', 'dados', 'pixel', 'bonecos', 'moveis', 'mundo', 'desenho']) await import(`../js/${f}.js`);

const { Agencia: G, Dados: D, Desenho, Bonecos, Pixel } = globalThis;
const cfg = JSON.parse(readFileSync(new URL('../config/jogo.json', import.meta.url), 'utf8'));
const agora = Date.now(), ponto = (x, y) => y * Desenho.L + x;
const bases = new Map();

const MINHA = {
  estagio: 1,
  xp: 0,
  mesas: [null],
  itens: [{ id: 'i1', item: 'planta', x: 12, y: 8, giro: 0 }]
};

const pinta = (dono, total, tema = 'classico', acesas = [0], passo = 0) => {
  const fase = Math.max(0, Math.min(3, (dono.estagio || 1) - 1)), chave = fase + tema, noite = tema === 'noite';
  if (!bases.has(chave)) bases.set(chave, Desenho.montaBase(fase, tema));
  const T = Desenho.montaSala(bases.get(chave), cfg, dono, total, agora, noite), tela = new Uint32Array(Desenho.L * Desenho.A);
  Desenho.quadro(tela, T, cfg, dono, total, acesas, null, agora, passo, noite);
  return tela;
};

test('todo estágio do escritório tem desenho, de dia e de noite', () => {
  const vistas = new Set();
  for (const estagio of [1, 2, 3, 4]) for (const tema of ['classico', 'noite']) {
    const tela = pinta({ ...MINHA, estagio }, 6, tema);
    assert.ok(tela[ponto(170, 200)], `estágio ${estagio}: o piso aparece`);
    vistas.add(tela.join());
  }
  assert.equal(vistas.size, 8, 'cada estágio e horário é diferente');
});

test('o escritório de cada vizinho do catálogo aparece com os seus móveis', () => {
  for (const v of cfg.vizinhos) {
    const dono = {
      estagio: v.estagio,
      xp: v.xp,
      mesas: v.tarefas.map(t => ({ id: t, tarefa: t, abordagem: 'equilibrada', inicio: agora - 10 * G.MIN, dura: 30 * G.MIN, adiantou: {}, problemas: [] })),
      itens: v.itens.map(([item, x, y, giro], i) => ({ id: `${v.id}-${i}`, item, x, y, giro }))
    };
    assert.ok(pinta(dono, dono.mesas.length)[ponto(170, 200)], v.id);
  }
});

test('mesa livre, em andamento, com problema, pronta e fechada são diferentes', () => {
  const tarefa = { id: 't1', tarefa: 'designer-landing', abordagem: 'equilibrada', inicio: agora - G.HORA, dura: 10 * G.HORA, adiantou: {}, problemas: [] };
  const mesas = [null, tarefa, { ...tarefa, problemas: [{ tipo: 'cafe', em: agora - 1, resolvido: false }] }, { ...tarefa, inicio: agora - 11 * G.HORA }, undefined];
  assert.equal(new Set(mesas.map(m => pinta({ ...MINHA, mesas: m === undefined ? [] : [m] }, 1).join())).size, mesas.length);
});

test('colocar um móvel na sala muda o desenho', () => {
  const sem = pinta({ estagio: 2, xp: 100, mesas: [null, null], itens: [] }, 2);
  const com = pinta({ estagio: 2, xp: 100, mesas: [null, null], itens: [{ id: 'c1', item: 'cafeteira', x: 10, y: 0, giro: 0 }, { id: 'm1', item: 'mascote', x: 12, y: 12, giro: 0 }] }, 2);
  assert.notDeepEqual(sem, com);
});

test('a cena enche a tela em qualquer tamanho e tema', () => {
  for (const [l, a] of [[640, 360], [390, 844], [844, 390]]) for (const tema of ['classico', 'noite', 'rosa', 'verde', 'laranja']) {
    const medida = { l, a, ox: l / 2, oy: Math.round(a / 2 - 50) }, T = Desenho.montaSala(Desenho.montaBase(0, tema, medida), cfg, MINHA, 6, agora, tema === 'noite');
    assert.ok(T.pronta.every(Boolean), `${l} x ${a}, ${tema}: não sobra ponto vazio`);
  }
});

test('desenhar as mesas não estraga a base', () => {
  const base = Desenho.montaBase(0, 'classico'), antes = base.px.slice();
  Desenho.montaSala(base, cfg, MINHA, 6, agora, false);
  assert.deepEqual(base.px, antes);
});

test('o desenho é sempre igual para o mesmo estado', () => {
  assert.deepEqual(pinta(MINHA, 6, 'classico', [2], 7), pinta(MINHA, 6, 'classico', [2], 7));
});

test('toda pessoa tem rosto e todo problema tem balão', () => {
  for (const p of Object.values(D.PESSOAS)) for (const lado of ['frente', 'costas']) assert.ok(Bonecos.pessoa(p.rosto, lado).px.some(Boolean));
  for (const tipo of [...Object.keys(cfg.problemas.tipos), 'pronto', 'mais', 'cadeado']) assert.ok(Bonecos.balao(tipo).px.some(Boolean));
});

test('o que está na frente cobre o que está atrás', () => {
  const T = new Pixel.Tela(64, 64, 32, 24);
  T.objeto(0); T.caixa(8, 8, 0, 8, 8, 8, '#FF0000'); T.objeto(0); T.caixa(0, 0, 0, 8, 8, 8, '#0000FF');
  assert.equal(T.px[28 * 64 + 32], Pixel.tom('#FF0000', 1.22));
});

test('o jogo não carrega nada de fora', () => {
  for (const f of ['index.html', 'css/jogo.css', ...['pixel', 'bonecos', 'moveis', 'mundo', 'desenho', 'jogo'].map(n => `js/${n}.js`)]) assert.doesNotMatch(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), /https?:\/\//, f);
});
