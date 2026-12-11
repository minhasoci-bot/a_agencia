// O provador: o servidor só aceita peças do catálogo, e toda peça do catálogo tem desenho.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { abrir } from '../servidor/banco.mjs';
import { criar } from '../servidor/jogo.mjs';
import { validar } from '../servidor/dominio/visual.mjs';
for (const f of ['pixel', 'visual']) await import(`../js/${f}.js`);

const cfg = JSON.parse(readFileSync(new URL('../config/jogo.json', import.meta.url), 'utf8'));
const V = globalThis.Visual, P = cfg.visual.padrao;
const falha = (f, codigo) => assert.throws(f, e => { assert.equal(e.codigo, codigo, e.stack); return true; });

function partida() {
  const banco = abrir(':memory:'), jogo = criar({ banco, cfg: { ...cfg, conquistas: [] }, relogio: () => Date.UTC(2026, 11, 11, 12), sorteio: () => 0.5 });
  let n = 0;
  const faz = (id, comando, dados) => jogo.fazer(id, comando, dados, 'k' + ++n).resultado;
  const comeca = quem => { const id = jogo.entrar('graao:' + quem, quem); faz(id, 'profissao', { profissao: 'designer' }); return id; };
  return { banco, jogo, faz, comeca };
}

test('quem nunca montou o visual começa sem ele; montar guarda e aparece para os vizinhos', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia');
  assert.equal(p.jogo.estado(ana).jogador.visual, null);
  const meu = { ...P, cabelo: 'black', corCabelo: 0, oculos: 'redondo' };
  p.faz(ana, 'visual', { visual: { ...meu, sobra: 'fora' } });
  assert.deepEqual(p.jogo.estado(ana).jogador.visual, meu);
  assert.deepEqual(p.jogo.estado(bia).vizinhos.find(v => v.id === ana).visual, meu);
  assert.equal(p.jogo.estado(bia).vizinhos.find(v => v.id === bia), undefined);
  assert.ok(p.jogo.estado(ana).diario.some(d => d.texto === 'Você montou seu visual.'));
});

test('peça ou cor fora do catálogo é recusada', () => {
  const p = partida(), ana = p.comeca('ana');
  for (const ruim of [null, [], 'x', { ...P, cabelo: 'peruca' }, { ...P, pele: 99 }, { ...P, corCima: -1 }, { ...P, corBaixo: 1.5 }, { ...P, chapeu: undefined }])
    falha(() => p.faz(ana, 'visual', { visual: ruim }), 'VISUAL_INVALIDO');
  assert.equal(p.jogo.estado(ana).jogador.visual, null);
});

test('visual guardado que não vale mais no catálogo volta a ser nulo, sem quebrar o jogo', () => {
  const p = partida(), ana = p.comeca('ana');
  p.banco.prepare('update game_profiles set look = ? where id = ?').run(JSON.stringify({ ...P, cabelo: 'antigo' }), ana);
  assert.equal(p.jogo.estado(ana).jogador.visual, null);
  p.banco.prepare('update game_profiles set look = ? where id = ?').run('{quebrado', ana);
  assert.equal(p.jogo.estado(ana).jogador.visual, null);
});

test('toda peça do catálogo tem desenho, nos quatro lados', () => {
  const vazio = f => !f.px.some(Boolean), base = V.montar(P, cfg.visual, 0, 0);
  assert.equal(base.l, V.L); assert.equal(base.a, V.A);
  for (const [parte, lista] of Object.entries(cfg.visual.partes)) for (const peca of lista) for (const lado of [0, 1, 2, 3]) {
    const f = V.montar({ ...P, [parte]: peca }, cfg.visual, lado, 0);
    assert.ok(!vazio(f), `${parte} ${peca} lado ${lado}`);
    const muda = peca !== P[parte] && !(lado >= 2 && ['rosto', 'oculos', 'barba'].includes(parte));
    if (muda) assert.notDeepEqual(f.px, V.montar(P, cfg.visual, lado, 0).px, `${parte} ${peca} lado ${lado} aparece`);
  }
  for (const k of cfg.visual.partes.cabelo) assert.ok(V.CABELOS[k], `cabelo ${k}`);
  for (const k of cfg.visual.partes.chapeu.filter(x => x !== 'nenhum')) assert.ok(V.CHAPEUS[k], `chapéu ${k}`);
  for (const k of cfg.visual.partes.cima) assert.ok(V.CIMAS.includes(k), `roupa ${k}`);
});

