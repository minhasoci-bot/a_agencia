// Contratos coletivos (Fase 4, seção 11 do Documento Mestre). A agência escolhe um contrato do mercado, divide as etapas
// entre quem tem a profissão certa (ou chama alguém de fora, a terceirização), cada um faz a sua, e a agência entrega e
// recebe no caixa. O cliente dá a nota pelo prazo; a nota dá reputação, e a reputação sobe o nível da agência, que abre
// contratos maiores. Atraso custa uma parte do valor, nunca tudo: ninguém quebra por ficar fora.
import { randomUUID } from 'node:crypto';
import { R, DIA, exige, perfilDe, registrar, registrarPara, avisar } from './base.mjs';
import { carteiraDaAgencia, carteiraDoJogador, transferir } from './carteira.mjs';
import { cargo, vinculoDe } from './agencias.mjs';
import { ganhar, mudarEnergia } from './carreira.mjs';
import { bloqueio } from './social.mjs';

const K = c => c.cfg.contratos;
const doCatalogo = (c, id) => K(c).catalogo.find(x => x.id === id);
const VIVAS = `('invited', 'assigned', 'doing', 'done')`;
const OCUPAM = `('invited', 'assigned', 'doing')`;
const nomeDe = (c, quem) => c.banco.prepare('select display_name_snapshot n from game_profiles where id = ?').get(quem)?.n ?? '';
const profissaoNome = (c, id) => c.cfg.profissoes.find(p => p.id === id)?.nome ?? id;
const pode = (c, v, permissao) => !!v && cargo(c, v.position_code).permissoes.includes(permissao);
const agencia = (c, id) => c.banco.prepare('select * from game_agencies where id = ?').get(id);
// O nível que a reputação dá. Nunca desce: desistir tira reputação, não o nível já conquistado.
export const nivelDa = (c, reputacao) => Math.max(1, K(c).niveis.filter(n => reputacao >= n).length);
const limiteDeAtivos = (c, nivel) => K(c).ativos[Math.min(nivel, K(c).ativos.length) - 1];

