// Fase 4: contratos coletivos. Aceitar, dividir as etapas, executar, terceirizar, entregar e receber.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { abrir } from '../servidor/banco.mjs';
import { criar } from '../servidor/jogo.mjs';
import { lancar } from '../servidor/dominio/carteira.mjs';

const cfg = JSON.parse(readFileSync(new URL('../config/jogo.json', import.meta.url), 'utf8'));
const MIN = 60e3, H = 60 * MIN, DIA = 24 * H, T0 = Date.UTC(2026, 11, 11, 12);
const FACIL = { ...cfg, conquistas: [], agencias: { ...cfg.agencias, fundar: { ...cfg.agencias.fundar, nivel: 1, reputacao: 0, conquistas: 0 } } };

function partida() {
  const banco = abrir(':memory:'), p = { t: T0, banco };
  const jogo = criar({ banco, cfg: FACIL, relogio: () => p.t, sorteio: () => 0.5, local: false });
  let n = 0;
  return Object.assign(p, {
    jogo,
    faz: (id, comando, dados = {}, chave = 'chave-' + ++n) => jogo.fazer(id, comando, dados, chave).resultado,
    ve: id => jogo.estado(id),
    rico: (id, creditos) => lancar({ banco, id, agora: p.t }, creditos, 'test.adjustment', 'Ajuste de teste'),
    comeca(quem, profissao = 'designer') { const id = jogo.entrar('graao:' + quem, quem); p.faz(id, 'profissao', { profissao }); return id; },
    funda(dono) { p.rico(dono, 5000); return p.faz(dono, 'fundarAgencia', { nome: 'Estúdio Ana', tipo: 'design', aceitoTermos: true }); },
    contrata(chefe, quem, cargo = 'junior') {
      const { id } = p.faz(chefe, 'enviarOferta', { jogador: quem, cargo, salario: 0 });
      p.faz(quem, 'responderOferta', { id, aceitar: true });
    },
    // A primeira oferta do mercado de um contrato do catálogo.
    oferta: (id, contrato) => p.ve(id).agencia.mercado.ofertas.find(o => o.contrato === contrato),
    contrato: (id, k) => p.ve(id).agencia.contratos.find(x => x.id === k),
    caixa: id => p.ve(id).agencia.caixa
  });
}
const falha = (f, codigo) => assert.throws(f, e => { assert.equal(e.codigo, codigo, e.stack); return true; });
const fecha = p => assert.equal(p.banco.prepare('select sum(balance) s from game_wallets').get().s, 0);
// Uma agência de design com Ana (CEO) e Bia (júnior), as duas designers, com um Kit de redes sociais aceito.
function comKit() {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia');
  p.funda(ana); p.contrata(ana, bia);
  const o = p.oferta(ana, 'kit-redes');
  assert.ok(o, 'o mercado de uma agência de design nível 1 tem kit de redes');
  const { id } = p.faz(ana, 'aceitarContrato', { oferta: o.oferta });
  return { p, ana, bia, o, k: id };
}

test('o mercado mostra contratos do nível da agência, iguais o dia todo, e só para quem cuida dos contratos', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia');
  p.funda(ana); p.contrata(ana, bia);
  const m = p.ve(ana).agencia.mercado;
  assert.equal(m.ofertas.length, cfg.contratos.mercado);
  assert.ok(m.ofertas.every(o => o.nivel === 1));
  assert.equal(m.limite, cfg.contratos.ativos[0]);
  assert.deepEqual(p.jogo.mercado(ana).ofertas, m.ofertas);
  p.t += 3 * H;
  assert.deepEqual(p.ve(ana).agencia.mercado.ofertas.map(o => o.oferta), m.ofertas.map(o => o.oferta));
  assert.deepEqual(m.ofertas.find(o => o.contrato === 'gestao-mensal').faltam, ['social']);
  assert.equal(p.ve(bia).agencia.mercado, undefined);
  falha(() => p.jogo.mercado(bia), 'SEM_PERMISSAO');
  p.t += DIA;
  assert.notDeepEqual(p.ve(ana).agencia.mercado.ofertas.map(o => o.oferta), m.ofertas.map(o => o.oferta));
});

