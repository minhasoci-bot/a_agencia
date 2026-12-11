import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
for (const f of ['regras', 'dados', 'pixel', 'bonecos', 'moveis', 'mundo', 'desenho']) await import(`../js/${f}.js`);

const { Agencia: G, Dados: D, Desenho, Bonecos, Pixel } = globalThis;
const agora = Date.now(), ponto = (x, y) => y * Desenho.L + x;
const bases = new Map(); // a base demora mais e só muda com a fase e o tema
const pinta = (dono, total, tema = 'classico', acesas = [0], passo = 0) => {
  const nivel = G.nivelDe(dono.xp), fase = [4, 7, 11, 18, Infinity].findIndex(ate => nivel < ate), chave = fase + tema, noite = tema === 'noite';
  if (!bases.has(chave)) bases.set(chave, Desenho.montaBase(fase, tema));
  const T = Desenho.montaSala(bases.get(chave), dono, total, agora, noite), tela = new Uint32Array(Desenho.L * Desenho.A);
  Desenho.quadro(tela, T, dono, total, acesas, null, agora, passo, noite);
  return tela;
};

test('toda fase da agência tem escritório, de dia e de noite', () => {
  const vistas = new Set();
  for (const nivel of [1, 4, 7, 11, 18]) for (const tema of ['classico', 'noite']) {
    const tela = pinta({ ...D.MINHA, xp: G.xpDoNivel(nivel) }, 6, tema);
    assert.ok(tela[ponto(170, 200)], `nível ${nivel}: o piso aparece`);
    vistas.add(tela.join());
  }
  assert.equal(vistas.size, 10, 'cada uma é diferente das outras');
});

test('o escritório de cada amigo aparece, com as mesas que ele tem', () => {
  for (const [id, dono] of Object.entries(D.VIZINHOS)) assert.ok(pinta(dono, dono.mesas.length)[ponto(170, 200)], id);
});

test('mesa livre, em andamento, com problema, pronta e fechada são diferentes', () => {
  const H = G.HORA, job = { job: 'lp', inicio: agora - H, dura: 10 * H, entrega: 1, levadas: {}, adiantou: {}, problemas: [] };
  const mesas = [{ job: null }, job, { ...job, problemas: [{ tipo: 'cafe', em: agora - 1, resolvido: false }] }, { ...job, inicio: agora - 11 * H }, undefined];
  assert.equal(new Set(mesas.map(m => pinta({ ...D.MINHA, mesas: m ? [m] : [] }, 1).join())).size, mesas.length);
});

test('a cena enche a tela em qualquer tamanho e tema', () => {
  for (const [l, a] of [[640, 360], [390, 844], [844, 390]]) for (const tema of ['classico', 'noite', 'rosa', 'verde', 'laranja']) {
    const medida = { l, a, ox: l / 2, oy: Math.round(a / 2 - 50) }, T = Desenho.montaSala(Desenho.montaBase(0, tema, medida), D.MINHA, 6, agora, tema === 'noite');
    assert.ok(T.pronta.every(Boolean), `${l} x ${a}, ${tema}: não sobra ponto vazio`);
  }
});

test('desenhar as mesas não estraga a base', () => {
  const base = Desenho.montaBase(0, 'classico'), antes = base.px.slice();
  Desenho.montaSala(base, D.MINHA, 6, agora, false);
  assert.deepEqual(base.px, antes);
});

test('o desenho é sempre igual para o mesmo estado', () => {
  assert.deepEqual(pinta(D.MINHA, 6, 'classico', [2], 7), pinta(D.MINHA, 6, 'classico', [2], 7));
});

test('toda pessoa tem rosto e todo problema tem balão', () => {
  for (const p of Object.values(D.PESSOAS)) for (const lado of ['frente', 'costas']) assert.ok(Bonecos.pessoa(p.rosto, lado).px.some(Boolean));
  for (const tipo of [...Object.keys(G.PROBLEMAS), 'pronto', 'mais', 'cadeado']) assert.ok(Bonecos.balao(tipo).px.some(Boolean));
});

test('o que está na frente cobre o que está atrás', () => {
  const T = new Pixel.Tela(64, 64, 32, 24);
  T.objeto(0); T.caixa(8, 8, 0, 8, 8, 8, '#FF0000'); T.objeto(0); T.caixa(0, 0, 0, 8, 8, 8, '#0000FF'); // o de trás é pintado por último
  assert.equal(T.px[28 * 64 + 32], Pixel.tom('#FF0000', 1.22));
});

test('o jogo não carrega nada de fora', () => {
  for (const f of ['index.html', 'css/jogo.css', ...['pixel', 'bonecos', 'moveis', 'mundo', 'desenho', 'jogo'].map(n => `js/${n}.js`)]) assert.doesNotMatch(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), /https?:\/\//, f);
});
