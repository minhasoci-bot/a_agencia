// A função da Vercel: as rotas /api/v1/game/* (vercel.json manda todas para cá). As páginas saem de publico/.
// Precisa de DATABASE_URL (o Postgres do Supabase, pelo pooler) e, para entrar pelo graao, de GRAAO_AUTH_SECRET.
// As migrações não rodam aqui: npm run migrar, com a mesma DATABASE_URL.
import { fileURLToPath } from 'node:url';
import cfg from '../config/jogo.json' with { type: 'json' };
import { abrir } from '../servidor/banco.mjs';
import { criar } from '../servidor/jogo.mjs';
import { criarTratador } from '../servidor/http.mjs';

const pasta = fileURLToPath(new URL('../publico/', import.meta.url));
let tratar = null, falha = null;
try {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL não configurada.');
  const banco = abrir(process.env.DATABASE_URL, { migracoes: false });
  tratar = criarTratador({ pasta, banco, jogo: criar({ banco, cfg, local: false }), cfg, local: false, logger: info => console.log(JSON.stringify(info)) });
} catch (e) { falha = e; console.error(e); }

export default async function (req, res) {
  if (!tratar) return res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify({ error: { code: 'SEM_BANCO', message: 'O jogo está sem banco de dados agora.' } }));
  // A Vercel pode entregar o endereço reescrito (/api/jogo?caminho=...): volta ao original.
  const u = new URL(req.url || '/', 'http://local');
  if (!u.pathname.startsWith('/api/v1/game/')) {
    const caminho = u.searchParams.get('caminho') || '';
    u.searchParams.delete('caminho');
    req.url = '/api/v1/game/' + caminho + u.search;
  }
  return tratar(req, res);
}
