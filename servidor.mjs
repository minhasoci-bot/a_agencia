// Servidor local do jogo, sem instalar nada: node servidor.mjs
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrir } from './servidor/banco.mjs';
import { criar } from './servidor/jogo.mjs';
import { criarServidorHttp } from './servidor/http.mjs';

const pasta = fileURLToPath(new URL('.', import.meta.url));
const porta = Number(process.env.PORT || 4180);
const local = process.env.NODE_ENV !== 'production' && !process.env.GRAAO_AUTH_SECRET;
// O banco: DATABASE_URL (o Postgres do Supabase) ou, sem ela, o PGlite numa pasta deste computador.
const destino = process.env.DATABASE_URL || process.env.AGENCIA_DB || join(pasta, 'dados', 'pglite');
const cfg = JSON.parse(readFileSync(join(pasta, 'config', 'jogo.json'), 'utf8'));

const banco = abrir(destino);
const jogo = criar({ banco, cfg, local });
const servidor = criarServidorHttp({
  pasta,
  banco,
  jogo,
  cfg,
  local,
  logger: info => {
    if (info.status >= 500 || info.path.startsWith('/api/')) {
      console.log(JSON.stringify(info));
    }
  }
});

servidor.listen(porta, '127.0.0.1', () => {
  console.log(`A agência: http://localhost:${porta}\nExemplo de iframe: http://localhost:${porta}/exemplo-iframe.html\nModo: ${local ? 'local' : 'graao'}`);
});
