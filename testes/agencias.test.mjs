// Fase 3: agências. Fundar, cargos e permissões, vagas, propostas com aceite, salários e saída.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { abrir } from '../servidor/banco.mjs';
import { criar } from '../servidor/jogo.mjs';
import { lancar } from '../servidor/dominio/carteira.mjs';

const cfg = JSON.parse(readFileSync(new URL('../config/jogo.json', import.meta.url), 'utf8'));
const H = 3600e3, DIA = 24 * H, T0 = Date.UTC(2026, 11, 11, 12);
// Fundar pede nível 20, reputação e conquistas; aqui só o dinheiro conta, para testar o resto.
const FACIL = { ...cfg, conquistas: [], agencias: { ...cfg.agencias, fundar: { ...cfg.agencias.fundar, nivel: 1, reputacao: 0, conquistas: 0 } } };

function partida({ config = FACIL } = {}) {
  const banco = abrir(':memory:'), p = { t: T0, banco };
  const jogo = criar({ banco, cfg: config, relogio: () => p.t, sorteio: () => 0.5, local: false });
  let n = 0;
  return Object.assign(p, {
    jogo,
    faz: (id, comando, dados = {}, chave = 'chave-' + ++n) => jogo.fazer(id, comando, dados, chave).resultado,
    ve: id => jogo.estado(id),
    creditos: id => jogo.estado(id).jogador.creditos,
    rico: (id, creditos) => lancar({ banco, id, agora: p.t }, creditos, 'test.adjustment', 'Ajuste de teste'),
    comeca(quem, profissao = 'designer') { const id = jogo.entrar('graao:' + quem, quem); p.faz(id, 'profissao', { profissao }); return id; },
    // Ana funda a Estúdio Ana com 5000 créditos: paga 1000 de taxa e põe 2000 no caixa.
    funda(dono, nome = 'Estúdio Ana') { p.rico(dono, 5000); return p.faz(dono, 'fundarAgencia', { nome, tipo: 'design', aceitoTermos: true }); },
    // Quem manda a proposta e quem aceita.
    contrata(chefe, quem, cargo = 'junior', salario = 50) {
      const { id } = p.faz(chefe, 'enviarOferta', { jogador: quem, cargo, salario });
      p.faz(quem, 'responderOferta', { id, aceitar: true });
      return p.ve(chefe).agencia.membros.find(m => m.jogador === quem).id;
    }
  });
}
const falha = (f, codigo) => assert.throws(f, e => { assert.equal(e.codigo, codigo, e.stack); return true; });
// Créditos não somem nem aparecem: o total das carteiras, contando as do sistema, é sempre zero.
const fecha = p => assert.equal(p.banco.prepare('select sum(balance) s from game_wallets').get().s, 0);

/* ---------- fundar ---------- */
test('fundar pede os requisitos do Documento Mestre e mostra o que falta', () => {
  const p = partida({ config: { ...cfg, conquistas: [] } }), ana = p.comeca('ana');
  const r = p.ve(ana).trabalho.requisitos;
  assert.equal(r.ok, false);
  assert.deepEqual([r.nivel.precisa, r.reputacao.precisa, r.capital.precisa, r.conquistas.precisa], [20, 500, 5000, 3]);
  assert.equal(r.semAgencia.ok, true);
  falha(() => p.faz(ana, 'fundarAgencia', { nome: 'Estúdio', tipo: 'design', aceitoTermos: true }), 'REQUISITOS');
});

