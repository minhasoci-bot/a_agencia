// O banco do jogo: Postgres. Em produção, o do Supabase (DATABASE_URL); no computador e nos testes, o PGlite, um
// Postgres que roda dentro do próprio Node. As tabelas ficam num esquema só do jogo, e as mudanças de estrutura em
// migracoes/, numeradas.
//
// O domínio do jogo é síncrono (cada jogada é uma sequência curta de consultas numa transação). O cliente do Postgres
// é assíncrono, então ele roda num worker, e cada consulta espera a resposta com Atomics.wait. Isso trava o processo
// durante a consulta: serve para uma função da Vercel, que atende uma jogada por vez, e para o servidor local.
import { readdirSync, readFileSync } from 'node:fs';
import { Worker, MessageChannel, receiveMessageOnPort } from 'node:worker_threads';

const pasta = new URL('migracoes/', import.meta.url);
const ESPERA_MS = 30000;
const workers = new Map();
let esquemas = 0;

function workerPara(destino) {
  if (workers.has(destino)) return workers.get(destino);
  const sinal = new Int32Array(new SharedArrayBuffer(4)), { port1, port2 } = new MessageChannel();
  const worker = new Worker(new URL('./banco-worker.mjs', import.meta.url), { workerData: { destino, sinal, porta: port2 }, transferList: [port2] });
  worker.unref(); port1.unref();
  const w = { worker, sinal, porta: port1, destino };
  workers.set(destino, w);
  return w;
}

function chamar(w, pedido) {
  Atomics.store(w.sinal, 0, 0);
  w.porta.postMessage(pedido);
  if (Atomics.wait(w.sinal, 0, 0, ESPERA_MS) === 'timed-out') throw new Error('O banco não respondeu a tempo.');
  const { message: r } = receiveMessageOnPort(w.porta);
  if (r.erro) throw Object.assign(new Error(r.erro.message), { code: r.erro.code, detail: r.erro.detail });
  return r.linhas;
}

// "?" vira $1, $2...; "@nome" vira o mesmo $n em toda a consulta, com o valor vindo de um objeto.
function traduzir(sql, args) {
  if (args.length === 1 && args[0] && typeof args[0] === 'object' && !Array.isArray(args[0])) {
    const nomes = [], valores = [], obj = args[0];
    const texto = sql.replace(/@([a-zA-Z_]\w*)/g, (_, n) => {
      let i = nomes.indexOf(n);
      if (i < 0) { i = nomes.push(n) - 1; valores.push(obj[n] ?? null); }
      return '$' + (i + 1);
    });
    return [texto, valores];
  }
  let n = 0;
  return [sql.replace(/\?/g, () => '$' + ++n), args.map(v => v ?? null)];
}

// O Postgres responde "40001" quando duas jogadas ao mesmo tempo não cabem em sequência; a jogada roda de novo.
const REPETIR = new Set(['40001', '40P01']);

class Banco {
  constructor(w, esquema) { this.w = w; this.esquema = esquema; this.dividido = esquema.startsWith('teste_'); this.emTransacao = false; this.fechado = false; }
  sql(texto, params = [], varias = false) {
    if (this.fechado) throw new Error('O banco já foi fechado.');
    if (this.emTransacao) return chamar(this.w, { texto, params, varias });
    // Fora de uma transação, cada comando ganha a sua, para valer o esquema do jogo.
    chamar(this.w, { texto: `begin; set local search_path to ${this.esquema}, public`, varias: true });
    try { const r = chamar(this.w, { texto, params, varias }); chamar(this.w, { texto: 'commit', varias: true }); return r; }
    catch (e) { chamar(this.w, { texto: 'rollback', varias: true }); throw e; }
  }
  prepare(sql) {
    return {
      get: (...args) => this.sql(...traduzir(sql, args))[0],
      all: (...args) => this.sql(...traduzir(sql, args)),
      run: (...args) => { this.sql(...traduzir(sql, args)); return {}; }
    };
  }
  exec(sql) { this.sql(sql, [], true); }
  // Sem transação em volta: begin, commit e rollback.
  controle(texto) { if (this.fechado) throw new Error('O banco já foi fechado.'); chamar(this.w, { texto, varias: true }); }
  close() {
    if (this.fechado) return;
    this.fechado = true;
    // O banco numa pasta fecha de verdade, para poder abrir de novo; o da memória é dividido entre os testes.
    if (!this.dividido) { chamar(this.w, { fechar: true }); this.w.worker.terminate(); workers.delete(this.w.destino); }
  }
}

// Ou tudo fica gravado, ou nada. As transações são "serializable": o resultado é o mesmo de uma jogada por vez.
export function transacao(banco, faz) {
  for (let tentativa = 1; ; tentativa++) {
    banco.controle(`begin isolation level serializable; set local search_path to ${banco.esquema}, public`);
    banco.emTransacao = true;
    try {
      const r = faz();
      banco.controle('commit');
      return r;
    } catch (e) {
      try { banco.controle('rollback'); } catch {}
      if (!REPETIR.has(e.code) || tentativa >= 5) throw e;
    } finally { banco.emTransacao = false; }
  }
}

// Aplica as migrações que faltam, cada uma numa transação, e anota o nome.
export function migrar(banco) {
  banco.exec(`create schema if not exists ${banco.esquema}; create table if not exists ${banco.esquema}.game_migrations (name text primary key)`);
  const feitas = new Set(banco.prepare('select name from game_migrations').all().map(m => m.name));
  for (const nome of readdirSync(pasta).filter(n => n.endsWith('.sql')).sort()) if (!feitas.has(nome)) transacao(banco, () => {
    banco.exec(readFileSync(new URL(nome, pasta), 'utf8'));
    banco.prepare('insert into game_migrations values (?)').run(nome);
  });
}

// destino: uma URL postgres://, uma pasta do PGlite ou ":memory:" (cada abertura ganha um esquema novo, vazio).
// Nos testes, AGENCIA_TESTE_DB troca o PGlite da memória por um Postgres de verdade (um esquema novo por abertura).
export function abrir(destino, { esquema = 'agencia', migracoes = true } = {}) {
  if (destino === ':memory:') { esquema = `teste_${process.pid}_${++esquemas}`; destino = process.env.AGENCIA_TESTE_DB || destino; }
  if (!/^[a-z_][a-z0-9_]*$/.test(esquema)) throw new Error('Nome de esquema inválido.');
  const banco = new Banco(workerPara(destino), esquema);
  if (migracoes) migrar(banco);
  return banco;
}
