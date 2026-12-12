// O lado assíncrono do banco (veja banco.mjs): recebe uma consulta por vez, responde pela porta e acorda quem espera.
import { workerData } from 'node:worker_threads';

const { destino, sinal, porta } = workerData;
// Números grandes (bigint, numeric) voltam como Number do JavaScript, como no resto do jogo.
const NUMEROS = [20, 1700];
const numeros = (linhas, colunas) => {
  const quais = colunas.filter(c => NUMEROS.includes(c.tipo) ).map(c => c.nome);
  if (quais.length) for (const l of linhas) for (const q of quais) if (typeof l[q] === 'string' || typeof l[q] === 'bigint') l[q] = Number(l[q]);
  return linhas;
};

async function conectar() {
  if (/^postgres(ql)?:\/\//.test(destino)) {
    const { default: postgres } = await import('postgres');
    // max 1: uma conexão só, com as transações abertas e fechadas à mão; prepare false: o pooler do Supabase
    // (modo transação) não guarda consultas preparadas.
    const sql = postgres(destino, {
      max: 1, prepare: false, idle_timeout: 20, connect_timeout: 10, onnotice: () => {},
      types: { numero: { to: 20, from: NUMEROS, serialize: String, parse: Number } }
    });
    return {
      consulta: async (texto, params) => { const r = await sql.unsafe(texto, params); return numeros([...r], (r.columns || []).map(c => ({ nome: c.name, tipo: c.type }))); },
      varias: async texto => { await sql.unsafe(texto).simple(); },
      fechar: () => sql.end({ timeout: 5 })
    };
  }
  // O PGlite não entra no pacote de produção: o nome vem de uma variável.
  const nome = '@electric-sql/pglite', { PGlite } = await import(nome);
  const db = new PGlite(destino === ':memory:' ? undefined : destino);
  return {
    consulta: async (texto, params) => { const r = await db.query(texto, params); return numeros(r.rows, r.fields.map(c => ({ nome: c.name, tipo: c.dataTypeID }))); },
    varias: async texto => { await db.exec(texto); },
    fechar: () => db.close()
  };
}

const pronto = conectar();
let fila = Promise.resolve();

function responder(r) {
  porta.postMessage(r);
  Atomics.store(sinal, 0, 1);
  Atomics.notify(sinal, 0);
}

porta.on('message', pedido => {
  fila = fila.then(async () => {
    try {
      const b = await pronto;
      if (pedido.fechar) { await b.fechar(); return responder({ linhas: [] }); }
      if (pedido.varias) { await b.varias(pedido.texto); return responder({ linhas: [] }); }
      responder({ linhas: await b.consulta(pedido.texto, pedido.params) });
    } catch (e) {
      responder({ erro: { message: e.message, code: e.code, detail: e.detail } });
    }
  });
});
