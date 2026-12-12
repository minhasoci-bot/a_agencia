// Servidor HTTP, autenticação por sessão/graao, rate limit e rotas /api/v1/game/*.
import { createHmac, createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';
import { Falha } from './dominio/base.mjs';

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.woff2': 'font/woff2'
};

const COOKIE = 'agencia_sessao';
const MAX_BODY = 16 * 1024;
const TTL_SESSAO_MS = 7 * 24 * 60 * 60 * 1000;

const hashToken = token => createHash('sha256').update(token).digest('hex');

export function assinarTokenGraao(payload, segredo) {
  const corpo = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = createHmac('sha256', segredo).update(corpo).digest('base64url');
  return `${corpo}.${sig}`;
}

export function verificarTokenGraao(token, segredo, agora = Date.now()) {
  if (typeof token !== 'string' || !segredo) return null;
  const partes = token.split('.');
  if (partes.length !== 2) return null;
  const [corpo, sig] = partes;
  const esperado = createHmac('sha256', segredo).update(corpo).digest();
  let recebida;
  try { recebida = Buffer.from(sig, 'base64url'); } catch { return null; }
  if (recebida.length !== esperado.length || !timingSafeEqual(recebida, esperado)) return null;
  try {
    const dados = JSON.parse(Buffer.from(corpo, 'base64url').toString('utf8'));
    if (!dados || typeof dados.sub !== 'string' || !dados.sub.trim()) return null;
    if (typeof dados.exp !== 'number' || dados.exp <= agora) return null;
    return {
      sub: dados.sub.trim().slice(0, 120),
      nome: typeof dados.name === 'string' && dados.name.trim() ? dados.name.trim().slice(0, 40) : 'Profissional'
    };
  } catch {
    return null;
  }
}

function lerCookies(req) {
  const brutos = req.headers.cookie;
  if (!brutos) return {};
  const mapa = {};
  for (const par of brutos.split(';')) {
    const idx = par.indexOf('=');
    if (idx > 0) mapa[par.slice(0, idx).trim()] = decodeURIComponent(par.slice(idx + 1).trim());
  }
  return mapa;
}

// Na Vercel, o corpo pode já vir lido em req.body.
async function lerJson(req) {
  if (req.body !== undefined && req.body !== null) {
    const b = req.body;
    if (typeof b === 'object' && !Buffer.isBuffer(b)) {
      if (Array.isArray(b)) throw new Falha('JSON_INVALIDO', 'Dados inválidos na requisição.', 400);
      return b;
    }
    return lerTexto(Buffer.isBuffer(b) ? b.toString('utf8') : String(b));
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_BODY) throw new Falha('CORPO_GRANDE', 'Requisição muito grande.', 413);
    chunks.push(chunk);
  }
  return lerTexto(Buffer.concat(chunks).toString('utf8'));
}
function lerTexto(bruto) {
  if (bruto.length > MAX_BODY) throw new Falha('CORPO_GRANDE', 'Requisição muito grande.', 413);
  const texto = bruto.trim();
  if (!texto) return {};
  try {
    const dado = JSON.parse(texto);
    if (!dado || typeof dado !== 'object' || Array.isArray(dado)) throw new Error('objeto');
    return dado;
  } catch {
    throw new Falha('JSON_INVALIDO', 'Dados inválidos na requisição.', 400);
  }
}

function enviarJson(res, status, corpo, requestId, headersExtras = {}) {
  const json = JSON.stringify(corpo);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Request-Id': requestId,
    'X-Content-Type-Options': 'nosniff',
    ...headersExtras
  }).end(json);
}

function enviarErro(res, status, codigo, mensagem, requestId, headersExtras = {}) {
  enviarJson(res, status, { error: { code: codigo, message: mensagem, requestId } }, requestId, headersExtras);
}

