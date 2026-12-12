// Agências: fundação, caixa, departamentos, cargos e permissões, vagas, candidaturas, propostas, salários e saída.
// Regras do Documento Mestre (seção 10): ninguém é contratado sem aceitar; os cargos dão permissões, iguais para todas as
// agências; o caixa da agência é separado do bolso de quem joga; sair não tira o que já foi ganho; ninguém vai à falência
// por ficar fora: salário sem caixa fica atrasado e todos são avisados.
import { randomUUID } from 'node:crypto';
import { R, DIA, exige, perfilDe, registrar, registrarPara, avisar, inicioDoDia, limpar } from './base.mjs';
import { abrirCarteiraDaAgencia, carteiraDaAgencia, carteiraDoJogador, extratoDe, lancar, saldo, saldoDe, transferir } from './carteira.mjs';
import { minhas as conquistasDe } from './conquistas.mjs';
import { bloqueio } from './social.mjs';

/* ---------- consultas ---------- */
const A = c => c.cfg.agencias;
export const cargo = (c, id) => A(c).cargos.find(x => x.id === id);
const pode = (c, m, permissao) => !!m && cargo(c, m.position_code).permissoes.includes(permissao);
// O vínculo ativo de alguém, com a agência.
export const vinculoDe = (c, quem) => c.banco.prepare(`select m.*, a.name agency_name, a.owner_player_id owner from game_agency_members m join game_agencies a on a.id = m.agency_id where m.player_id = ? and m.status = 'active'`).get(quem) ?? null;
const meu = c => vinculoDe(c, c.id);
const agencia = (c, id) => c.banco.prepare('select * from game_agencies where id = ?').get(id);
const nomeDe = (c, quem) => c.banco.prepare('select display_name_snapshot n from game_profiles where id = ?').get(quem)?.n ?? '';
// O nome da agência de alguém, para os outros verem.
export const agenciaDe = (c, quem) => vinculoDe(c, quem)?.agency_name ?? null;

function comPermissao(c, permissao) {
  const m = meu(c);
  exige(m, 'SEM_AGENCIA', 'Você não está numa agência.', 404);
  exige(pode(c, m, permissao), 'SEM_PERMISSAO', 'Seu cargo não permite isso.', 403);
  return m;
}
// Quem pode cuidar de algo na agência recebe o aviso.
function avisarQuemPode(c, agenciaId, permissao, tipo, texto, dados) {
  for (const m of c.banco.prepare(`select * from game_agency_members where agency_id = ? and status = 'active'`).all(agenciaId))
    if (pode(c, m, permissao) && m.player_id !== c.id) avisar(c, m.player_id, tipo, texto, dados);
}
const membroDaMinha = (c, m, id) => {
  const alvo = c.banco.prepare(`select * from game_agency_members where id = ? and agency_id = ? and status = 'active'`).get(String(id ?? ''), m.agency_id);
  exige(alvo, 'NAO_ENCONTRADO', 'Esta pessoa não está na agência.', 404);
  return alvo;
};
// Só se mexe em quem está abaixo, e só se dá cargo abaixo do próprio.
function abaixo(c, m, codigo, mensagem) {
  const novo = cargo(c, codigo);
  exige(novo, 'CARGO_INVALIDO', 'Este cargo não existe.', 400);
  exige(novo.grau < cargo(c, m.position_code).grau, 'CARGO_ACIMA', mensagem ?? 'Você só pode dar cargos abaixo do seu.', 403);
  return novo;
}
const salarioValido = (c, s) => exige(Number.isInteger(s) && s >= 0 && s <= A(c).salario.maximo, 'SALARIO_INVALIDO', `O salário vai de 0 a ${A(c).salario.maximo} créditos por dia.`, 400);
const slugDe = nome => nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/* ---------- requisitos para fundar ---------- */
export function requisitos(c) {
  const f = A(c).fundar, p = perfilDe(c), item = (tem, precisa) => ({ tem, precisa, ok: tem >= precisa });
  const r = {
    nivel: item(R.nivelDe(c.cfg, p.general_xp), f.nivel),
    reputacao: item(p.reputation, f.reputacao),
    capital: item(saldo(c), f.capital),
    conquistas: item(conquistasDe(c).length, f.conquistas),
    semAgencia: { ok: !meu(c) }
  };
  return { ...r, ok: Object.values(r).every(x => x.ok), taxa: f.taxa, aporte: f.aporte };
}