test('os lados 1 e 3 são o espelho dos lados 0 e 2, e andar mexe as pernas', () => {
  const f0 = V.montar(P, cfg.visual, 0, 0), f1 = V.montar(P, cfg.visual, 1, 0), silhueta = f => f.px.map(c => c ? 1 : 0);
  const espelhada = silhueta(f0).map((_, i) => silhueta(f0)[Math.floor(i / V.L) * V.L + V.L - 1 - i % V.L]);
  assert.deepEqual(silhueta(f1), espelhada);
  assert.notDeepEqual(V.montar(P, cfg.visual, 0, 1).px, f0.px);
  assert.notDeepEqual(V.montar(P, cfg.visual, 0, 3).px, V.montar(P, cfg.visual, 0, 1).px);
});

test('o visual sorteado para quem não montou o seu é sempre válido e muda de pessoa para pessoa', () => {
  const vistos = new Set();
  for (let i = 0; i < 60; i++) { const v = V.sorteado(cfg.visual, 'jogador-' + i); assert.deepEqual(validar(cfg, v), v); vistos.add(JSON.stringify(v)); }
  assert.ok(vistos.size > 50);
  assert.deepEqual(V.sorteado(cfg.visual, 'x'), V.sorteado(cfg.visual, 'x'));
});

test('a vitrine da entrada mostra só o visual de quem deixa o escritório aberto, sem nome', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia'), caio = p.comeca('caio');
  p.faz(ana, 'visual', { visual: { ...P, cabelo: 'black' } });
  p.faz(bia, 'visual', { visual: { ...P, cabelo: 'coque' } });
  p.faz(bia, 'privacidade', { visivel: false });
  const v = p.jogo.vitrine();
  assert.deepEqual(v.visuais, [{ ...P, cabelo: 'black' }]);
  assert.ok(!JSON.stringify(v).includes('ana') && !JSON.stringify(v).includes(caio));
  assert.ok(v.escritorio.mesas.length >= 2 && v.escritorio.itens.length >= 2);
});

test('quem anda pela sala só pisa em quadrados livres, inteiros os 2 x 2', async () => {
  for (const f of ['regras', 'dados', 'bonecos', 'moveis', 'mundo', 'desenho']) await import(`../js/${f}.js`);
  const { Desenho: D, Agencia: G } = globalThis, C = cfg.sala.colunas;
  for (const viz of cfg.vizinhos) {
    const dono = { id: 'teste-' + viz.id, estagio: viz.estagio, itens: viz.itens.map(([item, x, y, giro], i) => ({ id: 'i' + i, item, x, y, giro })) };
    const g = G.ocupacao(cfg, dono.estagio, dono.itens), vistos = new Set();
    for (let t = 0; t < 400 * 420; t += 420) {
      const o = D.ondeAnda(cfg, dono, t);
      assert.ok(o, viz.id);
      const x = o.x / D.PASSO_GRADE - 1, y = o.y / D.PASSO_GRADE - 1;
      assert.ok(Number.isInteger(x) && Number.isInteger(y));
      for (const [a, b] of [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]) assert.equal(g[b * C + a], 0, `${viz.id}: ${a},${b} ocupado`);
      vistos.add(x + ',' + y);
    }
    assert.ok(vistos.size > 3, `${viz.id} anda`);
  }
});