// Quem pede: na Vercel, o primeiro endereço de x-forwarded-for (posto por ela); fora dela, a conexão.
const ipDe = req => (process.env.VERCEL && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket?.remoteAddress;

export const criarServidorHttp = opcoes => createServer(criarTratador(opcoes));

// O tratador das requisições, o mesmo no servidor local e na função da Vercel (api/jogo.mjs).
export function criarTratador({
  pasta,
  banco,
  jogo,
  cfg,
  relogio = Date.now,
  local = false,
  authSecret = process.env.GRAAO_AUTH_SECRET || '',
  frameAncestors = process.env.GRAAO_FRAME_ANCESTORS || '',
  logger = null
}) {
  const pastaBase = pasta.endsWith(sep) ? pasta : pasta + sep;
  const inicioServidor = relogio();
  const metricas = { requestsTotal: 0, errorsTotal: 0, commandsTotal: 0 };
  const janelaRate = new Map();

  function checarRateLimit(chave) {
    const limite = cfg.limites?.jogadasPorMinuto || 60;
    const agora = relogio();
    const corte = agora - 60_000;
    const lista = (janelaRate.get(chave) || []).filter(t => t > corte);
    if (lista.length >= limite) {
      janelaRate.set(chave, lista);
      return false;
    }
    lista.push(agora);
    janelaRate.set(chave, lista);
    return true;
  }

  function criarSessao(playerId) {
    const token = randomBytes(32).toString('base64url');
    const tokenHash = hashToken(token);
    const expira = relogio() + TTL_SESSAO_MS;
    banco.prepare('insert into game_sessions (token_hash, player_id, expires_at) values (?, ?, ?)').run(tokenHash, playerId, expira);
    return { token, expira };
  }

  function cookieDeSessao(req, token, maxAgeSeg = Math.floor(TTL_SESSAO_MS / 1000)) {
    const https = req.headers['x-forwarded-proto'] === 'https' || req.socket?.encrypted;
    const partes = [`${COOKIE}=${encodeURIComponent(token)}`, 'Path=/', 'HttpOnly', `Max-Age=${maxAgeSeg}`];
    if (https) partes.push('SameSite=None', 'Secure');
    else partes.push('SameSite=Lax');
    return partes.join('; ');
  }

  function sessaoDe(req) {
    const auth = req.headers.authorization;
    let token = null;
    if (typeof auth === 'string' && auth.startsWith('Bearer ')) token = auth.slice(7).trim();
    else token = lerCookies(req)[COOKIE] || null;
    if (!token) return null;
    const tokenHash = hashToken(token);
    const row = banco.prepare('select player_id, expires_at from game_sessions where token_hash = ?').get(tokenHash);
    if (!row || row.expires_at <= relogio()) {
      if (row) banco.prepare('delete from game_sessions where token_hash = ?').run(tokenHash);
      return null;
    }
    return { playerId: row.player_id, tokenHash };
  }

  function headersSeguranca(paraPagina = false) {
    const h = {
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin'
    };
    if (paraPagina && frameAncestors) {
      h['Content-Security-Policy'] = `frame-ancestors ${frameAncestors}`;
    }
    return h;
  }

  function resolverComando(metodo, caminho) {
    if (metodo !== 'POST') return null;
    if (caminho === '/api/v1/game/profile/profession') return { cmd: 'profissao', map: b => ({ profissao: b.profissao }) };
    if (caminho === '/api/v1/game/tasks/accept') return { cmd: 'aceitar', map: b => ({ tarefa: b.tarefa, mesa: b.mesa, abordagem: b.abordagem }) };
    if (caminho === '/api/v1/game/office/items/purchase') return { cmd: 'comprar', map: b => ({ item: b.item }) };
    if (caminho === '/api/v1/game/office/items/place') return { cmd: 'posicionar', map: b => ({ id: b.id, x: b.x, y: b.y, giro: b.giro }) };
    if (caminho === '/api/v1/game/office/items/store') return { cmd: 'guardar', map: b => ({ id: b.id }) };
    if (caminho === '/api/v1/game/office/upgrade') return { cmd: 'ampliar', map: () => ({}) };
    if (caminho === '/api/v1/game/office/coffee') return { cmd: 'cafe', map: b => ({ id: b.id }) };
    if (caminho === '/api/v1/game/social/help') return { cmd: 'ajudar', map: b => ({ vizinho: b.vizinho, mesa: b.mesa }) };
    if (caminho === '/api/v1/game/social/visit') return { cmd: 'visitar', map: b => ({ vizinho: b.vizinho }) };
    if (caminho === '/api/v1/game/social/notes') return { cmd: 'recado', map: b => ({ vizinho: b.vizinho, texto: b.texto }) };
    if (caminho === '/api/v1/game/social/block') return { cmd: 'bloquear', map: b => ({ jogador: b.jogador }) };
    if (caminho === '/api/v1/game/social/unblock') return { cmd: 'desbloquear', map: b => ({ jogador: b.jogador }) };
    if (caminho === '/api/v1/game/social/report') return { cmd: 'denunciar', map: b => ({ jogador: b.jogador, motivo: b.motivo, recado: b.recado ?? null }) };
    if (caminho === '/api/v1/game/profile/look') return { cmd: 'visual', map: b => ({ visual: b.visual }) };
    if (caminho === '/api/v1/game/profile/privacy') return { cmd: 'privacidade', map: b => ({ visivel: b.visivel }) };
    if (caminho === '/api/v1/game/notifications/read') return { cmd: 'lerAvisos', map: () => ({}) };
    if (caminho === '/api/v1/game/dev/advance') return { cmd: 'avancar', map: () => ({}) };
    if (caminho === '/api/v1/game/profile/recruitment') return { cmd: 'recrutamento', map: b => ({ aberto: b.aberto }) };
    if (caminho === '/api/v1/game/agency/found') return { cmd: 'fundarAgencia', map: b => ({ nome: b.nome, tipo: b.tipo, descricao: b.descricao ?? '', aceitoTermos: b.aceitoTermos }) };
    if (caminho === '/api/v1/game/agency/update') return { cmd: 'editarAgencia', map: b => ({ descricao: b.descricao }) };
    if (caminho === '/api/v1/game/agency/deposit') return { cmd: 'depositar', map: b => ({ valor: b.valor }) };
    if (caminho === '/api/v1/game/agency/departments') return { cmd: 'criarDepartamento', map: b => ({ tipo: b.tipo }) };
    if (caminho === '/api/v1/game/agency/jobs') return { cmd: 'publicarVaga', map: b => ({ titulo: b.titulo, profissao: b.profissao, cargo: b.cargo, salario: b.salario, nivelMinimo: b.nivelMinimo ?? 1 }) };
    if (caminho === '/api/v1/game/agency/offers') return { cmd: 'enviarOferta', map: b => ({ jogador: b.jogador, cargo: b.cargo, salario: b.salario, vaga: b.vaga ?? null }) };
    if (caminho === '/api/v1/game/agency/leave') return { cmd: 'sairDaAgencia', map: () => ({}) };
    if (caminho === '/api/v1/game/agency/close') return { cmd: 'fecharAgencia', map: () => ({}) };

    // Contratos coletivos (Fase 4).
    const mAceite = caminho.match(/^\/api\/v1\/game\/agency\/contracts\/([^/]+)\/accept$/);
    if (mAceite) { const oferta = mAceite[1]; return { cmd: 'aceitarContrato', map: () => ({ oferta }) }; }
    const mContrato = caminho.match(/^\/api\/v1\/game\/contracts\/([^/]+)\/(assignments|outsource|deliver|abandon)$/);
    if (mContrato) {
      const [, contrato, acao] = mContrato;
      if (acao === 'deliver') return { cmd: 'entregarContrato', map: () => ({ contrato }) };
      if (acao === 'abandon') return { cmd: 'desistirContrato', map: () => ({ contrato }) };
      if (acao === 'outsource') return { cmd: 'terceirizarEtapa', map: b => ({ contrato, etapa: b.etapa, jogador: b.jogador, valor: b.valor }) };
      return { cmd: 'atribuirEtapa', map: b => ({ contrato, etapa: b.etapa, jogador: b.jogador }) };
    }
    const mEtapa = caminho.match(/^\/api\/v1\/game\/contracts\/([^/]+)\/stages\/([^/]+)\/(start|complete|release|respond)$/);
    if (mEtapa) {
      const [, contrato, etapa, acao] = mEtapa, cmd = { start: 'iniciarEtapa', complete: 'concluirEtapa', release: 'liberarEtapa', respond: 'responderEtapa' }[acao];
      return { cmd, map: b => (acao === 'respond' ? { contrato, etapa, aceitar: b.aceitar } : { contrato, etapa }) };
    }

    // /agency/<coisa>/<id>/<ação>
    const mAgencia = caminho.match(/^\/api\/v1\/game\/agency\/(jobs|applications|offers|members)\/([^/]+)\/(close|apply|reject|cancel|respond|update|remove)$/);
    if (mAgencia) {
      const [, coisa, id, acao] = mAgencia, rotas = {
        'jobs/close': ['fecharVaga', () => ({ id })],
        'jobs/apply': ['candidatar', b => ({ vaga: id, mensagem: b.mensagem ?? '' })],
        'applications/reject': ['recusarCandidatura', () => ({ id })],
        'offers/cancel': ['cancelarOferta', () => ({ id })],
        'offers/respond': ['responderOferta', b => ({ id, aceitar: b.aceitar })],
        'members/update': ['mudarCargo', b => ({ membro: id, cargo: b.cargo, departamento: b.departamento, salario: b.salario })],
        'members/remove': ['desligar', () => ({ membro: id })]
      }, r = rotas[coisa + '/' + acao];
      return r ? { cmd: r[0], map: r[1] } : null;
    }

    const mRecado = caminho.match(/^\/api\/v1\/game\/social\/notes\/([^/]+)\/remove$/);
    if (mRecado) { const id = mRecado[1]; return { cmd: 'apagarRecado', map: () => ({ id }) }; }

    const mTarefa = caminho.match(/^\/api\/v1\/game\/tasks\/([^/]+)\/(resolve|speedup|claim)$/);
    if (mTarefa) {
      const id = decodeURIComponent(mTarefa[1]);
      const acao = mTarefa[2] === 'resolve' ? 'resolver' : mTarefa[2] === 'speedup' ? 'adiantar' : 'entregar';
      return { cmd: acao, map: () => ({ id }) };
    }
    return null;
  }

  function logar(info) {
    if (typeof logger === 'function') logger(info);
  }

  return async (req, res) => {
    const requestId = req.headers['x-request-id'] ? String(req.headers['x-request-id']).slice(0, 64) : randomUUID();
    const inicioReq = Date.now();
    metricas.requestsTotal++;
    const metodo = req.method || 'GET';
    let caminho = '/';
    try {
      caminho = decodeURIComponent(new URL(req.url || '/', 'http://local').pathname);
    } catch {
      metricas.errorsTotal++;
      return enviarErro(res, 400, 'URL_INVALIDA', 'Endereço inválido.', requestId);
    }

    const finalizar = (status, code = null) => {
      logar({ requestId, method: metodo, path: caminho, status, durationMs: Date.now() - inicioReq, code });
    };

    try {
      if (caminho.startsWith('/api/v1/game/')) {
        if (metodo === 'GET' && caminho === '/api/v1/game/health') {
          finalizar(200);
          return enviarJson(res, 200, {
            ok: true,
            local,
            uptimeSeconds: Math.floor((relogio() - inicioServidor) / 1000),
            requestsTotal: metricas.requestsTotal,
            commandsTotal: metricas.commandsTotal,
            errorsTotal: metricas.errorsTotal
          }, requestId);
        }

        if (metodo === 'GET' && caminho === '/api/v1/game/showcase') {
          finalizar(200);
          return enviarJson(res, 200, { local, cfg, ...jogo.vitrine() }, requestId);
        }

        if (metodo === 'POST' && caminho === '/api/v1/game/auth/local') {
          if (!local) throw new Falha('NAO_PERMITIDO', 'Entrada local desabilitada.', 403);
          const ip = ipDe(req) || 'local';
          if (!checarRateLimit(`auth:${ip}`)) throw new Falha('RATE_LIMITED', 'Muitas tentativas em sequência. Aguarde um instante.', 429);
          const body = await lerJson(req);
          const nome = typeof body.nome === 'string' && body.nome.trim() ? body.nome.trim().slice(0, 40) : 'Você';
          const conta = typeof body.conta === 'string' && body.conta.trim() ? body.conta.trim().slice(0, 60) : 'padrao';
          const playerId = jogo.entrar(`local:${conta}`, nome);
          const { token } = criarSessao(playerId);
          finalizar(200);
          return enviarJson(res, 200, { ok: true, local, estado: jogo.estado(playerId), cfg }, requestId, {
            'Set-Cookie': cookieDeSessao(req, token)
          });
        }

        if (metodo === 'POST' && caminho === '/api/v1/game/auth/graao') {
          if (!authSecret) throw new Falha('AUTH_NAO_CONFIGURADO', 'Autenticação externa não configurada.', 503);
          const ip = ipDe(req) || 'graao';
          if (!checarRateLimit(`auth:${ip}`)) throw new Falha('RATE_LIMITED', 'Muitas tentativas em sequência. Aguarde um instante.', 429);
          const body = await lerJson(req);
          const verificado = verificarTokenGraao(body.token, authSecret, relogio());
          if (!verificado) throw new Falha('TOKEN_INVALIDO', 'Sessão do graao inválida ou expirada.', 401);
          const playerId = jogo.entrar(`graao:${verificado.sub}`, verificado.nome);
          const { token } = criarSessao(playerId);
          finalizar(200);
          return enviarJson(res, 200, { ok: true, local, estado: jogo.estado(playerId), cfg }, requestId, {
            'Set-Cookie': cookieDeSessao(req, token)
          });
        }

        if (metodo === 'POST' && caminho === '/api/v1/game/auth/logout') {
          const s = sessaoDe(req);
          if (s) banco.prepare('delete from game_sessions where token_hash = ?').run(s.tokenHash);
          finalizar(200);
          return enviarJson(res, 200, { ok: true }, requestId, {
            'Set-Cookie': cookieDeSessao(req, '', 0)
          });
        }

        const sessao = sessaoDe(req);
        if (!sessao) throw new Falha('NAO_AUTENTICADO', 'Faça login para acessar seu escritório.', 401);

        if (metodo === 'GET' && caminho === '/api/v1/game/bootstrap') {
          finalizar(200);
          return enviarJson(res, 200, { local, estado: jogo.estado(sessao.playerId), cfg }, requestId);
        }
        if (metodo === 'GET' && caminho === '/api/v1/game/state') {
          finalizar(200);
          return enviarJson(res, 200, { local, estado: jogo.estado(sessao.playerId) }, requestId);
        }
        if (metodo === 'GET' && caminho === '/api/v1/game/notifications') {
          finalizar(200);
          return enviarJson(res, 200, jogo.estado(sessao.playerId).avisos, requestId);
        }
        if (metodo === 'GET' && caminho === '/api/v1/game/leaderboards') {
          const q = new URL(req.url, 'http://local').searchParams;
          finalizar(200);
          return enviarJson(res, 200, jogo.placar(sessao.playerId, { tipo: q.get('tipo') || 'reputacao', profissao: q.get('profissao') }), requestId);
        }
        const mNotas = metodo === 'GET' && caminho.match(/^\/api\/v1\/game\/offices\/([^/]+)\/notes$/);
        if (mNotas) {
          finalizar(200);
          return enviarJson(res, 200, { recados: jogo.recados(sessao.playerId, mNotas[1]) }, requestId);
        }
        if (metodo === 'GET' && caminho === '/api/v1/game/agency') {
          finalizar(200);
          return enviarJson(res, 200, { agencia: jogo.estado(sessao.playerId).agencia }, requestId);
        }
        if (metodo === 'GET' && caminho === '/api/v1/game/jobs') {
          finalizar(200);
          return enviarJson(res, 200, jogo.estado(sessao.playerId).trabalho, requestId);
        }
        if (metodo === 'GET' && caminho === '/api/v1/game/market/contracts') {
          finalizar(200);
          return enviarJson(res, 200, jogo.mercado(sessao.playerId), requestId);
        }
        if (metodo === 'GET' && caminho === '/api/v1/game/agency/talents') {
          const q = new URL(req.url, 'http://local').searchParams;
          finalizar(200);
          return enviarJson(res, 200, { talentos: jogo.talentos(sessao.playerId, { profissao: q.get('profissao') || null }) }, requestId);
        }
        if (metodo === 'GET' && caminho === '/api/v1/game/profile') {
          finalizar(200);
          return enviarJson(res, 200, { jogador: jogo.estado(sessao.playerId).jogador }, requestId);
        }
        if (metodo === 'GET' && caminho === '/api/v1/game/office') {
          const e = jogo.estado(sessao.playerId);
          finalizar(200);
          return enviarJson(res, 200, { estagio: e.jogador.estagio, itens: e.itens, mesas: e.mesas }, requestId);
        }
        if (metodo === 'GET' && caminho === '/api/v1/game/tasks') {
          finalizar(200);
          return enviarJson(res, 200, { mesas: jogo.estado(sessao.playerId).mesas, catalogo: cfg.profissoes }, requestId);
        }
        if (metodo === 'GET' && caminho === '/api/v1/game/wallet') {
          const e = jogo.estado(sessao.playerId);
          finalizar(200);
          return enviarJson(res, 200, { creditos: e.jogador.creditos, extrato: e.extrato }, requestId);
        }

        const rota = resolverComando(metodo, caminho);
        if (rota) {
          if (!checarRateLimit(`cmd:${sessao.playerId}`)) {
            throw new Falha('RATE_LIMITED', 'Muitas jogadas seguidas. Aguarde alguns segundos.', 429);
          }
          const body = await lerJson(req);
          const chaveHeader = req.headers['idempotency-key'];
          const chave = typeof chaveHeader === 'string' && chaveHeader.trim()
            ? chaveHeader.trim().slice(0, 120)
            : typeof body.chave === 'string' && body.chave.trim()
              ? body.chave.trim().slice(0, 120)
              : randomUUID();
          metricas.commandsTotal++;
          const resposta = jogo.fazer(sessao.playerId, rota.cmd, rota.map(body), chave);
          finalizar(200);
          return enviarJson(res, 200, resposta, requestId);
        }

        throw new Falha('ROTA_INVALIDA', 'Endpoint não encontrado.', 404);
      }

      if (metodo !== 'GET' && metodo !== 'HEAD') {
        metricas.errorsTotal++;
        return res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Método não permitido');
      }

      const relativo = caminho === '/' ? 'index.html' : caminho.replace(/^\/+/, '');
      const arquivo = join(pastaBase, relativo);
      const tipo = TIPOS[extname(arquivo)];
      if (!tipo || !arquivo.startsWith(pastaBase)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...headersSeguranca() }).end('Não encontrado');
        return;
      }
      const corpo = await readFile(arquivo);
      res.writeHead(200, {
        'Content-Type': tipo,
        'Cache-Control': 'no-store',
        ...headersSeguranca(extname(arquivo) === '.html')
      }).end(metodo === 'HEAD' ? undefined : corpo);
    } catch (e) {
      metricas.errorsTotal++;
      if (e instanceof Falha) {
        finalizar(e.status || 409, e.codigo);
        return enviarErro(res, e.status || 409, e.codigo, e.message, requestId);
      }
      if (e?.code === 'ENOENT') {
        return res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...headersSeguranca() }).end('Não encontrado');
      }
      finalizar(500, 'ERRO_INTERNO');
      logar({ requestId, method: metodo, path: caminho, status: 500, erro: String(e?.stack || e) });
      return enviarErro(res, 500, 'ERRO_INTERNO', 'Erro interno ao processar a jogada.', requestId);
    }
  };
}
