// O banco do jogo: SQLite, que já vem com o Node. As mudanças de estrutura ficam em migracoes/, numeradas.
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const pasta = new URL('migracoes/', import.meta.url);

export function abrir(caminho) {
  if (caminho !== ':memory:') mkdirSync(dirname(caminho), { recursive: true });
  const banco = new DatabaseSync(caminho);
  banco.exec('pragma journal_mode = wal; pragma busy_timeout = 3000; create table if not exists game_migrations (name text primary key)');
  // As migrações rodam sem checar as chaves estrangeiras, para poder refazer uma tabela; no fim, confere tudo.
  banco.exec('pragma foreign_keys = off');
  const feitas = new Set(banco.prepare('select name from game_migrations').all().map(m => m.name));
  for (const nome of readdirSync(pasta).filter(n => n.endsWith('.sql')).sort()) if (!feitas.has(nome)) transacao(banco, () => {
    banco.exec(readFileSync(new URL(nome, pasta), 'utf8'));
    const quebradas = banco.prepare('pragma foreign_key_check').all();
    if (quebradas.length) throw new Error(`${nome} deixou ${quebradas.length} referência(s) quebrada(s)`);
    banco.prepare('insert into game_migrations values (?)').run(nome);
  });
  banco.exec('pragma foreign_keys = on');
  return banco;
}
// Ou tudo fica gravado, ou nada.
export function transacao(banco, faz) {
  banco.exec('begin immediate');
  try { const r = faz(); banco.exec('commit'); return r; } catch (e) { banco.exec('rollback'); throw e; }
}