test('fundar cobra a taxa, abre o caixa com o aporte e faz de quem fundou o CEO', () => {
  const p = partida(), ana = p.comeca('ana');
  p.rico(ana, 5000);
  falha(() => p.faz(ana, 'fundarAgencia', { nome: 'Estúdio Ana', tipo: 'design' }), 'TERMOS');
  p.faz(ana, 'fundarAgencia', { nome: '  Estúdio   Ana ', tipo: 'design', descricao: 'Design de marca.', aceitoTermos: true });
  const e = p.ve(ana);
  assert.equal(e.jogador.creditos, cfg.inicio.creditos + 5000 - 1000 - 2000);
  assert.equal(e.agencia.nome, 'Estúdio Ana'); assert.equal(e.agencia.slug, 'estudio-ana');
  assert.equal(e.agencia.cargo, 'ceo'); assert.equal(e.agencia.caixa, 2000);
  assert.deepEqual(e.agencia.membros.map(m => [m.nome, m.cargo, m.dono]), [['ana', 'ceo', true]]);
  assert.equal(e.trabalho.requisitos.semAgencia.ok, false);
  falha(() => p.faz(ana, 'fundarAgencia', { nome: 'Outra', tipo: 'design', aceitoTermos: true }), 'JA_TEM_AGENCIA');
  fecha(p);
});

test('nome de agência é limpo, validado e único', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia');
  p.rico(ana, 5000); p.rico(bia, 5000);
  for (const nome of ['ab', '<script>', 'x'.repeat(41), '---']) falha(() => p.faz(ana, 'fundarAgencia', { nome, tipo: 'design', aceitoTermos: true }), 'NOME_INVALIDO');
  falha(() => p.faz(ana, 'fundarAgencia', { nome: 'Boa', tipo: 'banco', aceitoTermos: true }), 'TIPO_INVALIDO');
  p.faz(ana, 'fundarAgencia', { nome: 'Pixel & Co.', tipo: 'design', aceitoTermos: true });
  falha(() => p.faz(bia, 'fundarAgencia', { nome: 'PIXEL CO', tipo: 'social', aceitoTermos: true }), 'NOME_EM_USO');
});

/* ---------- propostas e vínculo ---------- */
test('ninguém entra sem aceitar: a proposta espera, e recusar avisa quem mandou', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia');
  p.funda(ana);
  const { id } = p.faz(ana, 'enviarOferta', { jogador: bia, cargo: 'junior', salario: 40 });
  assert.equal(p.ve(bia).agencia, null);
  const o = p.ve(bia).trabalho.ofertas;
  assert.deepEqual(o.map(x => [x.agencia, x.cargo, x.salario]), [['Estúdio Ana', 'junior', 40]]);
  assert.match(p.ve(bia).avisos.lista[0].texto, /proposta/);
  falha(() => p.faz(ana, 'enviarOferta', { jogador: bia, cargo: 'junior', salario: 40 }), 'JA_TEM_PROPOSTA');
  falha(() => p.faz(ana, 'responderOferta', { id, aceitar: true }), 'NAO_ENCONTRADO');
  p.faz(bia, 'responderOferta', { id, aceitar: false });
  assert.equal(p.ve(bia).agencia, null);
  assert.match(p.ve(ana).avisos.lista[0].texto, /bia recusou/);
  falha(() => p.faz(bia, 'responderOferta', { id, aceitar: true }), 'JA_RESPONDIDA');
});

test('aceitar cria o vínculo; a proposta vence no prazo', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia'), caio = p.comeca('caio');
  p.funda(ana);
  p.contrata(ana, bia, 'pleno', 60);
  const e = p.ve(bia);
  assert.equal(e.agencia.nome, 'Estúdio Ana'); assert.equal(e.agencia.cargo, 'pleno');
  assert.equal(e.agencia.caixa, undefined, 'pleno não vê o caixa');
  assert.equal(e.agencia.membros.find(m => m.eu).salario, 60, 'cada um vê o próprio salário');
  assert.equal(e.agencia.membros.find(m => m.dono).salario, undefined, 'e não o dos outros');
  const { id } = p.faz(ana, 'enviarOferta', { jogador: caio, cargo: 'junior', salario: 10 });
  p.t += cfg.agencias.ofertas.dias * DIA;
  assert.equal(p.ve(caio).trabalho.ofertas.length, 0);
  falha(() => p.faz(caio, 'responderOferta', { id, aceitar: true }), 'JA_RESPONDIDA');
});

