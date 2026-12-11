// Créditos e livro-razão. É o único lugar do jogo que mexe em saldo.
import { randomUUID } from 'node:crypto';
import { exige } from './base.mjs';

const carteira = id => 'jogador-' + id;
export const abrirCarteira = c => c.banco.prepare(`insert into game_wallets (id, owner_type, owner_id) values (?, 'player', ?)`).run(carteira(c.id), c.id);
export const saldo = c => c.banco.prepare('select balance from game_wallets where id = ?').get(carteira(c.id)).balance;

// valor positivo entra, negativo sai. origem: o que causou (tarefa, item...); o mesmo motivo só paga uma vez por origem.
export function lancar(c, valor, motivo, texto, origem = randomUUID()) {
  if (!valor) return;
  exige(saldo(c) + valor >= 0, 'SEM_CREDITOS', 'Faltam créditos.');
  const id = randomUUID(), quanto = Math.abs(valor), [de, para] = valor > 0 ? ['sistema-emissao', carteira(c.id)] : [carteira(c.id), 'sistema-consumo'];
  c.banco.prepare('insert into game_ledger_transactions (id, transaction_type, source_id, idempotency_key, description, created_by, created_at) values (?, ?, ?, ?, ?, ?, ?)').run(id, motivo, origem, `${c.id}:${motivo}:${origem}`, texto, c.id, c.agora);
  for (const [conta, tipo, sinal] of [[de, 'debit', -1], [para, 'credit', 1]]) {
    c.banco.prepare('insert into game_ledger_entries (transaction_id, wallet_id, entry_type, amount, created_at) values (?, ?, ?, ?, ?)').run(id, conta, tipo, quanto, c.agora);
    c.banco.prepare('update game_wallets set balance = balance + ? where id = ?').run(sinal * quanto, conta);
  }
}
export const extrato = (c, quantos = 30) => c.banco.prepare(`select t.description texto, case e.entry_type when 'credit' then e.amount else -e.amount end valor, e.created_at em from game_ledger_entries e join game_ledger_transactions t on t.id = e.transaction_id where e.wallet_id = ? order by e.id desc limit ?`).all(carteira(c.id), quantos).map(x => ({ ...x }));
