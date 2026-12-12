import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { abrir } from '../servidor/banco.mjs';
import { criar } from '../servidor/jogo.mjs';
import { assinarTokenGraao, criarServidorHttp } from '../servidor/http.mjs';
import { lancar } from '../servidor/dominio/carteira.mjs';

const pasta = fileURLToPath(new URL('..', import.meta.url));
const cfg = JSON.parse(readFileSync(new URL('../config/jogo.json', import.meta.url), 'utf8'));

async function sobe({ local = true, authSecret = 'segredo-teste', frameAncestors = 'https://graao.com', config = cfg } = {}) {
  let agora = Date.UTC(2026, 11, 11, 14, 0, 0);
  const banco = abrir(':memory:');
  const jogo = criar({ banco, cfg: config, relogio: () => agora, sorteio: () => 0.5, local });
  const srv = criarServidorHttp({
    pasta, banco, jogo, cfg: config, relogio: () => agora, local, authSecret, frameAncestors
  });
  await new Promise(resolve => srv.listen(0, '127.0.0.1', resolve));
  const { port } = srv.address();
  const base = `http://127.0.0.1:${port}`;
  return {
    base, banco,
    avancaMs: ms => { agora += ms; },
    fechar: () => new Promise(resolve => srv.close(() => { banco.close(); resolve(); }))
  };
}