test('quem já está numa agência precisa sair antes de aceitar outra', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia'), caio = p.comeca('caio');
  p.funda(ana); p.funda(caio, 'Caio Mídia');
  p.contrata(ana, bia);
  const { id } = p.faz(caio, 'enviarOferta', { jogador: bia, cargo: 'junior', salario: 10 });
  falha(() => p.faz(bia, 'responderOferta', { id, aceitar: true }), 'JA_TEM_AGENCIA');
  p.faz(bia, 'sairDaAgencia');
  p.faz(bia, 'responderOferta', { id, aceitar: true });
  assert.equal(p.ve(bia).agencia.nome, 'Caio Mídia');
});

test('quem fecha o recrutamento ou bloqueou não recebe proposta, e some dos talentos', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia'), caio = p.comeca('caio');
  p.funda(ana);
  assert.deepEqual(p.jogo.talentos(ana).map(t => t.nome).sort(), ['bia', 'caio']);
  p.faz(bia, 'recrutamento', { aberto: false });
  falha(() => p.faz(ana, 'enviarOferta', { jogador: bia, cargo: 'junior', salario: 10 }), 'NAO_RECEBE');
  p.faz(caio, 'bloquear', { jogador: ana });
  falha(() => p.faz(ana, 'enviarOferta', { jogador: caio, cargo: 'junior', salario: 10 }), 'NAO_ENCONTRADO');
  assert.deepEqual(p.jogo.talentos(ana), []);
  falha(() => p.jogo.talentos(bia), 'SEM_AGENCIA');
});

/* ---------- cargos e permissões ---------- */
test('o cargo decide o que se pode fazer, e só se mexe em quem está abaixo', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia'), caio = p.comeca('caio'), duda = p.comeca('duda');
  p.funda(ana);
  const mBia = p.contrata(ana, bia, 'coordenador', 80), mCaio = p.contrata(ana, caio, 'junior', 30);
  // A coordenadora contrata, mas não mexe em cargos, não desliga e não vê o caixa.
  falha(() => p.faz(bia, 'mudarCargo', { membro: mCaio, cargo: 'pleno' }), 'SEM_PERMISSAO');
  falha(() => p.faz(bia, 'desligar', { membro: mCaio }), 'SEM_PERMISSAO');
  falha(() => p.faz(bia, 'depositar', { valor: 10 }), 'SEM_PERMISSAO');
  falha(() => p.faz(bia, 'enviarOferta', { jogador: duda, cargo: 'coordenador', salario: 10 }), 'CARGO_ACIMA');
  p.faz(bia, 'enviarOferta', { jogador: duda, cargo: 'pleno', salario: 10 });
  falha(() => p.faz(caio, 'enviarOferta', { jogador: duda, cargo: 'estagiario', salario: 10 }), 'SEM_PERMISSAO');
  // A CEO promove, mas não dá o próprio cargo nem mexe em si.
  p.faz(ana, 'mudarCargo', { membro: mBia, cargo: 'diretor', salario: 120 });
  assert.equal(p.ve(bia).agencia.cargo, 'diretor'); assert.match(p.ve(bia).avisos.lista[0].texto, /Diretor, com 120/);
  falha(() => p.faz(ana, 'mudarCargo', { membro: mBia, cargo: 'ceo' }), 'CARGO_ACIMA');
  falha(() => p.faz(ana, 'mudarCargo', { membro: p.ve(ana).agencia.meuVinculo, cargo: 'diretor' }), 'CARGO_ACIMA');
  // O diretor desliga quem está abaixo, mas não a CEO nem outro diretor.
  falha(() => p.faz(bia, 'desligar', { membro: p.ve(ana).agencia.meuVinculo }), 'CARGO_ACIMA');
  p.faz(bia, 'desligar', { membro: mCaio });
  assert.equal(p.ve(caio).agencia, null); assert.match(p.ve(caio).avisos.lista[0].texto, /desligado/);
  falha(() => p.faz(ana, 'mudarCargo', { membro: mCaio, cargo: 'pleno' }), 'NAO_ENCONTRADO');
});

test('salário tem teto e não pode ser negativo', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia');
  p.funda(ana);
  for (const salario of [-1, 1.5, cfg.agencias.salario.maximo + 1, '50']) falha(() => p.faz(ana, 'enviarOferta', { jogador: bia, cargo: 'junior', salario }), 'SALARIO_INVALIDO');
});

