// Servidor local do jogo, sem instalar nada: node servidor.mjs
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const pasta = fileURLToPath(new URL('.', import.meta.url));
const porta = Number(process.env.PORT || 4180);
const tipos = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.woff2': 'font/woff2' };

createServer(async (req, res) => {
  try {
    const caminho = decodeURIComponent(new URL(req.url, 'http://local').pathname);
    const arquivo = join(pasta, caminho === '/' ? 'index.html' : caminho), tipo = tipos[extname(arquivo)];
    if (!tipo || !arquivo.startsWith(pasta.endsWith(sep) ? pasta : pasta + sep)) throw new Error('fora da pasta');
    const corpo = await readFile(arquivo);
    res.writeHead(200, { 'Content-Type': tipo, 'Cache-Control': 'no-store' }).end(corpo);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Não encontrado');
  }
}).listen(porta, '127.0.0.1', () => console.log(`A agência: http://localhost:${porta}\nExemplo de iframe: http://localhost:${porta}/exemplo-iframe.html`));
