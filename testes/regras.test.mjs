import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/regras.js';

const G = globalThis.Agencia, H = G.HORA;
const nova = (extra = {}) => ({ verba: 5000, xp: 0, mesas: [{ job: null }, { job: null }], cao: null, ...extra });
const sorte = valor => () => valor;

test('receita fica entre 2 e 3 vezes o custo, como no original', () => {
  for (const j of G.JOBS) {
    const razao = j.pecas * j.valor * j.entregas / j.custo;
    assert.ok(razao >= 2 && razao <= 3, `${j.id} ${razao}`);
  }
});

test('mesa ocupada, nível e verba barram', () => {
  const g = nova();
  assert.ok(G.aceitar(g, 0, 'post', 0, sorte(0.5)).ok);
  assert.match(G.aceitar(g, 0, 'post', 0, sorte(0.5)).erro, /ocupada/);
  assert.match(G.aceitar(g, 1, 'marca', 0, sorte(0.5)).erro, /nível 9/);
  assert.match(G.aceitar(nova({ verba: 1 }), 1, 'post', 0, sorte(0.5)).erro, /verba/);
});

test('o dono nunca fica com menos de 60%', () => {
  const g = nova(), v = { agencia: nova() };
  G.aceitar(g, 0, 'post', 0, sorte(0.9));
  let pegou = 0;
  for (let i = 0; i < 30; i++) if (G.pegar(g, 0, { id: 'v' + i, ...v }, H, sorte(0.9)).ok) pegou++;
  assert.ok(pegou > 0);
  const r = G.rende(g.mesas[0], H);
  assert.equal(r.pecas, 8);
  assert.equal(r.livres, 0);
});

test('uma peça por pessoa, só com job pronto', () => {
  const g = nova(), v = { id: 'a', agencia: nova() };
  G.aceitar(g, 0, 'post', 0, sorte(0.5));
  assert.match(G.pegar(g, 0, v, H / 2, sorte(0.5)).erro, /pronto/);
  G.resolver(g, 0, H * 0.99);
  assert.ok(G.pegar(g, 0, v, H, sorte(0.5)).ok);
  assert.match(G.pegar(g, 0, v, H, sorte(0.5)).erro, /já pegou/);
});

test('o cachorro flagra e a multa vai para o dono, sem deixar verba negativa', () => {
  const g = nova({ cao: { chance: 0.5, ate: 1e15 } }), v = { id: 'a', agencia: nova({ verba: 3 }) };
  G.aceitar(g, 0, 'reels', 0, sorte(0.5));
  G.resolver(g, 0, 3 * H - 1);
  const antes = g.verba;
  assert.deepEqual(G.pegar(g, 0, v, 3 * H, sorte(0.1)), { flagrado: true, multa: 3 });
  assert.equal(v.agencia.verba, 0);
  assert.equal(g.verba, antes + 3);
});

test('adiantar só uma vez por etapa e nunca passa do fim', () => {
  const g = nova();
  G.aceitar(g, 0, 'post', 0, sorte(0.5));
  assert.ok(G.adiantar(g, 0, 1).ok);
  assert.equal(G.situacao(g.mesas[0], 1).etapa, 'Criação');
  for (let i = 0; i < 9; i++) G.adiantar(g, 0, 1);
  assert.equal(G.situacao(g.mesas[0], 1).fase, 'pronto');
  assert.ok(g.verba > 0);
});

test('contrato recorrente volta com metade do tempo e libera a mesa no fim', () => {
  const g = nova({ xp: 25 * 16 });
  G.aceitar(g, 0, 'trafego', 0, sorte(0.5));
  let hora = 16 * H;
  for (let i = 1; i <= 3; i++) {
    assert.ok(G.entregar(g, 0, hora, sorte(0.5)).ok);
    if (i < 3) assert.equal(g.mesas[0].dura, 8 * H);
    hora += 8 * H;
  }
  assert.equal(g.mesas[0].job, null);
});

test('problema sem cuidado reduz a entrega', () => {
  const g = nova();
  G.aceitar(g, 0, 'post', 0, sorte(0.5));
  assert.ok(G.rende(g.mesas[0], H).pecas < 12);
  G.resolver(g, 0, H * 0.95);
  assert.equal(G.rende(g.mesas[0], H).pecas, 12);
});