/* ---------- vagas e candidaturas ---------- */
test('vaga aberta aparece para todos; candidatura avisa quem contrata e vira proposta', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia'), caio = p.comeca('caio', 'copy');
  p.funda(ana);
  const { id: vaga } = p.faz(ana, 'publicarVaga', { titulo: 'Designer júnior', profissao: 'designer', cargo: 'junior', salario: 30 });
  const v = p.ve(bia).trabalho.vagas;
  assert.deepEqual(v.map(x => [x.agencia, x.titulo, x.salario, x.jaCandidatei]), [['Estúdio Ana', 'Designer júnior', 30, false]]);
  falha(() => p.faz(caio, 'candidatar', { vaga }), 'REQUISITOS');
  falha(() => p.faz(ana, 'candidatar', { vaga }), 'JA_E_MEMBRO');
  p.faz(bia, 'candidatar', { vaga, mensagem: 'Faço   logos.' });
  falha(() => p.faz(bia, 'candidatar', { vaga }), 'JA_CANDIDATOU');
  assert.equal(p.ve(bia).trabalho.vagas[0].jaCandidatei, true);
  const c = p.ve(ana).agencia.candidaturas;
  assert.deepEqual(c.map(x => [x.nome, x.mensagem]), [['bia', 'Faço logos.']]);
  assert.match(p.ve(ana).avisos.lista[0].texto, /bia se candidatou/);
  // Quem fechou o recrutamento ainda recebe a proposta da vaga a que se candidatou.
  p.faz(bia, 'recrutamento', { aberto: false });
  const { id } = p.faz(ana, 'enviarOferta', { jogador: bia, cargo: 'junior', salario: 30, vaga });
  assert.equal(p.ve(ana).agencia.candidaturas.length, 0);
  p.faz(bia, 'responderOferta', { id, aceitar: true });
  assert.equal(p.ve(bia).agencia.cargo, 'junior');
});

test('vaga pede cargo abaixo, tem limite e fecha recusando quem esperava', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia');
  p.funda(ana);
  const nova = (dados = {}) => p.faz(ana, 'publicarVaga', { titulo: 'Vaga boa', profissao: 'designer', cargo: 'pleno', salario: 10, ...dados });
  falha(() => nova({ cargo: 'ceo' }), 'CARGO_ACIMA');
  falha(() => nova({ profissao: 'astronauta' }), 'PROFISSAO_INVALIDA');
  falha(() => nova({ titulo: 'x' }), 'TITULO_INVALIDO');
  const { id } = nova();
  for (let i = 1; i < cfg.agencias.vagas.abertas; i++) nova();
  falha(() => nova(), 'LIMITE_VAGAS');
  p.faz(bia, 'candidatar', { vaga: id });
  p.faz(ana, 'fecharVaga', { id });
  assert.equal(p.ve(bia).trabalho.candidaturas[0].status, 'rejected');
  assert.ok(!p.ve(bia).trabalho.vagas.some(v => v.id === id));
  nova();
});

/* ---------- caixa e salários ---------- */
test('salário sai do caixa por dia vencido, mesmo com todos fora do jogo', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia');
  p.funda(ana); p.contrata(ana, bia, 'junior', 100);
  const antes = p.creditos(bia);
  p.t += DIA - 1; assert.equal(p.creditos(bia), antes, 'o dia ainda não fechou');
  p.t += 2 * DIA; // dois dias inteiros e um pouco
  assert.equal(p.creditos(bia), antes + 200);
  assert.equal(p.ve(ana).agencia.caixa, 2000 - 200);
  assert.equal(p.ve(ana).agencia.folha, 100);
  assert.ok(p.ve(bia).diario.some(d => /200 créditos de salário/.test(d.texto)));
  assert.equal(p.ve(bia).extrato[0].valor, 100);
  fecha(p);
});