test('aceitar pede permissão, equipe mínima, limite de contratos e oferta do dia', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia');
  p.funda(ana);
  // Sozinha, Ana não pega a Gestão mensal, que pede equipe de 2.
  falha(() => p.faz(ana, 'aceitarContrato', { oferta: p.oferta(ana, 'gestao-mensal').oferta }), 'EQUIPE_PEQUENA');
  p.contrata(ana, bia);
  const kit = p.oferta(ana, 'kit-redes');
  falha(() => p.faz(bia, 'aceitarContrato', { oferta: kit.oferta }), 'SEM_PERMISSAO');
  falha(() => p.faz(ana, 'aceitarContrato', { oferta: 'inventada' }), 'NAO_ENCONTRADO');
  const { id } = p.faz(ana, 'aceitarContrato', { oferta: kit.oferta });
  falha(() => p.faz(ana, 'aceitarContrato', { oferta: kit.oferta }), 'NAO_ENCONTRADO');
  const k = p.contrato(ana, id);
  assert.equal(k.valor, kit.valor); assert.equal(k.cliente, kit.cliente); assert.equal(k.prazo, T0 + 24 * H); assert.equal(k.status, 'active');
  assert.deepEqual(k.etapas.map(e => e.status), ['free', 'free']);
  assert.ok(p.ve(bia).agencia.contratos.some(x => x.id === id), 'a equipe toda vê o contrato');
  assert.ok(p.ve(bia).avisos.lista.some(a => a.texto.includes('aceitou Kit de redes sociais')));
  assert.ok(!p.ve(ana).agencia.mercado.ofertas.some(o => o.oferta === kit.oferta), 'a oferta aceita sai do mercado');
  p.faz(ana, 'aceitarContrato', { oferta: p.oferta(ana, 'gestao-mensal').oferta });
  falha(() => p.faz(ana, 'aceitarContrato', { oferta: p.ve(ana).agencia.mercado.ofertas[0].oferta }), 'LIMITE_CONTRATOS');
  // A oferta de ontem não vale hoje.
  p.t += DIA;
  falha(() => p.faz(ana, 'aceitarContrato', { oferta: kit.oferta }), 'NAO_ENCONTRADO');
});

test('as etapas vão para quem tem a profissão, uma por pessoa, e só quem cuida dá etapa aos outros', () => {
  const { p, ana, bia, k } = comKit(), caio = p.comeca('caio', 'copy');
  p.contrata(ana, caio);
  falha(() => p.faz(ana, 'atribuirEtapa', { contrato: k, etapa: 'pecas', jogador: caio }), 'PROFISSAO_ERRADA');
  falha(() => p.faz(ana, 'atribuirEtapa', { contrato: k, etapa: 'nada', jogador: bia }), 'NAO_ENCONTRADO');
  falha(() => p.faz(bia, 'atribuirEtapa', { contrato: k, etapa: 'pecas', jogador: ana }), 'SEM_PERMISSAO');
  p.faz(bia, 'atribuirEtapa', { contrato: k, etapa: 'pecas', jogador: bia });
  falha(() => p.faz(ana, 'atribuirEtapa', { contrato: k, etapa: 'formatos', jogador: bia }), 'SEM_CAPACIDADE');
  falha(() => p.faz(bia, 'atribuirEtapa', { contrato: k, etapa: 'pecas', jogador: bia }), 'JA_ATRIBUIDA');
  p.faz(ana, 'atribuirEtapa', { contrato: k, etapa: 'formatos', jogador: ana });
  const etapas = p.contrato(ana, k).etapas;
  assert.deepEqual(etapas.map(e => [e.codigo, e.status, e.responsavel]), [['pecas', 'assigned', 'bia'], ['formatos', 'assigned', 'ana']]);
  assert.deepEqual(p.ve(bia).etapas.map(e => [e.etapa, e.status, e.agencia]), [['pecas', 'assigned', 'Estúdio Ana']]);
  // Quem cuida troca a pessoa enquanto a etapa não começou.
  p.faz(ana, 'liberarEtapa', { contrato: k, etapa: 'formatos' });
  p.faz(ana, 'atribuirEtapa', { contrato: k, etapa: 'pecas', jogador: ana });
  assert.deepEqual(p.ve(bia).etapas, []);
  assert.equal(p.contrato(ana, k).etapas[0].responsavel, 'ana');
});