/* ---------- salários ---------- */
// Paga os dias de salário vencidos da agência de quem joga. Roda antes de cada jogada e ao abrir o jogo: quem fica fora
// recebe tudo quando alguém da agência voltar. Sem caixa, o salário fica atrasado (nunca negativo) e todos são avisados.
export function acertar(c) {
  const m = meu(c);
  if (!m) return;
  const a = agencia(c, m.agency_id), caixa = carteiraDaAgencia(a.id);
  for (const v of c.banco.prepare(`select * from game_agency_members where agency_id = ? and status = 'active' and salary > 0 and paid_until + ? <= ?`).all(a.id, DIA, c.agora)) {
    let ate = v.paid_until, pago = 0, atrasado = v.late_since;
    while (ate + DIA <= c.agora) {
      if (saldoDe(c, caixa) < v.salary) {
        if (!atrasado) {
          atrasado = c.agora;
          avisar(c, v.player_id, 'agency.salary_late', `A agência ${a.name} está sem caixa para pagar seu salário. Ele fica guardado até entrar dinheiro.`, { agencia: a.id });
          avisarQuemPode(c, a.id, 'financeiro.ver', 'agency.salary_late', `Falta caixa para pagar o salário de ${nomeDe(c, v.player_id)}.`, { agencia: a.id });
        }
        break;
      }
      transferir(c, { de: caixa, para: carteiraDoJogador(v.player_id), quanto: v.salary, motivo: 'agency.salary', texto: `Salário: ${nomeDe(c, v.player_id)} (${a.name})`, origem: `${v.id}:${ate}` });
      ate += DIA; pago += v.salary; atrasado = null;
    }
    c.banco.prepare('update game_agency_members set paid_until = ?, late_since = ? where id = ?').run(ate, atrasado, v.id);
    if (pago) registrarPara(c, v.player_id, 'agency.salary', `Você recebeu ${pago} créditos de salário de ${a.name}.`, { agencia: a.id, pago });
  }
}

function encerrarVinculo(c, v, status) {
  c.banco.prepare('update game_agency_members set status = ?, left_at = ?, ended_by = ? where id = ?').run(status, c.agora, c.id, v.id);
}
// Propostas pendentes que passaram do prazo deixam de valer.
const expirar = c => c.banco.prepare(`update game_agency_offers set status = 'expired' where status = 'pending' and expires_at <= ?`).run(c.agora);