test('sem caixa o salário atrasa, todos são avisados e ele sai quando entra dinheiro', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia');
  p.funda(ana); p.contrata(ana, bia, 'junior', 500);
  const antes = p.creditos(bia);
  p.t += 6 * DIA;
  assert.equal(p.creditos(bia), antes + 2000, 'só 4 dias couberam no caixa');
  assert.equal(p.ve(ana).agencia.caixa, 0);
  assert.equal(p.ve(bia).agencia.membros.find(m => m.eu).atrasado, true);
  assert.match(p.ve(bia).avisos.lista[0].texto, /sem caixa/);
  assert.match(p.ve(ana).avisos.lista[0].texto, /Falta caixa/);
  p.rico(ana, 1000);
  falha(() => p.faz(ana, 'depositar', { valor: 99999 }), 'SEM_CREDITOS');
  p.faz(ana, 'depositar', { valor: 1000 });
  assert.equal(p.creditos(bia), antes + 3000, 'os dois dias atrasados saem no depósito');
  assert.equal(p.ve(bia).agencia.membros.find(m => m.eu).atrasado, false);
  fecha(p);
});

test('o departamento sai do caixa; sem caixa, não abre', () => {
  const p = partida(), ana = p.comeca('ana');
  p.funda(ana);
  p.faz(ana, 'criarDepartamento', { tipo: 'criacao' });
  assert.equal(p.ve(ana).agencia.caixa, 2000 - 500);
  assert.deepEqual(p.ve(ana).agencia.departamentos.map(d => d.nome), ['Direção criativa']);
  falha(() => p.faz(ana, 'criarDepartamento', { tipo: 'criacao' }), 'JA_EXISTE');
  for (const tipo of ['conteudo', 'producao', 'tecnologia']) p.faz(ana, 'criarDepartamento', { tipo });
  assert.equal(p.ve(ana).agencia.caixa, 0);
  falha(() => p.faz(ana, 'criarDepartamento', { tipo: 'atendimento' }), 'CAIXA_BAIXO');
  fecha(p);
});

/* ---------- saída ---------- */
test('sair não tira o que foi ganho; quem fundou só fecha vazia e recebe o caixa', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia');
  p.funda(ana); p.contrata(ana, bia, 'junior', 100);
  p.t += DIA;
  const ganho = p.creditos(bia);
  falha(() => p.faz(ana, 'sairDaAgencia'), 'DONO_NAO_SAI');
  falha(() => p.faz(ana, 'fecharAgencia'), 'TEM_EQUIPE');
  falha(() => p.faz(bia, 'fecharAgencia'), 'SEM_PERMISSAO');
  p.faz(bia, 'sairDaAgencia');
  assert.equal(p.creditos(bia), ganho); assert.equal(p.ve(bia).agencia, null);
  assert.match(p.ve(ana).avisos.lista[0].texto, /bia saiu/);
  p.t += 3 * DIA;
  assert.equal(p.creditos(bia), ganho, 'quem saiu não recebe mais');
  const dono = p.creditos(ana), { sobra } = p.faz(ana, 'fecharAgencia');
  assert.equal(sobra, 1900);
  assert.equal(p.creditos(ana), dono + 1900);
  assert.equal(p.ve(ana).agencia, null); assert.equal(p.ve(ana).trabalho.requisitos.semAgencia.ok, true);
  fecha(p);
});

test('a jogada repetida com a mesma chave não paga nem contrata duas vezes', () => {
  const p = partida(), ana = p.comeca('ana'), bia = p.comeca('bia');
  p.funda(ana);
  p.faz(ana, 'depositar', { valor: 10 }, 'dep-1');
  p.faz(ana, 'depositar', { valor: 10 }, 'dep-1');
  assert.equal(p.ve(ana).agencia.caixa, 2010);
  const { id } = p.faz(ana, 'enviarOferta', { jogador: bia, cargo: 'junior', salario: 10 });
  p.faz(bia, 'responderOferta', { id, aceitar: true }, 'sim');
  p.faz(bia, 'responderOferta', { id, aceitar: true }, 'sim');
  assert.equal(p.ve(ana).agencia.membros.length, 2);
});