test('a etapa gasta energia, corre no tempo do servidor e dá XP na trilha de quem fez', () => {
  const { p, ana, bia, k } = comKit();
  p.faz(ana, 'atribuirEtapa', { contrato: k, etapa: 'pecas', jogador: bia });
  falha(() => p.faz(bia, 'concluirEtapa', { contrato: k, etapa: 'pecas' }), 'NAO_ENCONTRADO');
  falha(() => p.faz(ana, 'iniciarEtapa', { contrato: k, etapa: 'pecas' }), 'NAO_ENCONTRADO');
  const energia = p.ve(bia).jogador.energia.valor, xp = p.ve(bia).jogador.xp;
  const { termina } = p.faz(bia, 'iniciarEtapa', { contrato: k, etapa: 'pecas' });
  assert.equal(termina, T0 + 60 * MIN);
  assert.equal(p.ve(bia).jogador.energia.valor, energia - 10);
  p.t += 59 * MIN;
  falha(() => p.faz(bia, 'concluirEtapa', { contrato: k, etapa: 'pecas' }), 'AINDA_NAO');
  falha(() => p.faz(ana, 'atribuirEtapa', { contrato: k, etapa: 'pecas', jogador: ana }), 'ETAPA_OCUPADA');
  p.t += MIN;
  const r = p.faz(bia, 'concluirEtapa', { contrato: k, etapa: 'pecas' });
  assert.deepEqual([r.xp, r.faltam, r.pago], [15, 1, 0]);
  assert.equal(p.ve(bia).jogador.xp, xp + 15);
  assert.equal(p.ve(bia).jogador.trilhas.designer, 15);
  assert.equal(p.contrato(ana, k).etapas[0].status, 'done');
  falha(() => p.faz(ana, 'liberarEtapa', { contrato: k, etapa: 'pecas' }), 'NAO_ENCONTRADO');
  assert.ok(p.ve(ana).avisos.lista.some(a => a.texto.includes('concluiu Criar as peças')));
});

test('entregar antes da hora não dá; entregue, o pagamento entra no caixa e a nota vira reputação', () => {
  const { p, ana, bia, o, k } = comKit();
  falha(() => p.faz(ana, 'entregarContrato', { contrato: k }), 'ETAPAS_FALTANDO');
  p.faz(ana, 'atribuirEtapa', { contrato: k, etapa: 'pecas', jogador: bia });
  p.faz(ana, 'atribuirEtapa', { contrato: k, etapa: 'formatos', jogador: ana });
  p.faz(bia, 'iniciarEtapa', { contrato: k, etapa: 'pecas' });
  p.faz(ana, 'iniciarEtapa', { contrato: k, etapa: 'formatos' });
  p.t += 30 * MIN;
  p.faz(ana, 'concluirEtapa', { contrato: k, etapa: 'formatos' });
  falha(() => p.faz(ana, 'entregarContrato', { contrato: k }), 'ETAPAS_FALTANDO');
  p.t += 30 * MIN;
  p.faz(bia, 'concluirEtapa', { contrato: k, etapa: 'pecas' });
  assert.equal(p.contrato(ana, k).pronto, true);
  falha(() => p.faz(bia, 'entregarContrato', { contrato: k }), 'SEM_PERMISSAO');
  const caixa = p.caixa(ana), r = p.faz(ana, 'entregarContrato', { contrato: k });
  assert.deepEqual([r.pago, r.multa, r.nota, r.reputacao], [o.valor, 0, 5, 20]);
  assert.equal(p.caixa(ana), caixa + o.valor);
  const e = p.ve(ana).agencia;
  assert.equal(e.reputacao, 20);
  assert.deepEqual([e.contratos[0].status, e.contratos[0].nota, e.contratos[0].pago], ['delivered', 5, o.valor]);
  assert.ok(e.extrato.some(x => x.valor === o.valor && x.texto.startsWith('Kit de redes sociais')));
  falha(() => p.faz(ana, 'entregarContrato', { contrato: k }), 'NAO_ENCONTRADO');
  fecha(p);
});