async function req(base, caminho, { metodo = 'GET', body, cookie, headers = {} } = {}) {
  const h = { ...headers };
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (cookie) h.Cookie = cookie;
  const res = await fetch(base + caminho, {
    method: metodo,
    headers: h,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  const setCookie = res.headers.get('set-cookie');
  const novoCookie = setCookie ? setCookie.split(';')[0] : null;
  return { status: res.status, headers: res.headers, text, json, cookie: novoCookie };
}

test('endpoints protegidos exigem autenticação e retornam erro estruturado', async t => {
  const s = await sobe();
  t.after(() => s.fechar());
  for (const [metodo, path] of [
    ['GET', '/api/v1/game/bootstrap'],
    ['GET', '/api/v1/game/profile'],
    ['GET', '/api/v1/game/office'],
    ['GET', '/api/v1/game/tasks'],
    ['GET', '/api/v1/game/wallet'],
    ['GET', '/api/v1/game/state'],
    ['GET', '/api/v1/game/notifications'],
    ['GET', '/api/v1/game/leaderboards'],
    ['GET', '/api/v1/game/offices/x/notes'],
    ['POST', '/api/v1/game/social/visit'],
    ['POST', '/api/v1/game/social/notes'],
    ['POST', '/api/v1/game/profile/profession'],
    ['POST', '/api/v1/game/tasks/accept'],
    ['GET', '/api/v1/game/agency'],
    ['GET', '/api/v1/game/jobs'],
    ['GET', '/api/v1/game/agency/talents'],
    ['POST', '/api/v1/game/agency/found'],
    ['POST', '/api/v1/game/agency/offers'],
    ['POST', '/api/v1/game/agency/offers/x/respond'],
    ['POST', '/api/v1/game/agency/members/x/update'],
    ['POST', '/api/v1/game/agency/jobs/x/apply'],
    ['POST', '/api/v1/game/agency/leave'],
    ['POST', '/api/v1/game/profile/recruitment'],
    ['GET', '/api/v1/game/market/contracts'],
    ['POST', '/api/v1/game/agency/contracts/x/accept'],
    ['POST', '/api/v1/game/contracts/x/assignments'],
    ['POST', '/api/v1/game/contracts/x/outsource'],
    ['POST', '/api/v1/game/contracts/x/stages/y/start'],
    ['POST', '/api/v1/game/contracts/x/stages/y/complete'],
    ['POST', '/api/v1/game/contracts/x/deliver']
  ]) {
    const r = await req(s.base, path, { metodo, body: metodo === 'POST' ? {} : undefined });
    assert.equal(r.status, 401, path);
    assert.equal(r.json.error.code, 'NAO_AUTENTICADO');
    assert.ok(r.json.error.requestId);
  }
});

test('arquivos internos do servidor não ficam expostos e páginas recebem CSP', async t => {
  const s = await sobe();
  t.after(() => s.fechar());
  const html = await req(s.base, '/');
  assert.equal(html.status, 200);
  assert.equal(html.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(html.headers.get('content-security-policy'), 'frame-ancestors https://graao.com');
  for (const segredo of ['/config/jogo.json', '/servidor/banco.mjs', '/servidor/migracoes/001-freelancer.sql', '/testes/http.test.mjs']) {
    const r = await req(s.base, segredo);
    assert.equal(r.status, 404, segredo);
  }
});

test('fluxo completo via HTTP: entrar, escolher profissão, tarefa, entrega, loja, posicionamento e logout', async t => {
  const s = await sobe();
  t.after(() => s.fechar());

  const saude = await req(s.base, '/api/v1/game/health');
  assert.equal(saude.status, 200);
  assert.equal(saude.json.ok, true);

  const auth = await req(s.base, '/api/v1/game/auth/local', { metodo: 'POST', body: { nome: 'Luiz' } });
  assert.equal(auth.status, 200);
  assert.ok(auth.cookie);
  const cookie = auth.cookie;

  const prof = await req(s.base, '/api/v1/game/profile/profession', { metodo: 'POST', cookie, body: { profissao: 'designer' } });
  assert.equal(prof.status, 200);
  assert.equal(prof.json.estado.jogador.profissao, 'designer');

  const aceitar = await req(s.base, '/api/v1/game/tasks/accept', {
    metodo: 'POST', cookie, body: { tarefa: 'designer-post', mesa: 0, abordagem: 'caprichada' }
  });
  assert.equal(aceitar.status, 200);
  const tarefaId = aceitar.json.resultado.id;

  s.avancaMs(30 * 60 * 1000);
  const entregar = await req(s.base, `/api/v1/game/tasks/${tarefaId}/claim`, { metodo: 'POST', cookie, body: {} });
  assert.equal(entregar.status, 200);
  assert.ok(entregar.json.resultado.creditos > 0);

  const comprar = await req(s.base, '/api/v1/game/office/items/purchase', { metodo: 'POST', cookie, body: { item: 'planta' } });
  assert.equal(comprar.status, 200);
  const itemId = comprar.json.resultado.id;

  const posicionar = await req(s.base, '/api/v1/game/office/items/place', {
    metodo: 'POST', cookie, body: { id: itemId, x: 12, y: 8, giro: 0 }
  });
  assert.equal(posicionar.status, 200);
  assert.equal(posicionar.json.estado.itens[0].x, 12);

  const guardar = await req(s.base, '/api/v1/game/office/items/store', { metodo: 'POST', cookie, body: { id: itemId } });
  assert.equal(guardar.status, 200);
  assert.equal(guardar.json.estado.itens[0].x, null);

  await req(s.base, '/api/v1/game/auth/logout', { metodo: 'POST', cookie });
  const depois = await req(s.base, '/api/v1/game/bootstrap', { cookie });
  assert.equal(depois.status, 401);
});

test('autenticação SSO do graao valida HMAC, expiração e bloqueia entrada local', async t => {
  const s = await sobe({ local: false, authSecret: 'chave-mestra' });
  t.after(() => s.fechar());

  const localBloq = await req(s.base, '/api/v1/game/auth/local', { metodo: 'POST', body: { nome: 'Hack' } });
  assert.equal(localBloq.status, 403);

  const invalido = await req(s.base, '/api/v1/game/auth/graao', { metodo: 'POST', body: { token: 'falso.assinatura' } });
  assert.equal(invalido.status, 401);

  const expirado = assinarTokenGraao({ sub: 'u1', name: 'Bia', exp: Date.UTC(2026, 11, 11, 13, 0, 0) }, 'chave-mestra');
  assert.equal((await req(s.base, '/api/v1/game/auth/graao', { metodo: 'POST', body: { token: expirado } })).status, 401);

  const valido = assinarTokenGraao({ sub: 'u1', name: 'Bia', exp: Date.UTC(2026, 11, 11, 15, 0, 0) }, 'chave-mestra');
  const ok = await req(s.base, '/api/v1/game/auth/graao', { metodo: 'POST', body: { token: valido } });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.estado.jogador.nome, 'Bia');
});

test('concorrência e idempotência no claim não duplicam recompensa', async t => {
  const s = await sobe();
  t.after(() => s.fechar());
  const { cookie } = await req(s.base, '/api/v1/game/auth/local', { metodo: 'POST', body: { nome: 'Concorrente' } });
  await req(s.base, '/api/v1/game/profile/profession', { metodo: 'POST', cookie, body: { profissao: 'copy' } });
  const ac = await req(s.base, '/api/v1/game/tasks/accept', {
    metodo: 'POST', cookie, body: { tarefa: 'copy-chamada', mesa: 0, abordagem: 'equilibrada' }
  });
  const id = ac.json.resultado.id;
  s.avancaMs(10 * 60 * 1000);

  const [r1, r2] = await Promise.all([
    req(s.base, `/api/v1/game/tasks/${id}/claim`, { metodo: 'POST', cookie, body: {}, headers: { 'Idempotency-Key': 'k1' } }),
    req(s.base, `/api/v1/game/tasks/${id}/claim`, { metodo: 'POST', cookie, body: {}, headers: { 'Idempotency-Key': 'k2' } })
  ]);
  const statuses = [r1.status, r2.status].sort();
  assert.deepEqual(statuses, [200, 409]);

  const repetida = await req(s.base, `/api/v1/game/tasks/${id}/claim`, {
    metodo: 'POST', cookie, body: {}, headers: { 'Idempotency-Key': 'k1' }
  });
  assert.equal(repetida.status, 200);
  assert.equal(repetida.json.estado.jogador.creditos, (r1.status === 200 ? r1 : r2).json.estado.jogador.creditos);
});

test('rate limit bloqueia excesso de jogadas por minuto', async t => {
  const s = await sobe({ config: { ...cfg, limites: { ...cfg.limites, jogadasPorMinuto: 3 } } });
  t.after(() => s.fechar());
  const { cookie } = await req(s.base, '/api/v1/game/auth/local', { metodo: 'POST', body: { nome: 'Rapido' } });
  for (let i = 0; i < 3; i++) {
    const r = await req(s.base, '/api/v1/game/dev/advance', { metodo: 'POST', cookie, body: {} });
    assert.equal(r.status, 200);
  }
  const bloqueada = await req(s.base, '/api/v1/game/dev/advance', { metodo: 'POST', cookie, body: {} });
  assert.equal(bloqueada.status, 429);
  assert.equal(bloqueada.json.error.code, 'RATE_LIMITED');
});

test('social via HTTP: visitar, deixar recado, ler avisos, rankings e escritório fechado', async t => {
  const s = await sobe();
  t.after(() => s.fechar());
  const entra = async (conta, nome, profissao) => {
    const { cookie } = await req(s.base, '/api/v1/game/auth/local', { metodo: 'POST', body: { conta, nome } });
    await req(s.base, '/api/v1/game/profile/profession', { metodo: 'POST', cookie, body: { profissao } });
    return { cookie };
  };
  const ana = await entra('ana', 'Ana', 'designer'), bia = await entra('bia', 'Bia', 'copy');
  const anaId = (await req(s.base, '/api/v1/game/state', { cookie: bia.cookie })).json.estado.vizinhos.find(v => v.real).id;

  const visita = await req(s.base, '/api/v1/game/social/visit', { metodo: 'POST', cookie: bia.cookie, body: { vizinho: anaId } });
  assert.equal(visita.status, 200); assert.equal(visita.json.resultado.xp, cfg.visita.xp);

  const recado = await req(s.base, '/api/v1/game/social/notes', { metodo: 'POST', cookie: bia.cookie, body: { vizinho: anaId, texto: '<b>oi</b>' } });
  assert.equal(recado.status, 200); assert.equal(recado.json.resultado.recados[0].texto, '<b>oi</b>', 'o texto vai como dado; quem mostra escapa');
  assert.equal((await req(s.base, `/api/v1/game/offices/${anaId}/notes`, { cookie: bia.cookie })).json.recados.length, 1);

  const avisos = await req(s.base, '/api/v1/game/notifications', { cookie: ana.cookie });
  assert.equal(avisos.json.naoLidos, 2);
  const lidos = await req(s.base, '/api/v1/game/notifications/read', { metodo: 'POST', cookie: ana.cookie, body: {} });
  assert.equal(lidos.json.estado.avisos.naoLidos, 0);

  const rank = await req(s.base, '/api/v1/game/leaderboards?tipo=reputacao', { cookie: ana.cookie });
  assert.equal(rank.status, 200); assert.equal(rank.json.lista.length, 2); assert.equal(rank.json.lista.some(x => 'creditos' in x), false);
  assert.equal((await req(s.base, '/api/v1/game/leaderboards?tipo=saldo', { cookie: ana.cookie })).status, 400);

  const apaga = await req(s.base, `/api/v1/game/social/notes/${recado.json.resultado.id}/remove`, { metodo: 'POST', cookie: ana.cookie, body: {} });
  assert.equal(apaga.status, 200); assert.deepEqual(apaga.json.estado.recados, []);

  await req(s.base, '/api/v1/game/profile/privacy', { metodo: 'POST', cookie: ana.cookie, body: { visivel: false } });
  assert.equal((await req(s.base, `/api/v1/game/offices/${anaId}/notes`, { cookie: bia.cookie })).status, 404);
  assert.equal((await req(s.base, '/api/v1/game/social/visit', { metodo: 'POST', cookie: bia.cookie, body: { vizinho: anaId } })).status, 404);
});

test('agência via HTTP: fundar, vaga, candidatura, proposta, aceite e o painel por cargo', async t => {
  const config = { ...cfg, conquistas: [], agencias: { ...cfg.agencias, fundar: { ...cfg.agencias.fundar, nivel: 1, reputacao: 0, conquistas: 0 } } };
  const s = await sobe({ config });
  t.after(() => s.fechar());
  const entra = async (conta, nome, profissao) => {
    const { cookie } = await req(s.base, '/api/v1/game/auth/local', { metodo: 'POST', body: { conta, nome } });
    await req(s.base, '/api/v1/game/profile/profession', { metodo: 'POST', cookie, body: { profissao } });
    return { cookie, id: s.banco.prepare('select id from game_profiles where display_name_snapshot = ?').get(nome).id };
  };
  const ana = await entra('ana', 'Ana', 'designer'), bia = await entra('bia', 'Bia', 'designer');
  lancar({ banco: s.banco, id: ana.id, agora: Date.now() }, 5000, 'test.adjustment', 'Ajuste de teste');

  const semTermos = await req(s.base, '/api/v1/game/agency/found', { metodo: 'POST', cookie: ana.cookie, body: { nome: 'Estúdio Ana', tipo: 'design' } });
  assert.equal(semTermos.status, 400); assert.equal(semTermos.json.error.code, 'TERMOS');
  const funda = await req(s.base, '/api/v1/game/agency/found', { metodo: 'POST', cookie: ana.cookie, body: { nome: 'Estúdio Ana', tipo: 'design', aceitoTermos: true } });
  assert.equal(funda.status, 200); assert.equal(funda.json.estado.agencia.caixa, config.agencias.fundar.aporte);

  const vaga = await req(s.base, '/api/v1/game/agency/jobs', { metodo: 'POST', cookie: ana.cookie, body: { titulo: 'Designer júnior', profissao: 'designer', cargo: 'junior', salario: 30 } });
  assert.equal(vaga.status, 200);
  const vagas = await req(s.base, '/api/v1/game/jobs', { cookie: bia.cookie });
  assert.equal(vagas.json.vagas[0].titulo, 'Designer júnior');
  assert.equal((await req(s.base, `/api/v1/game/agency/jobs/${vaga.json.resultado.id}/apply`, { metodo: 'POST', cookie: bia.cookie, body: { mensagem: 'oi' } })).status, 200);

  const talentos = await req(s.base, '/api/v1/game/agency/talents?profissao=designer', { cookie: ana.cookie });
  assert.deepEqual(talentos.json.talentos.map(x => x.nome), ['Bia']);
  assert.equal((await req(s.base, '/api/v1/game/agency/talents', { cookie: bia.cookie })).status, 404);

  const oferta = await req(s.base, '/api/v1/game/agency/offers', { metodo: 'POST', cookie: ana.cookie, body: { jogador: bia.id, cargo: 'junior', salario: 30, vaga: vaga.json.resultado.id } });
  assert.equal(oferta.status, 200);
  const outro = await req(s.base, `/api/v1/game/agency/offers/${oferta.json.resultado.id}/respond`, { metodo: 'POST', cookie: ana.cookie, body: { aceitar: true } });
  assert.equal(outro.status, 404);
  const aceita = await req(s.base, `/api/v1/game/agency/offers/${oferta.json.resultado.id}/respond`, { metodo: 'POST', cookie: bia.cookie, body: { aceitar: true } });
  assert.equal(aceita.status, 200); assert.equal(aceita.json.estado.agencia.nome, 'Estúdio Ana');

  const painelBia = (await req(s.base, '/api/v1/game/agency', { cookie: bia.cookie })).json.agencia;
  assert.equal(painelBia.cargo, 'junior'); assert.equal(painelBia.caixa, undefined); assert.equal(painelBia.candidaturas, undefined);
  const painelAna = (await req(s.base, '/api/v1/game/agency', { cookie: ana.cookie })).json.agencia;
  assert.equal(painelAna.membros.length, 2); assert.equal(painelAna.folha, 30);

  const membro = painelAna.membros.find(m => m.nome === 'Bia').id;
  const promove = await req(s.base, `/api/v1/game/agency/members/${membro}/update`, { metodo: 'POST', cookie: ana.cookie, body: { cargo: 'pleno', salario: 40 } });
  assert.equal(promove.status, 200);
  const semPermissao = await req(s.base, `/api/v1/game/agency/members/${membro}/remove`, { metodo: 'POST', cookie: bia.cookie, body: {} });
  assert.equal(semPermissao.status, 403);
  assert.equal((await req(s.base, '/api/v1/game/agency/leave', { metodo: 'POST', cookie: bia.cookie, body: {} })).status, 200);
  assert.equal((await req(s.base, '/api/v1/game/agency', { cookie: bia.cookie })).json.agencia, null);
});

test('contrato coletivo via HTTP: aceitar, dividir, executar, entregar e receber no caixa', async t => {
  const config = { ...cfg, conquistas: [], agencias: { ...cfg.agencias, fundar: { ...cfg.agencias.fundar, nivel: 1, reputacao: 0, conquistas: 0 } } };
  const s = await sobe({ config, local: true });
  t.after(() => s.fechar());
  const entra = async (conta, nome, profissao) => {
    const { cookie } = await req(s.base, '/api/v1/game/auth/local', { metodo: 'POST', body: { conta, nome } });
    await req(s.base, '/api/v1/game/profile/profession', { metodo: 'POST', cookie, body: { profissao } });
    return { cookie, id: s.banco.prepare('select id from game_profiles where display_name_snapshot = ?').get(nome).id };
  };
  const ana = await entra('ana', 'Ana', 'designer'), bia = await entra('bia', 'Bia', 'designer');
  lancar({ banco: s.banco, id: ana.id, agora: Date.now() }, 5000, 'test.adjustment', 'Ajuste de teste');
  await req(s.base, '/api/v1/game/agency/found', { metodo: 'POST', cookie: ana.cookie, body: { nome: 'Estúdio Ana', tipo: 'design', aceitoTermos: true } });
  const oferta = await req(s.base, '/api/v1/game/agency/offers', { metodo: 'POST', cookie: ana.cookie, body: { jogador: bia.id, cargo: 'junior', salario: 0 } });
  await req(s.base, `/api/v1/game/agency/offers/${oferta.json.resultado.id}/respond`, { metodo: 'POST', cookie: bia.cookie, body: { aceitar: true } });

  const mercado = await req(s.base, '/api/v1/game/market/contracts', { cookie: ana.cookie });
  assert.equal(mercado.status, 200);
  assert.equal((await req(s.base, '/api/v1/game/market/contracts', { cookie: bia.cookie })).status, 403);
  const kit = mercado.json.ofertas.find(o => o.contrato === 'kit-redes');
  const aceita = await req(s.base, `/api/v1/game/agency/contracts/${kit.oferta}/accept`, { metodo: 'POST', cookie: ana.cookie, body: {} });
  assert.equal(aceita.status, 200);
  const k = aceita.json.resultado.id, caixa = aceita.json.estado.agencia.caixa;

  const dar = (cookie, etapa, jogador) => req(s.base, `/api/v1/game/contracts/${k}/assignments`, { metodo: 'POST', cookie, body: { etapa, jogador } });
  assert.equal((await dar(bia.cookie, 'formatos', ana.id)).status, 403);
  assert.equal((await dar(bia.cookie, 'pecas', bia.id)).status, 200);
  assert.equal((await dar(ana.cookie, 'formatos', ana.id)).status, 200);
  for (const [quem, etapa] of [[bia, 'pecas'], [ana, 'formatos']])
    assert.equal((await req(s.base, `/api/v1/game/contracts/${k}/stages/${etapa}/start`, { metodo: 'POST', cookie: quem.cookie, body: {} })).status, 200);
  const cedo = await req(s.base, `/api/v1/game/contracts/${k}/deliver`, { metodo: 'POST', cookie: ana.cookie, body: {} });
  assert.equal(cedo.status, 409); assert.equal(cedo.json.error.code, 'ETAPAS_FALTANDO');
  s.avancaMs(60 * 60e3);
  for (const [quem, etapa] of [[bia, 'pecas'], [ana, 'formatos']])
    assert.equal((await req(s.base, `/api/v1/game/contracts/${k}/stages/${etapa}/complete`, { metodo: 'POST', cookie: quem.cookie, body: {} })).status, 200);
  const entrega = await req(s.base, `/api/v1/game/contracts/${k}/deliver`, { metodo: 'POST', cookie: ana.cookie, body: {}, headers: { 'Idempotency-Key': 'entrega-kit' } });
  assert.equal(entrega.status, 200);
  assert.equal(entrega.json.resultado.pago, kit.valor);
  assert.equal(entrega.json.estado.agencia.caixa, caixa + kit.valor);
  const outra = await req(s.base, `/api/v1/game/contracts/${k}/deliver`, { metodo: 'POST', cookie: ana.cookie, body: {}, headers: { 'Idempotency-Key': 'entrega-kit' } });
  assert.equal(outra.json.estado.agencia.caixa, caixa + kit.valor);
  const painelBia = (await req(s.base, '/api/v1/game/agency', { cookie: bia.cookie })).json.agencia;
  assert.equal(painelBia.contratos[0].status, 'delivered'); assert.equal(painelBia.mercado, undefined);
  assert.equal(s.banco.prepare('select sum(balance) s from game_wallets').get().s, 0);
});
