// Créditos e livro-razão. É o único lugar do jogo que mexe em saldo.
// Cada lançamento tira de uma carteira e põe em outra, na mesma transação do banco. Criar e destruir créditos passa
// pelas carteiras do sistema (emissão e consumo).
import { randomUUID } from 'node:crypto';
import { exige } from './base.mjs';

export const carteiraDoJogador = id => 'jogador-' + id;
export const carteiraDaAgencia = id => 'agencia-' + id;
export const abrirCarteira = c => c.banco.prepare(`insert into game_wallets (id, owner_type, owner_id) values (?, 'player', ?)`).run(carteiraDoJogador(c.id), c.id);
export const abrirCarteiraDaAgencia = (c, agencia) => c.banco.prepare(`insert into game_wallets (id, owner_type, owner_id) values (?, 'agency', ?)`).run(carteiraDaAgencia(agencia), agencia);
export const saldoDe = (c, carteira) => c.banco.prepare('select balance from game_wallets where id = ?').get(carteira).balance;
export const saldo = c => saldoDe(c, carteiraDoJogador(c.id));

// Passa quanto de uma carteira para outra. chave: o mesmo motivo com a mesma origem só acontece uma vez.
// falta: o erro quando a carteira de origem não tem o bastante.
export function transferir(c, { de, para, quanto, motivo, texto, origem = randomUUID(), falta = ['SEM_CREDITOS', 'Faltam créditos.'] }) {
  if (!quanto) return;
  exige(Number.isInteger(quanto) && quanto > 0, 'VALOR_INVALIDO', 'Valor inválido.', 400);
  const tipo = c.banco.prepare('select owner_type from game_wallets where id = ?').get(de)?.owner_type;
  exige(tipo === 'system' || saldoDe(c, de) >= quanto, ...falta);
  const id = randomUUID();
  c.banco.prepare('insert into game_ledger_transactions (id, transaction_type, source_id, idempotency_key, description, created_by, created_at) values (?, ?, ?, ?, ?, ?, ?)').run(id, motivo, origem, `${de}>${para}:${motivo}:${origem}`, texto, c.id, c.agora);
  for (const [conta, tipoEntrada, sinal] of [[de, 'debit', -1], [para, 'credit', 1]]) {
    c.banco.prepare('insert into game_ledger_entries (transaction_id, wallet_id, entry_type, amount, created_at) values (?, ?, ?, ?, ?)').run(id, conta, tipoEntrada, quanto, c.agora);
    c.banco.prepare('update game_wallets set balance = balance + ? where id = ?').run(sinal * quanto, conta);
  }
}

// Para quem joga: valor positivo entra (emitido pelo sistema), negativo sai (consumido).
export function lancar(c, valor, motivo, texto, origem) {
  if (!valor) return;
  const minha = carteiraDoJogador(c.id), [de, para] = valor > 0 ? ['sistema-emissao', minha] : [minha, 'sistema-consumo'];
  transferir(c, { de, para, quanto: Math.abs(valor), motivo, texto, origem });
}

export const extratoDe = (c, carteira, quantos = 30) => c.banco.prepare(`select t.description texto, case e.entry_type when 'credit' then e.amount else -e.amount end valor, e.created_at em from game_ledger_entries e join game_ledger_transactions t on t.id = e.transaction_id where e.wallet_id = ? order by e.id desc limit ?`).all(carteira, quantos).map(x => ({ ...x }));
export const extrato = (c, quantos) => extratoDe(c, carteiraDoJogador(c.id), quantos);