test('atraso tira uma parte do valor e da nota, nunca tudo', () => {
  const { p, ana, bia, o, k } = comKit();
  p.faz(ana, 'atribuirEtapa', { contrato: k, etapa: 'pecas', jogador: bia });
  p.faz(ana, 'atribuirEtapa', { contrato: k, etapa: 'formatos', jogador: ana });
  p.faz(bia, 'iniciarEtapa', { contrato: k, etapa: 'pecas' });
  p.faz(ana, 'iniciarEtapa', { contrato: k, etapa: 'formatos' });
  p.t += 24 * H + 10 * DIA;
  p.faz(bia, 'concluirEtapa', { contrato: k, etapa: 'pecas' });
  p.faz(ana, 'concluirEtapa', { contrato: k, etapa: 'formatos' });
  const r = p.faz(ana, 'entregarContrato', { contrato: k });
  assert.equal(r.multa, cfg.contratos.atraso.maximo);
  assert.equal(r.pago, Math.round(o.valor * (1 - cfg.contratos.atraso.maximo)));
  assert.equal(r.nota, 2);
  assert.equal(r.reputacao, 8);
  fecha(p);
});

test('reputação sobe o nível da agência, que abre contratos maiores', () => {
  const p = partida(), ana = p.comeca('ana');
  p.funda(ana);
  const a = p.ve(ana).agencia;
  assert.deepEqual([a.nivel, a.proximoNivel], [1, cfg.contratos.niveis[1]]);
  p.banco.prepare('update game_agencies set reputation = ? where id = ?').run(cfg.contratos.niveis[1] - 5, a.id);
  const k = p.faz(ana, 'aceitarContrato', { oferta: p.oferta(ana, 'kit-redes').oferta }).id;
  for (const etapa of ['pecas', 'formatos']) {
    p.faz(ana, 'atribuirEtapa', { contrato: k, etapa, jogador: ana });
    p.faz(ana, 'iniciarEtapa', { contrato: k, etapa });
    p.t += 60 * MIN;
    p.faz(ana, 'concluirEtapa', { contrato: k, etapa });
  }
  assert.equal(p.faz(ana, 'entregarContrato', { contrato: k }).nivel, 2);
  assert.equal(p.ve(ana).agencia.nivel, 2);
  assert.equal(p.ve(ana).agencia.mercado.limite, cfg.contratos.ativos[1]);
  assert.ok(p.ve(ana).diario.some(d => d.texto.includes('chegou ao nível 2')));
});