/* ---------- jogadas ---------- */
export const comandos = {
  fundarAgencia(c, { nome, tipo, descricao = '', aceitoTermos }) {
    exige(aceitoTermos === true, 'TERMOS', 'Leia e aceite os termos de gestão para fundar.', 400);
    const r = requisitos(c), f = A(c).fundar;
    exige(r.semAgencia.ok, 'JA_TEM_AGENCIA', 'Saia da sua agência antes de fundar outra.');
    exige(r.nivel.ok, 'REQUISITOS', `Fundar pede nível ${f.nivel}.`);
    exige(r.reputacao.ok, 'REQUISITOS', `Fundar pede ${f.reputacao} de reputação.`);
    exige(r.capital.ok, 'REQUISITOS', `Fundar pede ${f.capital} créditos guardados.`);
    exige(r.conquistas.ok, 'REQUISITOS', `Fundar pede ${f.conquistas} conquistas.`);
    const t = A(c).tipos.find(x => x.id === tipo);
    exige(t, 'TIPO_INVALIDO', 'Escolha o tipo de agência.', 400);
    const n = limpar(nome), d = limpar(descricao), { min, max } = A(c).nome;
    exige(n.length >= min && n.length <= max && /^[\p{L}\p{N}][\p{L}\p{N} &.'-]*$/u.test(n), 'NOME_INVALIDO', `O nome tem de ${min} a ${max} letras, números, espaço, &, ponto, apóstrofo ou hífen.`, 400);
    exige(d.length <= A(c).descricao.max, 'DESCRICAO_LONGA', `A descrição tem até ${A(c).descricao.max} letras.`, 400);
    const slug = slugDe(n);
    exige(slug.length >= min, 'NOME_INVALIDO', 'O nome precisa ter letras ou números.', 400);
    exige(!c.banco.prepare('select 1 from game_agencies where slug = ?').get(slug), 'NOME_EM_USO', 'Já existe uma agência com este nome.');
    const id = randomUUID();
    c.banco.prepare('insert into game_agencies (id, owner_player_id, name, slug, description, agency_type, created_at) values (?, ?, ?, ?, ?, ?, ?)').run(id, c.id, n, slug, d, t.id, c.agora);
    abrirCarteiraDaAgencia(c, id);
    lancar(c, -f.taxa, 'agency.founded', `Fundação de ${n}`, id);
    transferir(c, { de: carteiraDoJogador(c.id), para: carteiraDaAgencia(id), quanto: f.aporte, motivo: 'agency.capital', texto: `Capital inicial de ${n}`, origem: id });
    c.banco.prepare(`insert into game_agency_members (id, agency_id, player_id, position_code, joined_at, paid_until) values (?, ?, ?, 'ceo', ?, ?)`).run(randomUUID(), id, c.id, c.agora, c.agora);
    registrar(c, 'agency.created', `Você fundou a ${n}.`, { agencia: id });
    return { id, slug };
  },

  editarAgencia(c, { descricao }) {
    const m = comPermissao(c, 'agencia.editar'), d = limpar(descricao);
    exige(d.length <= A(c).descricao.max, 'DESCRICAO_LONGA', `A descrição tem até ${A(c).descricao.max} letras.`, 400);
    c.banco.prepare('update game_agencies set description = ? where id = ?').run(d, m.agency_id);
    registrar(c, 'agency.updated', null, { agencia: m.agency_id });
  },

  // Do bolso de quem joga para o caixa da agência. O caminho contrário não existe: o dono não saca o resultado.
  depositar(c, { valor }) {
    const m = comPermissao(c, 'financeiro.depositar');
    exige(Number.isInteger(valor) && valor > 0, 'VALOR_INVALIDO', 'Diga quanto depositar.', 400);
    transferir(c, { de: carteiraDoJogador(c.id), para: carteiraDaAgencia(m.agency_id), quanto: valor, motivo: 'agency.deposit', texto: `Depósito na ${m.agency_name}` });
    registrar(c, 'agency.deposit', `Você depositou ${valor} créditos na ${m.agency_name}.`, { agencia: m.agency_id, valor });
  },

  criarDepartamento(c, { tipo }) {
    const m = comPermissao(c, 'departamentos.gerir'), t = A(c).departamentos.tipos.find(x => x.id === tipo);
    exige(t, 'TIPO_INVALIDO', 'Este departamento não existe.', 400);
    exige(!c.banco.prepare('select 1 from game_agency_departments where agency_id = ? and department_type = ?').get(m.agency_id, t.id), 'JA_EXISTE', 'A agência já tem este departamento.');
    const id = randomUUID();
    transferir(c, { de: carteiraDaAgencia(m.agency_id), para: 'sistema-consumo', quanto: A(c).departamentos.custo, motivo: 'agency.department', texto: `Departamento: ${t.nome}`, origem: id, falta: ['CAIXA_BAIXO', 'O caixa da agência não cobre isso.'] });
    c.banco.prepare('insert into game_agency_departments (id, agency_id, department_type, created_at) values (?, ?, ?, ?)').run(id, m.agency_id, t.id, c.agora);
    registrar(c, 'agency.department_created', `A ${m.agency_name} abriu o departamento ${t.nome}.`, { agencia: m.agency_id, tipo: t.id });
    return { id };
  },

  publicarVaga(c, { titulo, profissao, cargo: codigo, salario, nivelMinimo = 1 }) {
    const m = comPermissao(c, 'vagas.gerir'), v = A(c).vagas, t = limpar(titulo);
    exige(t.length >= 3 && t.length <= v.titulo, 'TITULO_INVALIDO', `O título tem de 3 a ${v.titulo} letras.`, 400);
    exige(c.cfg.profissoes.some(p => p.id === profissao), 'PROFISSAO_INVALIDA', 'Esta profissão não existe.', 400);
    abaixo(c, m, codigo, 'A vaga precisa ser para um cargo abaixo do seu.');
    salarioValido(c, salario);
    exige(Number.isInteger(nivelMinimo) && nivelMinimo >= 1 && nivelMinimo <= 100, 'NIVEL_INVALIDO', 'Nível mínimo inválido.', 400);
    const { n } = c.banco.prepare(`select count(*) n from game_agency_jobs where agency_id = ? and status = 'open' and expires_at > ?`).get(m.agency_id, c.agora);
    exige(n < v.abertas, 'LIMITE_VAGAS', `A agência pode ter até ${v.abertas} vagas abertas.`);
    const id = randomUUID();
    c.banco.prepare('insert into game_agency_jobs (id, agency_id, title, profession, position_code, salary, min_level, created_by, created_at, expires_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(id, m.agency_id, t, profissao, codigo, salario, nivelMinimo, c.id, c.agora, c.agora + v.dias * DIA);
    registrar(c, 'agency.job_published', null, { agencia: m.agency_id, vaga: id });
    return { id };
  },

  fecharVaga(c, { id }) {
    const m = comPermissao(c, 'vagas.gerir'), j = c.banco.prepare(`select * from game_agency_jobs where id = ? and agency_id = ? and status = 'open'`).get(String(id ?? ''), m.agency_id);
    exige(j, 'NAO_ENCONTRADO', 'Esta vaga não existe.', 404);
    c.banco.prepare(`update game_agency_jobs set status = 'closed' where id = ?`).run(j.id);
    c.banco.prepare(`update game_agency_applications set status = 'rejected' where job_id = ? and status = 'pending'`).run(j.id);
    registrar(c, 'agency.job_closed', null, { agencia: m.agency_id, vaga: j.id });
  },

  candidatar(c, { vaga, mensagem = '' }) {
    const j = c.banco.prepare(`select j.*, a.name agency_name, a.owner_player_id owner from game_agency_jobs j join game_agencies a on a.id = j.agency_id where j.id = ? and j.status = 'open' and j.expires_at > ? and a.status = 'active'`).get(String(vaga ?? ''), c.agora);
    exige(j && !bloqueio(c, j.owner), 'NAO_ENCONTRADO', 'Esta vaga não está aberta.', 404);
    exige(meu(c)?.agency_id !== j.agency_id, 'JA_E_MEMBRO', 'Você já está nesta agência.');
    const p = perfilDe(c), texto = limpar(mensagem);
    exige(p.primary_profession === j.profession, 'REQUISITOS', 'Esta vaga é para outra profissão.');
    exige(R.nivelDe(c.cfg, p.general_xp) >= j.min_level, 'REQUISITOS', `Esta vaga pede nível ${j.min_level}.`);
    exige(texto.length <= A(c).candidaturas.mensagem, 'MENSAGEM_LONGA', `A mensagem tem até ${A(c).candidaturas.mensagem} letras.`, 400);
    exige(!c.banco.prepare('select 1 from game_agency_applications where job_id = ? and player_id = ?').get(j.id, c.id), 'JA_CANDIDATOU', 'Você já se candidatou a esta vaga.');
    const { n } = c.banco.prepare('select count(*) n from game_agency_applications where player_id = ? and created_at >= ?').get(c.id, inicioDoDia(c));
    exige(n < A(c).candidaturas.porDia, 'LIMITE_DO_DIA', 'Você já se candidatou bastante hoje.');
    const id = randomUUID();
    c.banco.prepare('insert into game_agency_applications (id, job_id, player_id, message, created_at) values (?, ?, ?, ?, ?)').run(id, j.id, c.id, texto, c.agora);
    registrar(c, 'agency.application_sent', `Você se candidatou a ${j.title}, na ${j.agency_name}.`, { vaga: j.id });
    avisarQuemPode(c, j.agency_id, 'vagas.gerir', 'agency.application_received', `${p.display_name_snapshot} se candidatou a ${j.title}.`, { vaga: j.id, candidatura: id });
    return { id };
  },

  recusarCandidatura(c, { id }) {
    const m = comPermissao(c, 'vagas.gerir');
    const ap = c.banco.prepare(`select ap.*, j.title from game_agency_applications ap join game_agency_jobs j on j.id = ap.job_id where ap.id = ? and j.agency_id = ? and ap.status = 'pending'`).get(String(id ?? ''), m.agency_id);
    exige(ap, 'NAO_ENCONTRADO', 'Esta candidatura não existe.', 404);
    c.banco.prepare(`update game_agency_applications set status = 'rejected' where id = ?`).run(ap.id);
    avisar(c, ap.player_id, 'agency.application_rejected', `A ${m.agency_name} não seguiu com sua candidatura a ${ap.title}.`, { vaga: ap.job_id });
  },

  enviarOferta(c, { jogador, cargo: codigo, salario, vaga = null }) {
    const m = comPermissao(c, 'ofertas.enviar'), a = agencia(c, m.agency_id);
    const p = typeof jogador === 'string' && jogador !== c.id ? c.banco.prepare('select * from game_profiles where id = ?').get(jogador) : null;
    exige(p && p.primary_profession && !bloqueio(c, p.id) && !bloqueio({ ...c, id: a.owner_player_id }, p.id), 'NAO_ENCONTRADO', 'Este jogador não existe.', 404);
    exige(vinculoDe(c, p.id)?.agency_id !== a.id, 'JA_E_MEMBRO', `${p.display_name_snapshot} já está na agência.`);
    let j = null;
    if (vaga !== null) {
      j = c.banco.prepare(`select * from game_agency_jobs where id = ? and agency_id = ? and status = 'open'`).get(String(vaga), a.id);
      exige(j, 'NAO_ENCONTRADO', 'Esta vaga não existe.', 404);
    }
    const candidatou = c.banco.prepare(`select ap.id from game_agency_applications ap join game_agency_jobs j on j.id = ap.job_id where j.agency_id = ? and ap.player_id = ? and ap.status = 'pending'`).get(a.id, p.id);
    exige(p.open_to_offers || candidatou, 'NAO_RECEBE', `${p.display_name_snapshot} não está recebendo propostas.`);
    abaixo(c, m, codigo, 'A proposta precisa ser para um cargo abaixo do seu.');
    salarioValido(c, salario);
    expirar(c);
    exige(!c.banco.prepare(`select 1 from game_agency_offers where agency_id = ? and player_id = ? and status = 'pending'`).get(a.id, p.id), 'JA_TEM_PROPOSTA', `Já há uma proposta da agência esperando resposta de ${p.display_name_snapshot}.`);
    const { n } = c.banco.prepare('select count(*) n from game_agency_offers where agency_id = ? and created_at >= ?').get(a.id, inicioDoDia(c));
    exige(n < A(c).ofertas.porDia, 'LIMITE_DO_DIA', 'A agência já mandou muitas propostas hoje.');
    const id = randomUUID();
    c.banco.prepare('insert into game_agency_offers (id, agency_id, player_id, job_id, position_code, salary, created_by, created_at, expires_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(id, a.id, p.id, j?.id ?? null, codigo, salario, c.id, c.agora, c.agora + A(c).ofertas.dias * DIA);
    if (j) c.banco.prepare(`update game_agency_applications set status = 'offered' where job_id = ? and player_id = ? and status = 'pending'`).run(j.id, p.id);
    registrar(c, 'agency.offer_sent', null, { agencia: a.id, jogador: p.id, oferta: id });
    avisar(c, p.id, 'agency.offer_received', `A ${a.name} fez uma proposta: ${cargo(c, codigo).nome}, ${salario} créditos por dia.`, { oferta: id });
    return { id };
  },

  cancelarOferta(c, { id }) {
    const m = comPermissao(c, 'ofertas.enviar');
    const o = c.banco.prepare(`select * from game_agency_offers where id = ? and agency_id = ? and status = 'pending'`).get(String(id ?? ''), m.agency_id);
    exige(o, 'NAO_ENCONTRADO', 'Esta proposta não existe.', 404);
    c.banco.prepare(`update game_agency_offers set status = 'cancelled', responded_at = ? where id = ?`).run(c.agora, o.id);
  },

  // O aceite de quem recebe a proposta é o que cria o vínculo.
  responderOferta(c, { id, aceitar }) {
    exige(typeof aceitar === 'boolean', 'DADO_INVALIDO', 'Diga se aceita a proposta.', 400);
    const o = c.banco.prepare(`select o.*, a.name agency_name, a.status agency_status from game_agency_offers o join game_agencies a on a.id = o.agency_id where o.id = ? and o.player_id = ?`).get(String(id ?? ''), c.id);
    exige(o && o.status !== 'cancelled', 'NAO_ENCONTRADO', 'Esta proposta não existe.', 404);
    exige(o.status === 'pending', 'JA_RESPONDIDA', 'Esta proposta já foi respondida.');
    if (o.expires_at <= c.agora) { expirar(c); exige(false, 'PROPOSTA_EXPIRADA', 'Esta proposta passou do prazo.'); }
    const nome = perfilDe(c).display_name_snapshot;
    if (!aceitar) {
      c.banco.prepare(`update game_agency_offers set status = 'declined', responded_at = ? where id = ?`).run(c.agora, o.id);
      avisar(c, o.created_by, 'agency.offer_declined', `${nome} recusou a proposta da ${o.agency_name}.`, { oferta: o.id });
      return { aceitou: false };
    }
    exige(o.agency_status === 'active', 'NAO_ENCONTRADO', 'Esta agência fechou.', 404);
    exige(!meu(c), 'JA_TEM_AGENCIA', 'Saia da sua agência antes de aceitar outra proposta.');
    const { n } = c.banco.prepare(`select count(*) n from game_agency_members where agency_id = ? and status = 'active'`).get(o.agency_id);
    exige(n < A(c).membros.maximo, 'AGENCIA_CHEIA', 'A agência está cheia.');
    c.banco.prepare(`update game_agency_offers set status = 'accepted', responded_at = ? where id = ?`).run(c.agora, o.id);
    c.banco.prepare('insert into game_agency_members (id, agency_id, player_id, position_code, salary, joined_at, paid_until) values (?, ?, ?, ?, ?, ?, ?)').run(randomUUID(), o.agency_id, c.id, o.position_code, o.salary, c.agora, c.agora);
    registrar(c, 'agency.joined', `Você entrou na ${o.agency_name} como ${cargo(c, o.position_code).nome}.`, { agencia: o.agency_id });
    registrarPara(c, o.created_by, 'agency.member_hired', `${nome} aceitou a proposta e entrou na ${o.agency_name}.`, { agencia: o.agency_id, jogador: c.id });
    avisarQuemPode(c, o.agency_id, 'ofertas.enviar', 'agency.member_hired', `${nome} aceitou a proposta e entrou na ${o.agency_name}.`, { agencia: o.agency_id });
    return { aceitou: true, agencia: o.agency_name };
  },

  mudarCargo(c, { membro, cargo: codigo, departamento, salario }) {
    const m = comPermissao(c, 'membros.cargo'), alvo = membroDaMinha(c, m, membro);
    exige(alvo.id !== m.id, 'CARGO_ACIMA', 'Você não muda o próprio cargo.', 403);
    abaixo(c, m, alvo.position_code, 'Você só mexe em quem está abaixo de você.');
    const novo = codigo === undefined ? cargo(c, alvo.position_code) : abaixo(c, m, codigo);
    let dep = alvo.department_id;
    if (departamento !== undefined) {
      dep = departamento === null ? null : c.banco.prepare('select id from game_agency_departments where id = ? and agency_id = ?').get(String(departamento), m.agency_id)?.id;
      exige(dep !== undefined, 'NAO_ENCONTRADO', 'Este departamento não existe.', 404);
    }
    const s = salario === undefined ? alvo.salary : (salarioValido(c, salario), salario);
    c.banco.prepare('update game_agency_members set position_code = ?, department_id = ?, salary = ? where id = ?').run(novo.id, dep, s, alvo.id);
    registrar(c, 'agency.member_changed', null, { agencia: m.agency_id, membro: alvo.id, cargo: novo.id, salario: s });
    avisar(c, alvo.player_id, 'agency.member_changed', `Seu cargo na ${m.agency_name} agora é ${novo.nome}, com ${s} créditos por dia.`, { agencia: m.agency_id });
    return { cargo: novo.id };
  },

  desligar(c, { membro }) {
    const m = comPermissao(c, 'membros.desligar'), alvo = membroDaMinha(c, m, membro);
    exige(alvo.id !== m.id, 'CARGO_ACIMA', 'Para sair, use Sair da agência.', 403);
    abaixo(c, m, alvo.position_code, 'Você só desliga quem está abaixo de você.');
    encerrarVinculo(c, alvo, 'removed');
    registrar(c, 'agency.member_removed', null, { agencia: m.agency_id, jogador: alvo.player_id });
    registrarPara(c, alvo.player_id, 'agency.member_left', `Você foi desligado da ${m.agency_name}. O que você ganhou continua seu.`, { agencia: m.agency_id });
    avisar(c, alvo.player_id, 'agency.member_removed', `Você foi desligado da ${m.agency_name}.`, { agencia: m.agency_id });
  },

  sairDaAgencia(c) {
    const m = meu(c);
    exige(m, 'SEM_AGENCIA', 'Você não está numa agência.', 404);
    exige(m.owner !== c.id, 'DONO_NAO_SAI', 'Quem fundou não sai: feche a agência quando ela estiver vazia.');
    encerrarVinculo(c, m, 'left');
    registrar(c, 'agency.member_left', `Você saiu da ${m.agency_name}. O que você ganhou continua seu.`, { agencia: m.agency_id });
    avisarQuemPode(c, m.agency_id, 'membros.desligar', 'agency.member_left', `${perfilDe(c).display_name_snapshot} saiu da ${m.agency_name}.`, { agencia: m.agency_id });
  },

  // Só vazia. O caixa volta para quem fundou.
  fecharAgencia(c) {
    const m = meu(c);
    exige(m && m.owner === c.id, 'SEM_PERMISSAO', 'Só quem fundou fecha a agência.', 403);
    const { n } = c.banco.prepare(`select count(*) n from game_agency_members where agency_id = ? and status = 'active'`).get(m.agency_id);
    exige(n === 1, 'TEM_EQUIPE', 'Feche a agência só quando não houver mais ninguém nela.');
    exige(!c.banco.prepare(`select 1 from game_contract_instances where agency_id = ? and status = 'active'`).get(m.agency_id), 'CONTRATO_ATIVO', 'Entregue ou desista dos contratos abertos antes de fechar.');
    const caixa = carteiraDaAgencia(m.agency_id), sobra = saldoDe(c, caixa);
    transferir(c, { de: caixa, para: carteiraDoJogador(c.id), quanto: sobra, motivo: 'agency.closed', texto: `Caixa da ${m.agency_name} ao fechar`, origem: m.agency_id });
    encerrarVinculo(c, m, 'closed');
    c.banco.prepare(`update game_agencies set status = 'closed', closed_at = ? where id = ?`).run(c.agora, m.agency_id);
    c.banco.prepare(`update game_agency_jobs set status = 'closed' where agency_id = ? and status = 'open'`).run(m.agency_id);
    c.banco.prepare(`update game_agency_offers set status = 'cancelled', responded_at = ? where agency_id = ? and status = 'pending'`).run(c.agora, m.agency_id);
    registrar(c, 'agency.closed', `Você fechou a ${m.agency_name}. ${sobra} créditos do caixa voltaram para você.`, { agencia: m.agency_id, sobra });
    return { sobra };
  },

  recrutamento(c, { aberto }) {
    exige(typeof aberto === 'boolean', 'DADO_INVALIDO', 'Diga se recebe propostas.', 400);
    c.banco.prepare('update game_profiles set open_to_offers = ? where id = ?').run(aberto ? 1 : 0, c.id);
    registrar(c, 'player.recruitment', aberto ? 'Você voltou a receber propostas de agências.' : 'Você não recebe mais propostas de agências.', { aberto });
    return { aberto };
  }
};

/* ---------- o que vai para a tela ---------- */
// A agência de quem joga, mostrando só o que o cargo permite.
export function painel(c) {
  const m = meu(c);
  if (!m) return null;
  const a = agencia(c, m.agency_id), meuCargo = cargo(c, m.position_code), ve = p => meuCargo.permissoes.includes(p);
  const deps = c.banco.prepare('select id, department_type tipo from game_agency_departments where agency_id = ? order by created_at').all(a.id).map(d => ({ id: d.id, tipo: d.tipo, nome: A(c).departamentos.tipos.find(t => t.id === d.tipo)?.nome ?? d.tipo }));
  const membros = c.banco.prepare(`select m.*, p.display_name_snapshot nome, p.primary_profession profissao, p.general_xp xp from game_agency_members m join game_profiles p on p.id = m.player_id where m.agency_id = ? and m.status = 'active' order by m.joined_at`).all(a.id)
    .map(x => ({ id: x.id, jogador: x.player_id, nome: x.nome, profissao: x.profissao, nivel: R.nivelDe(c.cfg, x.xp), cargo: x.position_code, departamento: x.department_id, desde: x.joined_at, eu: x.player_id === c.id, dono: x.player_id === a.owner_player_id,
      ...(ve('financeiro.ver') || x.player_id === c.id ? { salario: x.salary, atrasado: x.late_since !== null } : {}) }))
    .sort((x, y) => cargo(c, y.cargo).grau - cargo(c, x.cargo).grau || x.desde - y.desde);
  const vagas = c.banco.prepare(`select j.*, (select count(*) from game_agency_applications ap where ap.job_id = j.id and ap.status = 'pending') pendentes from game_agency_jobs j where j.agency_id = ? and j.status = 'open' and j.expires_at > ? order by j.created_at desc`).all(a.id, c.agora)
    .map(j => ({ id: j.id, titulo: j.title, profissao: j.profession, cargo: j.position_code, salario: j.salary, nivelMinimo: j.min_level, expira: j.expires_at, pendentes: j.pendentes }));
  expirar(c);
  return {
    id: a.id, nome: a.name, slug: a.slug, tipo: a.agency_type, descricao: a.description, nivel: a.level, reputacao: a.reputation, criada: a.created_at,
    dono: { id: a.owner_player_id, nome: nomeDe(c, a.owner_player_id) }, meuVinculo: m.id, cargo: meuCargo.id, permissoes: meuCargo.permissoes,
    membros, departamentos: deps, vagas,
    ...(ve('vagas.gerir') ? {
      candidaturas: c.banco.prepare(`select ap.*, j.title, p.display_name_snapshot nome, p.primary_profession profissao, p.general_xp xp from game_agency_applications ap join game_agency_jobs j on j.id = ap.job_id join game_profiles p on p.id = ap.player_id where j.agency_id = ? and ap.status = 'pending' order by ap.created_at`).all(a.id)
        .map(x => ({ id: x.id, vaga: x.job_id, titulo: x.title, jogador: x.player_id, nome: x.nome, profissao: x.profissao, nivel: R.nivelDe(c.cfg, x.xp), mensagem: x.message, em: x.created_at }))
    } : {}),
    ...(ve('ofertas.enviar') ? {
      ofertas: c.banco.prepare(`select o.*, p.display_name_snapshot nome from game_agency_offers o join game_profiles p on p.id = o.player_id where o.agency_id = ? and o.status = 'pending' order by o.created_at desc`).all(a.id)
        .map(o => ({ id: o.id, jogador: o.player_id, nome: o.nome, cargo: o.position_code, salario: o.salary, expira: o.expires_at }))
    } : {}),
    ...(ve('financeiro.ver') ? {
      caixa: saldoDe(c, carteiraDaAgencia(a.id)), folha: membros.reduce((s, x) => s + (x.salario ?? 0), 0), extrato: extratoDe(c, carteiraDaAgencia(a.id), 20)
    } : {})
  };
}

// O lado de quem procura trabalho: vagas abertas, propostas recebidas, candidaturas e se dá para fundar.
export function carreira(c) {
  expirar(c);
  const minhaAgencia = meu(c)?.agency_id ?? null;
  const vagas = c.banco.prepare(`
    select j.*, a.name agency_name, a.agency_type, a.owner_player_id owner,
      exists(select 1 from game_agency_applications ap where ap.job_id = j.id and ap.player_id = @eu) ja
    from game_agency_jobs j join game_agencies a on a.id = j.agency_id
    where j.status = 'open' and j.expires_at > @agora and a.status = 'active'
      and not exists (select 1 from game_blocks b where (b.player_id = @eu and b.blocked_player_id = a.owner_player_id) or (b.player_id = a.owner_player_id and b.blocked_player_id = @eu))
    order by j.created_at desc limit @limite`).all({ eu: c.id, agora: c.agora, limite: A(c).vagas.mostrar })
    .map(j => ({ id: j.id, agencia: j.agency_name, tipo: j.agency_type, titulo: j.title, profissao: j.profession, cargo: j.position_code, salario: j.salary, nivelMinimo: j.min_level, expira: j.expires_at, jaCandidatei: !!j.ja, minha: j.agency_id === minhaAgencia }));
  const ofertas = c.banco.prepare(`select o.*, a.name agency_name, a.agency_type from game_agency_offers o join game_agencies a on a.id = o.agency_id where o.player_id = ? and o.status = 'pending' and a.status = 'active' order by o.created_at desc`).all(c.id)
    .map(o => ({ id: o.id, agencia: o.agency_name, tipo: o.agency_type, cargo: o.position_code, salario: o.salary, expira: o.expires_at }));
  const candidaturas = c.banco.prepare(`select ap.id, ap.status, ap.created_at, j.title, a.name agency_name from game_agency_applications ap join game_agency_jobs j on j.id = ap.job_id join game_agencies a on a.id = j.agency_id where ap.player_id = ? order by ap.created_at desc limit 10`).all(c.id)
    .map(x => ({ id: x.id, status: x.status, em: x.created_at, titulo: x.title, agencia: x.agency_name }));
  return { vagas, ofertas, candidaturas, requisitos: requisitos(c), recebePropostas: !!perfilDe(c).open_to_offers };
}

// Profissionais que aceitam propostas, para quem recruta.
export function talentos(c, { profissao = null } = {}) {
  const m = comPermissao(c, 'ofertas.enviar');
  if (profissao !== null) exige(c.cfg.profissoes.some(p => p.id === profissao), 'PROFISSAO_INVALIDA', 'Esta profissão não existe.', 400);
  return c.banco.prepare(`
    select p.id, p.display_name_snapshot nome, p.primary_profession profissao, p.general_xp xp, p.reputation reputacao,
      (select a.name from game_agency_members v join game_agencies a on a.id = v.agency_id where v.player_id = p.id and v.status = 'active') agencia,
      exists(select 1 from game_agency_offers o where o.agency_id = @agencia and o.player_id = p.id and o.status = 'pending' and o.expires_at > @agora) proposta
    from game_profiles p
    where p.id != @eu and p.primary_profession is not null and p.open_to_offers = 1 and (@profissao::text is null or p.primary_profession = @profissao)
      and not exists (select 1 from game_agency_members v where v.player_id = p.id and v.agency_id = @agencia and v.status = 'active')
      and not exists (select 1 from game_blocks b where (b.player_id = @eu and b.blocked_player_id = p.id) or (b.player_id = p.id and b.blocked_player_id = @eu))
    order by p.reputation desc, p.general_xp desc limit @limite`).all({ eu: c.id, agencia: m.agency_id, agora: c.agora, profissao, limite: A(c).talentos })
    .map(x => ({ id: x.id, nome: x.nome, profissao: x.profissao, nivel: R.nivelDe(c.cfg, x.xp), reputacao: x.reputacao, agencia: x.agencia, proposta: !!x.proposta }));
}