// Um número de 0 a 1 que só depende do texto: o mercado do dia é o mesmo para todos da agência.
function gerador(texto) {
  let h = 2166136261;
  for (const l of texto) h = Math.imul(h ^ l.charCodeAt(0), 16777619) >>> 0;
  return () => { h = (h + 0x6d2b79f5) >>> 0; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function comPermissao(c) {
  const v = vinculoDe(c, c.id);
  exige(v, 'SEM_AGENCIA', 'Você não está numa agência.', 404);
  exige(pode(c, v, 'contratos.gerir'), 'SEM_PERMISSAO', 'Seu cargo não permite cuidar dos contratos.', 403);
  return v;
}
function avisarEquipe(c, agenciaId, tipo, texto, dados, { soQuemGere = false } = {}) {
  for (const v of c.banco.prepare(`select * from game_agency_members where agency_id = ? and status = 'active'`).all(agenciaId))
    if (v.player_id !== c.id && (!soQuemGere || pode(c, v, 'contratos.gerir'))) avisar(c, v.player_id, tipo, texto, dados);
}

// Quem saiu da agência larga as etapas que eram suas: elas voltam a ficar livres.
function arrumar(c, agenciaId) {
  c.banco.prepare(`update game_project_assignments set status = 'released' where external = 0 and status in ('assigned', 'doing')
    and contract_id in (select id from game_contract_instances where agency_id = @a and status = 'active')
    and not exists (select 1 from game_agency_members v where v.player_id = game_project_assignments.player_id and v.agency_id = @a and v.status = 'active')`).run({ a: agenciaId });
}
// Cada pessoa cuida de poucas etapas por vez, somando todos os contratos (Documento Mestre 11.3).
const ocupado = (c, quem) => c.banco.prepare(`select count(*) n from game_project_assignments where player_id = ? and status in ${OCUPAM}`).get(quem).n >= K(c).porPessoa;
const naEtapa = (c, contrato, etapa) => c.banco.prepare(`select * from game_project_assignments where contract_id = ? and stage_code = ? and status in ${VIVAS}`).get(contrato, etapa) ?? null;

function contratoDa(c, agenciaId, id) {
  const k = c.banco.prepare(`select * from game_contract_instances where id = ? and agency_id = ? and status = 'active'`).get(String(id ?? ''), agenciaId);
  exige(k, 'NAO_ENCONTRADO', 'Este contrato não existe.', 404);
  arrumar(c, agenciaId);
  return k;
}
function etapaDe(c, k, codigo) {
  const e = doCatalogo(c, k.catalog_contract_id).etapas.find(x => x.codigo === codigo);
  exige(e, 'NAO_ENCONTRADO', 'Esta etapa não existe.', 404);
  return e;
}
// Desfaz uma etapa ainda não pronta. Quem era de fora tem o valor reservado devolvido ao caixa.
function desfazer(c, x, status, agenciaId) {
  c.banco.prepare('update game_project_assignments set status = ? where id = ?').run(status, x.id);
  if (x.external && x.fee) transferir(c, { de: 'sistema-reserva', para: carteiraDaAgencia(agenciaId), quanto: x.fee, motivo: 'contract.outsourcing_refund', texto: 'Terceirização desfeita', origem: x.id });
}
// A etapa de quem joga, de um contrato ainda aberto.
function minhaEtapa(c, contrato, etapa, status) {
  const x = c.banco.prepare(`select x.*, k.agency_id, k.catalog_contract_id, k.client_name, k.accepted_by from game_project_assignments x join game_contract_instances k on k.id = x.contract_id
    where x.contract_id = ? and x.stage_code = ? and x.player_id = ? and x.status in ${VIVAS} and k.status = 'active'`).get(String(contrato ?? ''), String(etapa ?? ''), c.id);
  if (x && !x.external) arrumar(c, x.agency_id);
  const y = x && c.banco.prepare('select status from game_project_assignments where id = ?').get(x.id);
  exige(y && status.includes(y.status), 'NAO_ENCONTRADO', 'Esta etapa não está com você.', 404);
  return { ...x, status: y.status, def: doCatalogo(c, x.catalog_contract_id), etapa: doCatalogo(c, x.catalog_contract_id).etapas.find(e => e.codigo === x.stage_code) };
}

/* ---------- o mercado ---------- */
// As ofertas do dia para uma agência: contratos do nível dela, com mais chance para os que combinam com o tipo. Um mesmo
// contrato só se repete depois que todos os outros do nível já apareceram.
function ofertasDoDia(c, a) {
  const dia = Math.floor(c.agora / DIA), sorte = gerador(`${a.id}:${dia}`), tipo = c.cfg.agencias.tipos.find(t => t.id === a.agency_type);
  const cabem = K(c).catalogo.filter(x => x.nivel <= a.level), peso = x => (x.etapas.every(e => tipo?.profissoes.includes(e.profissao)) ? 3 : 1);
  const lista = [];
  let resta = [];
  for (let i = 0; i < K(c).mercado && cabem.length; i++) {
    if (!resta.length) resta = [...cabem];
    let r = sorte() * resta.reduce((s, x) => s + peso(x), 0), x = resta[0];
    for (const y of resta) { r -= peso(y); if (r < 0) { x = y; break; } }
    resta = resta.filter(y => y !== x);
    const valor = Math.round((x.valor * (1 + (sorte() * 2 - 1) * K(c).variacao)) / 10) * 10, cliente = x.clientes[Math.floor(sorte() * x.clientes.length)];
    lista.push({ oferta: `${dia}-${i}-${x.id}`, def: x, cliente, valor });
  }
  return lista;
}
const vistaDoCatalogo = (c, x) => ({
  contrato: x.id, titulo: x.titulo, descricao: x.descricao, prazoHoras: x.prazoHoras, nivel: x.nivel, equipeMinima: x.equipeMinima, reputacao: x.reputacao,
  etapas: x.etapas.map(e => ({ codigo: e.codigo, nome: e.nome, profissao: e.profissao, minutos: e.minutos }))
});

// O que a agência pode aceitar hoje, e o que falta na equipe para cada contrato (aí só terceirizando).
export function mercado(c) {
  const v = comPermissao(c), a = agencia(c, v.agency_id);
  const equipe = c.banco.prepare(`select p.primary_profession profissao from game_agency_members m join game_profiles p on p.id = m.player_id where m.agency_id = ? and m.status = 'active'`).all(a.id).map(x => x.profissao);
  const aceitas = new Set(c.banco.prepare('select offer_key from game_contract_instances where agency_id = ?').all(a.id).map(x => x.offer_key));
  const ativos = c.banco.prepare(`select count(*) n from game_contract_instances where agency_id = ? and status = 'active'`).get(a.id).n;
  return {
    ativos, limite: limiteDeAtivos(c, a.level), nivel: a.level, equipe: equipe.length, renova: (Math.floor(c.agora / DIA) + 1) * DIA,
    ofertas: ofertasDoDia(c, a).filter(o => !aceitas.has(o.oferta)).map(o => ({
      oferta: o.oferta, cliente: o.cliente, valor: o.valor, ...vistaDoCatalogo(c, o.def),
      faltam: [...new Set(o.def.etapas.map(e => e.profissao).filter(p => !equipe.includes(p)))]
    }))
  };
}

/* ---------- jogadas ---------- */
export const comandos = {
  aceitarContrato(c, { oferta }) {
    const v = comPermissao(c), a = agencia(c, v.agency_id), o = ofertasDoDia(c, a).find(x => x.oferta === oferta);
    exige(o && !c.banco.prepare('select 1 from game_contract_instances where agency_id = ? and offer_key = ?').get(a.id, o.oferta), 'NAO_ENCONTRADO', 'Esta oferta não está mais no mercado.', 404);
    const { n } = c.banco.prepare(`select count(*) n from game_contract_instances where agency_id = ? and status = 'active'`).get(a.id), limite = limiteDeAtivos(c, a.level);
    exige(n < limite, 'LIMITE_CONTRATOS', `No nível ${a.level}, a agência toca até ${limite} contratos ao mesmo tempo.`);
    const { equipe } = c.banco.prepare(`select count(*) equipe from game_agency_members where agency_id = ? and status = 'active'`).get(a.id);
    exige(equipe >= o.def.equipeMinima, 'EQUIPE_PEQUENA', `Este contrato pede uma equipe de pelo menos ${o.def.equipeMinima} pessoas.`);
    const id = randomUUID(), prazo = c.agora + o.def.prazoHoras * R.HORA;
    c.banco.prepare('insert into game_contract_instances (id, agency_id, catalog_contract_id, offer_key, client_name, value, accepted_by, accepted_at, deadline_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, a.id, o.def.id, o.oferta, o.cliente, o.valor, c.id, c.agora, prazo);
    registrar(c, 'contract.accepted', `A ${a.name} aceitou ${o.def.titulo} para ${o.cliente}, por ${o.valor} créditos.`, { agencia: a.id, contrato: id });
    avisarEquipe(c, a.id, 'contract.accepted', `A ${a.name} aceitou ${o.def.titulo} para ${o.cliente}. Veja as etapas na aba Contratos.`, { contrato: id });
    return { id, prazo };
  },

  // Dá a etapa a alguém da equipe com a profissão certa. Quem tem a profissão pode pegar uma etapa livre para si.
  atribuirEtapa(c, { contrato, etapa, jogador }) {
    const v = vinculoDe(c, c.id);
    exige(v, 'SEM_AGENCIA', 'Você não está numa agência.', 404);
    const k = contratoDa(c, v.agency_id, contrato), e = etapaDe(c, k, etapa), gere = pode(c, v, 'contratos.gerir');
    exige(gere || jogador === c.id, 'SEM_PERMISSAO', 'Seu cargo só deixa você pegar etapas para si.', 403);
    const alvo = typeof jogador === 'string' ? vinculoDe(c, jogador) : null;
    exige(alvo && alvo.agency_id === v.agency_id, 'NAO_ENCONTRADO', 'Esta pessoa não está na agência.', 404);
    exige(perfilDe({ ...c, id: jogador }).primary_profession === e.profissao, 'PROFISSAO_ERRADA', `Esta etapa é para ${profissaoNome(c, e.profissao)}.`);
    const atual = naEtapa(c, k.id, e.codigo);
    if (atual) {
      exige(atual.player_id !== jogador, 'JA_ATRIBUIDA', 'A etapa já está com esta pessoa.');
      exige(gere, 'ETAPA_OCUPADA', 'Esta etapa já está com outra pessoa.');
      exige(['invited', 'assigned'].includes(atual.status), 'ETAPA_OCUPADA', 'Esta etapa já começou ou ficou pronta.');
    }
    exige(!ocupado(c, jogador), 'SEM_CAPACIDADE', jogador === c.id ? 'Termine a etapa que já está com você antes de pegar outra.' : `${nomeDe(c, jogador)} já está com uma etapa.`);
    if (atual) desfazer(c, atual, 'cancelled', k.agency_id);
    c.banco.prepare(`insert into game_project_assignments (id, contract_id, stage_code, player_id, status, assigned_by, assigned_at) values (?, ?, ?, ?, 'assigned', ?, ?)`).run(randomUUID(), k.id, e.codigo, jogador, c.id, c.agora);
    const def = doCatalogo(c, k.catalog_contract_id);
    if (jogador !== c.id) avisar(c, jogador, 'contract.stage_assigned', `Você ficou com a etapa ${e.nome}, de ${def.titulo} (${k.client_name}).`, { contrato: k.id, etapa: e.codigo });
    registrar(c, 'contract.stage_assigned', null, { contrato: k.id, etapa: e.codigo, jogador });
  },

  // A terceirização: alguém de fora faz a etapa por um valor que sai do caixa e fica reservado até ela ficar pronta.
  terceirizarEtapa(c, { contrato, etapa, jogador, valor }) {
    const v = comPermissao(c), k = contratoDa(c, v.agency_id, contrato), e = etapaDe(c, k, etapa), a = agencia(c, v.agency_id), t = K(c).terceirizar;
    const p = typeof jogador === 'string' && jogador !== c.id ? c.banco.prepare('select * from game_profiles where id = ?').get(jogador) : null;
    exige(p && !bloqueio(c, p.id) && !bloqueio({ ...c, id: a.owner_player_id }, p.id), 'NAO_ENCONTRADO', 'Este jogador não existe.', 404);
    exige(vinculoDe(c, p.id)?.agency_id !== a.id, 'JA_E_MEMBRO', `${p.display_name_snapshot} é da agência: dê a etapa direto.`);
    exige(p.open_to_offers, 'NAO_RECEBE', `${p.display_name_snapshot} não está recebendo propostas.`);
    exige(p.primary_profession === e.profissao, 'PROFISSAO_ERRADA', `Esta etapa é para ${profissaoNome(c, e.profissao)}.`);
    const maximo = Math.floor(k.value * t.maximo);
    exige(Number.isInteger(valor) && valor >= t.minimo && valor <= maximo, 'VALOR_INVALIDO', `O valor vai de ${t.minimo} a ${maximo} créditos.`, 400);
    const atual = naEtapa(c, k.id, e.codigo);
    exige(!atual || ['invited', 'assigned'].includes(atual.status), 'ETAPA_OCUPADA', 'Esta etapa já começou ou ficou pronta.');
    exige(!ocupado(c, p.id), 'SEM_CAPACIDADE', `${p.display_name_snapshot} já está com uma etapa.`);
    if (atual) desfazer(c, atual, 'cancelled', k.agency_id);
    const id = randomUUID(), def = doCatalogo(c, k.catalog_contract_id);
    transferir(c, { de: carteiraDaAgencia(a.id), para: 'sistema-reserva', quanto: valor, motivo: 'contract.outsourcing_reserved', texto: `Reserva: ${e.nome} (${def.titulo})`, origem: id, falta: ['CAIXA_BAIXO', 'O caixa da agência não cobre isso.'] });
    c.banco.prepare(`insert into game_project_assignments (id, contract_id, stage_code, player_id, external, fee, status, assigned_by, assigned_at) values (?, ?, ?, ?, 1, ?, 'invited', ?, ?)`).run(id, k.id, e.codigo, p.id, valor, c.id, c.agora);
    avisar(c, p.id, 'contract.outsourcing_invite', `A ${a.name} chama você para a etapa ${e.nome}, de ${def.titulo}, por ${valor} créditos.`, { contrato: k.id, etapa: e.codigo });
    registrar(c, 'contract.outsourced', null, { contrato: k.id, etapa: e.codigo, jogador: p.id, valor });
    return { id };
  },

  // Quem é de fora aceita ou recusa o convite.
  responderEtapa(c, { contrato, etapa, aceitar }) {
    exige(typeof aceitar === 'boolean', 'DADO_INVALIDO', 'Diga se aceita a etapa.', 400);
    const x = minhaEtapa(c, contrato, etapa, ['invited']), nome = perfilDe(c).display_name_snapshot;
    if (!aceitar) {
      desfazer(c, x, 'declined', x.agency_id);
      avisar(c, x.assigned_by, 'contract.outsourcing_declined', `${nome} recusou a etapa ${x.etapa.nome}, de ${x.def.titulo}. O valor voltou ao caixa.`, { contrato: x.contract_id });
      return { aceitou: false };
    }
    c.banco.prepare(`update game_project_assignments set status = 'assigned' where id = ?`).run(x.id);
    avisar(c, x.assigned_by, 'contract.outsourcing_accepted', `${nome} aceitou a etapa ${x.etapa.nome}, de ${x.def.titulo}.`, { contrato: x.contract_id });
    registrar(c, 'contract.outsourcing_accepted', `Você aceitou fazer ${x.etapa.nome} para a ${agencia(c, x.agency_id).name}, por ${x.fee} créditos.`, { contrato: x.contract_id });
    return { aceitou: true };
  },

  // Largar a etapa: quem está com ela, ou quem cuida dos contratos. Etapa pronta não volta.
  liberarEtapa(c, { contrato, etapa }) {
    const x = c.banco.prepare(`select x.* from game_project_assignments x join game_contract_instances k on k.id = x.contract_id where x.contract_id = ? and x.stage_code = ? and x.status in ${OCUPAM} and k.status = 'active'`).get(String(contrato ?? ''), String(etapa ?? ''));
    exige(x, 'NAO_ENCONTRADO', 'Esta etapa não está com ninguém.', 404);
    const k = c.banco.prepare('select * from game_contract_instances where id = ?').get(x.contract_id), v = vinculoDe(c, c.id);
    exige(x.player_id === c.id || (v?.agency_id === k.agency_id && pode(c, v, 'contratos.gerir')), 'SEM_PERMISSAO', 'Esta etapa não é sua.', 403);
    desfazer(c, x, 'cancelled', k.agency_id);
    const e = doCatalogo(c, k.catalog_contract_id).etapas.find(y => y.codigo === x.stage_code);
    if (x.player_id !== c.id) avisar(c, x.player_id, 'contract.stage_released', `A etapa ${e.nome} não está mais com você.`, { contrato: k.id });
    else avisarEquipe(c, k.agency_id, 'contract.stage_released', `${perfilDe(c).display_name_snapshot} largou a etapa ${e.nome}. Ela está livre.`, { contrato: k.id }, { soQuemGere: true });
  },

  // Começar gasta energia como uma tarefa do mesmo tamanho. O tempo corre no servidor, também com o jogo fechado.
  iniciarEtapa(c, { contrato, etapa }) {
    const x = minhaEtapa(c, contrato, etapa, ['assigned']);
    mudarEnergia(c, -R.gastoDeEnergia(c.cfg, x.etapa));
    c.banco.prepare(`update game_project_assignments set status = 'doing', started_at = ? where id = ?`).run(c.agora, x.id);
    registrar(c, 'contract.stage_started', null, { contrato: x.contract_id, etapa: x.stage_code });
    return { termina: c.agora + x.etapa.minutos * R.MIN };
  },

  concluirEtapa(c, { contrato, etapa }) {
    const x = minhaEtapa(c, contrato, etapa, ['doing']);
    exige(c.agora >= x.started_at + x.etapa.minutos * R.MIN, 'AINDA_NAO', 'A etapa ainda não está pronta.');
    c.banco.prepare(`update game_project_assignments set status = 'done', completed_at = ? where id = ?`).run(c.agora, x.id);
    const a = agencia(c, x.agency_id), reputacao = Math.ceil(x.etapa.xp / 10);
    if (x.external) transferir(c, { de: 'sistema-reserva', para: carteiraDoJogador(c.id), quanto: x.fee, motivo: 'contract.outsourcing_paid', texto: `${x.etapa.nome} para a ${a.name}`, origem: x.id });
    const subiu = ganhar(c, { xp: x.etapa.xp, reputacao, trilha: x.etapa.profissao });
    registrar(c, 'contract.stage_done', `Você concluiu ${x.etapa.nome}, de ${x.def.titulo}${x.external ? `, e recebeu ${x.fee} créditos da ${a.name}` : ''}.`, { contrato: x.contract_id, etapa: x.stage_code });
    const faltam = x.def.etapas.filter(e => naEtapa(c, x.contract_id, e.codigo)?.status !== 'done').length;
    avisarEquipe(c, a.id, 'contract.stage_done', `${perfilDe(c).display_name_snapshot} concluiu ${x.etapa.nome}, de ${x.def.titulo}.${faltam ? '' : ' Tudo pronto para entregar.'}`, { contrato: x.contract_id }, { soQuemGere: true });
    return { xp: x.etapa.xp, reputacao, pago: x.external ? x.fee : 0, faltam, subiu };
  },

  // Entregar ao cliente: o pagamento entra no caixa, menos a multa por atraso. A nota vira reputação da agência.
  entregarContrato(c, { contrato }) {
    const v = comPermissao(c), k = contratoDa(c, v.agency_id, contrato), def = doCatalogo(c, k.catalog_contract_id), a = agencia(c, v.agency_id);
    const faltam = def.etapas.filter(e => naEtapa(c, k.id, e.codigo)?.status !== 'done');
    exige(!faltam.length, 'ETAPAS_FALTANDO', `Ainda falta: ${faltam.map(e => e.nome).join(', ')}.`);
    const dias = Math.max(0, Math.ceil((c.agora - k.deadline_at) / DIA)), multa = Math.min(K(c).atraso.maximo, dias * K(c).atraso.porDia);
    const pago = Math.round(k.value * (1 - multa)), nota = Math.max(2, 5 - dias), ganho = Math.round((def.reputacao * nota) / 5);
    transferir(c, { de: 'sistema-emissao', para: carteiraDaAgencia(a.id), quanto: pago, motivo: 'contract.paid', texto: `${def.titulo} para ${k.client_name}`, origem: k.id });
    c.banco.prepare(`update game_contract_instances set status = 'delivered', delivered_at = ?, paid_amount = ? where id = ?`).run(c.agora, pago, k.id);
    c.banco.prepare('insert into game_contract_reviews (id, contract_id, score, feedback, created_at) values (?, ?, ?, ?, ?)').run(randomUUID(), k.id, nota, JSON.stringify({ diasDeAtraso: dias, multa }), c.agora);
    const reputacao = a.reputation + ganho, nivel = Math.max(a.level, nivelDa(c, reputacao));
    c.banco.prepare('update game_agencies set reputation = ?, level = ? where id = ?').run(reputacao, nivel, a.id);
    const frase = `A ${a.name} entregou ${def.titulo} para ${k.client_name} e recebeu ${pago} créditos${multa ? ` (${Math.round(multa * 100)}% a menos pelo atraso)` : ''}. Nota ${nota} de 5.`;
    registrar(c, 'contract.delivered', frase, { contrato: k.id, pago, nota });
    avisarEquipe(c, a.id, 'contract.delivered', frase, { contrato: k.id });
    if (nivel > a.level) {
      registrarPara(c, a.owner_player_id, 'agency.level_up', `A ${a.name} chegou ao nível ${nivel}: contratos maiores no mercado.`, { agencia: a.id, nivel });
      avisarEquipe(c, a.id, 'agency.level_up', `A ${a.name} chegou ao nível ${nivel}.`, { agencia: a.id });
    }
    return { pago, multa, nota, reputacao: ganho, nivel };
  },

  // Desistir custa reputação, nunca créditos. Quem era de fora e não terminou tem o valor de volta no caixa.
  desistirContrato(c, { contrato }) {
    const v = comPermissao(c), k = contratoDa(c, v.agency_id, contrato), def = doCatalogo(c, k.catalog_contract_id), a = agencia(c, v.agency_id);
    for (const x of c.banco.prepare(`select * from game_project_assignments where contract_id = ? and status in ${OCUPAM}`).all(k.id)) {
      desfazer(c, x, 'cancelled', a.id);
      avisar(c, x.player_id, 'contract.abandoned', `A ${a.name} desistiu de ${def.titulo}. A sua etapa foi cancelada.`, { contrato: k.id });
    }
    const perda = Math.round(def.reputacao * K(c).desistir.reputacao);
    c.banco.prepare(`update game_contract_instances set status = 'abandoned', delivered_at = ? where id = ?`).run(c.agora, k.id);
    c.banco.prepare('update game_agencies set reputation = greatest(0, reputation - ?) where id = ?').run(perda, a.id);
    registrar(c, 'contract.abandoned', `A ${a.name} desistiu de ${def.titulo} e perdeu ${perda} de reputação.`, { contrato: k.id, perda });
    avisarEquipe(c, a.id, 'contract.abandoned', `A ${a.name} desistiu de ${def.titulo}.`, { contrato: k.id });
    return { perda };
  }
};

/* ---------- o que vai para a tela ---------- */
function etapasDe(c, k, def, mostrarValor) {
  return def.etapas.map(e => {
    const x = naEtapa(c, k.id, e.codigo);
    return {
      codigo: e.codigo, nome: e.nome, profissao: e.profissao, minutos: e.minutos, status: x?.status ?? 'free',
      ...(x ? { jogador: x.player_id, responsavel: nomeDe(c, x.player_id), externo: !!x.external, termina: x.started_at ? x.started_at + e.minutos * R.MIN : null, ...(x.external && mostrarValor ? { valor: x.fee } : {}) } : {})
    };
  });
}
// Junta os contratos ao painel da agência: os abertos e os últimos fechados para todos; o mercado só para quem cuida.
export function comPainel(c, painel) {
  if (!painel) return null;
  arrumar(c, painel.id);
  const gere = painel.permissoes.includes('contratos.gerir');
  const lista = c.banco.prepare(`select * from game_contract_instances where agency_id = ? and (status = 'active' or id in (select id from game_contract_instances where agency_id = ? and status != 'active' order by delivered_at desc nulls last limit 5)) order by status = 'active' desc, coalesce(delivered_at, accepted_at) desc`).all(painel.id, painel.id);
  const contratos = lista.map(k => {
    const def = doCatalogo(c, k.catalog_contract_id), etapas = etapasDe(c, k, def, gere), nota = c.banco.prepare('select score from game_contract_reviews where contract_id = ?').get(k.id)?.score ?? null;
    return { id: k.id, contrato: def.id, titulo: def.titulo, cliente: k.client_name, valor: k.value, status: k.status, aceito: k.accepted_at, prazo: k.deadline_at, entregue: k.delivered_at, pago: k.paid_amount, nota, reputacao: def.reputacao, etapas, pronto: etapas.every(e => e.status === 'done') };
  });
  const prox = K(c).niveis.find(n => n > painel.reputacao) ?? null;
  return { ...painel, contratos, proximoNivel: prox, ...(gere ? { mercado: mercado(c) } : {}) };
}

// As etapas nas mãos de quem joga, da própria agência ou de fora, e os convites de terceirização.
export function minhasEtapas(c) {
  return c.banco.prepare(`select x.*, k.catalog_contract_id, k.client_name, k.deadline_at, a.name agency_name from game_project_assignments x join game_contract_instances k on k.id = x.contract_id join game_agencies a on a.id = k.agency_id
    where x.player_id = ? and x.status in ${OCUPAM} and k.status = 'active' order by x.assigned_at`).all(c.id).map(x => {
    const def = doCatalogo(c, x.catalog_contract_id), e = def.etapas.find(y => y.codigo === x.stage_code);
    return { contrato: x.contract_id, etapa: e.codigo, nome: e.nome, minutos: e.minutos, profissao: e.profissao, titulo: def.titulo, cliente: x.client_name, agencia: x.agency_name, prazo: x.deadline_at,
      status: x.status, externo: !!x.external, valor: x.fee, termina: x.started_at ? x.started_at + e.minutos * R.MIN : null };
  });
}
