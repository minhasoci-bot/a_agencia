// O banco do jogo: SQLite, que já vem com o Node. As mudanças de estrutura ficam em migracoes/, numeradas.
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const pasta = new URL('migracoes/', import.meta.url);

export function abrir(caminho) {
  if (caminho !== ':memory:') mkdirSync(dirname(caminho), { recursive: true });
  const banco = new DatabaseSync(caminho);
  banco.exec('pragma journal_mode = wal; pragma foreign_keys = on; pragma busy_timeout = 3000; create table if not exists game_migrations (name text primary key)');
  const feitas = new Set(banco.prepare('select name from game_migrations').all().map(m => m.name));
  for (const nome of readdirSync(pasta).filter(n => n.endsWith('.sql')).sort()) if (!feitas.has(nome)) transacao(banco, () => {
    banco.exec(readFileSync(new URL(nome, pasta), 'utf8'));
    banco.prepare('insert into game_migrations values (?)').run(nome);
  });
  return banco;
}
// Ou tudo fica gravado, ou nada.
export function transacao(banco, faz) {
  banco.exec('begin immediate');
  try { const r = faz(); banco.exec('commit'); return r; } catch (e) { banco.exec('rollback'); throw e; }
}
