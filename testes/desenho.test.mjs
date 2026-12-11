import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
for (const f of ['regras', 'dados', 'pixel', 'bonecos', 'moveis', 'desenho']) await import(`../js/${f}.js`);

const { Agencia: G, Dados: D, Desenho, Bonecos, Pixel } = globalThis;
const agora = Date.now(), ponto = (x, y) => y * Desenho.L + x;
const pinta = (dono, total, noite = false, ativa = 0, passo = 0) => {
  const T = Desenho.montaSala(dono, total, agora, noite), tela = new Uint32Array(Desenho.L * Desenho.A);
  Desenho.quadro(tela, T, dono, total, ativa, null, agora, passo, noite);
  return tela;
};

test('toda fase da agência tem escritório, de dia e de noite', () => {
  const vistas = new Set();
  for (const nivel of [1, 4, 7, 11, 18]) for (const noite of [false, true]) {
    const tela = pinta({ ...D.MINHA, xp: G.xpDoNivel(nivel) }, 6, noite);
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

test('o desenho é sempre igual para o mesmo estado', () => {
  assert.deepEqual(pinta(D.MINHA, 6, false, 2, 7), pinta(D.MINHA, 6, false, 2, 7));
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
  for (const f of ['index.html', 'css/jogo.css', ...['pixel', 'bonecos', 'moveis', 'desenho', 'jogo'].map(n => `js/${n}.js`)]) assert.doesNotMatch(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), /https?:\/\//, f);
});