test('terceirizar reserva o valor no caixa; quem é de fora aceita, faz e recebe; recusar devolve', () => {
  const { p, ana, bia, k } = comKit(), lia = p.comeca('lia'), leo = p.comeca('leo', 'copy'), max = Math.floor(p.contrato(ana, k).valor * cfg.contratos.terceirizar.maximo);
  falha(() => p.faz(ana, 'terceirizarEtapa', { contrato: k, etapa: 'pecas', jogador: bia, valor: 100 }), 'JA_E_MEMBRO');
  falha(() => p.faz(ana, 'terceirizarEtapa', { contrato: k, etapa: 'pecas', jogador: leo, valor: 100 }), 'PROFISSAO_ERRADA');
  falha(() => p.faz(ana, 'terceirizarEtapa', { contrato: k, etapa: 'pecas', jogador: lia, valor: max + 1 }), 'VALOR_INVALIDO');
  falha(() => p.faz(bia, 'terceirizarEtapa', { contrato: k, etapa: 'pecas', jogador: lia, valor: 100 }), 'SEM_PERMISSAO');
  const caixa = p.caixa(ana);
  p.faz(ana, 'terceirizarEtapa', { contrato: k, etapa: 'pecas', jogador: lia, valor: 100 });
  assert.equal(p.caixa(ana), caixa - 100);
  assert.deepEqual(p.ve(lia).etapas.map(e => [e.etapa, e.status, e.externo, e.valor]), [['pecas', 'invited', true, 100]]);
  assert.ok(p.ve(lia).avisos.lista.some(a => a.texto.includes('por 100 créditos')));
  falha(() => p.faz(lia, 'iniciarEtapa', { contrato: k, etapa: 'pecas' }), 'NAO_ENCONTRADO');
  // Recusar devolve ao caixa.
  p.faz(lia, 'responderEtapa', { contrato: k, etapa: 'pecas', aceitar: false });
  assert.equal(p.caixa(ana), caixa);
  assert.equal(p.contrato(ana, k).etapas[0].status, 'free');
  // De novo, aceitando.
  p.faz(ana, 'terceirizarEtapa', { contrato: k, etapa: 'pecas', jogador: lia, valor: 100 });
  p.faz(lia, 'responderEtapa', { contrato: k, etapa: 'pecas', aceitar: true });
  const creditos = p.ve(lia).jogador.creditos;
  p.faz(lia, 'iniciarEtapa', { contrato: k, etapa: 'pecas' });
  p.t += 60 * MIN;
  assert.equal(p.faz(lia, 'concluirEtapa', { contrato: k, etapa: 'pecas' }).pago, 100);
  assert.equal(p.ve(lia).jogador.creditos, creditos + 100);
  assert.equal(p.caixa(ana), caixa - 100);
  const e = p.contrato(ana, k).etapas[0];
  assert.deepEqual([e.status, e.externo, e.valor, e.responsavel], ['done', true, 100, 'lia']);
  assert.equal(p.contrato(bia, k).etapas[0].valor, undefined, 'só quem cuida vê o valor');
  fecha(p);
});

test('desistir custa reputação, cancela as etapas e devolve o reservado; quem sai larga a etapa', () => {
  const { p, ana, bia, k } = comKit(), lia = p.comeca('lia');
  p.banco.prepare('update game_agencies set reputation = 100').run();
  p.faz(ana, 'atribuirEtapa', { contrato: k, etapa: 'pecas', jogador: bia });
  p.faz(bia, 'iniciarEtapa', { contrato: k, etapa: 'pecas' });
  p.faz(bia, 'sairDaAgencia');
  assert.equal(p.contrato(ana, k).etapas[0].status, 'free', 'quem saiu largou a etapa');
  assert.deepEqual(p.ve(bia).etapas, []);
  const caixa = p.caixa(ana);
  p.faz(ana, 'terceirizarEtapa', { contrato: k, etapa: 'formatos', jogador: lia, valor: 50 });
  falha(() => p.faz(ana, 'fecharAgencia'), 'CONTRATO_ATIVO');
  const r = p.faz(ana, 'desistirContrato', { contrato: k });
  assert.equal(r.perda, Math.round(20 * cfg.contratos.desistir.reputacao));
  assert.equal(p.ve(ana).agencia.reputacao, 100 - r.perda);
  assert.equal(p.caixa(ana), caixa);
  assert.deepEqual(p.ve(lia).etapas, []);
  assert.equal(p.ve(ana).agencia.contratos[0].status, 'abandoned');
  p.faz(ana, 'fecharAgencia');
  fecha(p);
});

test('a mesma jogada repetida não paga duas vezes', () => {
  const { p, ana, bia, o, k } = comKit();
  for (const [quem, etapa] of [[bia, 'pecas'], [ana, 'formatos']]) {
    p.faz(ana, 'atribuirEtapa', { contrato: k, etapa, jogador: quem });
    p.faz(quem, 'iniciarEtapa', { contrato: k, etapa });
  }
  p.t += H;
  p.faz(bia, 'concluirEtapa', { contrato: k, etapa: 'pecas' });
  p.faz(ana, 'concluirEtapa', { contrato: k, etapa: 'formatos' });
  const caixa = p.caixa(ana);
  const r1 = p.faz(ana, 'entregarContrato', { contrato: k }, 'entrega-1'), r2 = p.faz(ana, 'entregarContrato', { contrato: k }, 'entrega-1');
  assert.deepEqual(r1, r2);
  assert.equal(p.caixa(ana), caixa + o.valor);
  fecha(p);
});
