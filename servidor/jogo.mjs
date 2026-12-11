// O jogo: junta os módulos, roda cada jogada inteira ou nada e não repete jogada repetida.
import { transacao } from './banco.mjs';
import { R, exige, perfilDe } from './dominio/base.mjs';
import * as carteira from './dominio/carteira.mjs';
import * as carreira from './dominio/carreira.mjs';
import * as tarefas from './dominio/tarefas.mjs';
import * as escritorio from './dominio/escritorio.mjs';
import * as social from './dominio/social.mjs';
import * as conquistas from './dominio/conquistas.mjs';
import * as ranking from './dominio/ranking.mjs';
import * as agencias from './dominio/agencias.mjs';
import * as visual from './dominio/visual.mjs';
import * as contratos from './dominio/contratos.mjs';

const COMANDOS = { ...carreira.comandos, ...tarefas.comandos, ...escritorio.comandos, ...social.comandos, ...agencias.comandos, ...visual.comandos, ...contratos.comandos };
const SO_LOCAL = ['avancar'];

// relogio() dá a hora em ms; sorteio(), um número de 0 a 1. local: o jogo no seu computador, sem o graao.
export function criar({ banco, cfg, relogio = Date.now, sorteio = Math.random, local = false }) {
  function contexto(id) {
    const c = { banco, cfg, id, sorteio, agora: relogio() }, p = perfilDe(c);
    exige(p, 'NAO_ENCONTRADO', 'Este perfil não existe.', 404);
    if (local) c.agora += p.dev_offset_ms;
    return c;
  }
  function retrato(c) {
    const p = perfilDe(c);
    return {
      agora: c.agora,
      jogador: {
        id: p.id, nome: p.display_name_snapshot, profissao: p.primary_profession, xp: p.general_xp, reputacao: p.reputation, estagio: p.office_level,
        creditos: carteira.saldo(c), energia: carreira.energia(c), trilhas: carreira.trilhas(c), bonus: R.bonus(cfg, escritorio.idsQueContam(c)), cafe: escritorio.proximoCafe(c),
        visivel: !!p.public_office, visual: visual.visualDe(cfg, p)
      },
      mesas: tarefas.mesas(c), itens: escritorio.itens(c), vizinhos: social.vizinhos(c), extrato: carteira.extrato(c),
      avisos: social.avisos(c), recados: social.recadosDe(c, c.id), conquistas: conquistas.minhas(c), bloqueados: social.bloqueados(c),
      agencia: contratos.comPainel(c, agencias.painel(c)), trabalho: agencias.carreira(c), etapas: contratos.minhasEtapas(c),
      diario: banco.prepare('select text texto, created_at em from game_audit_logs where player_id = ? and text is not null order by id desc limit 12').all(c.id).map(x => ({ ...x }))
    };
  }
  return {
    // hospede: o identificador de quem joga no graao. Devolve o perfil dele, novo ou antigo.
    entrar: (hospede, nome) => transacao(banco, () => {
      const p = banco.prepare('select id from game_profiles where host_user_id = ?').get(hospede);
      if (p) return p.id;
      const c = { banco, cfg, sorteio, agora: relogio() };
      carreira.criarPerfil(c, hospede, nome);
      return c.id;
    }),
    // Abrir o jogo também paga os salários vencidos da agência de quem abre.
    // A vitrine da tela de entrada: um escritório do bairro funcionando e o visual de jogadores de verdade (sem nome:
    // quem ainda não entrou não vê quem joga). Só de quem deixa o escritório aberto para visitas.
    vitrine: () => {
      const c = { banco, cfg, sorteio, agora: relogio(), id: 'vitrine' }, v = cfg.vizinhos.reduce((a, b) => (b.estagio > a.estagio ? b : a));
      const visuais = banco.prepare('select look from game_profiles where look is not null and public_office = 1 and primary_profession is not null order by random() limit 12').all()
        .map(p => visual.visualDe(cfg, p)).filter(Boolean).slice(0, 8);
      return {
        agora: c.agora, visuais,
        escritorio: { estagio: v.estagio, xp: v.xp, mesas: v.tarefas.map((_, i) => social.mesaDe(c, v, i).mesa), itens: v.itens.map(([item, x, y, giro], i) => ({ id: `vitrine-${i}`, item, x, y, giro })) }
      };
    },
    estado: id => transacao(banco, () => { const c = contexto(id); agencias.acertar(c); return retrato(c); }),
    talentos: (id, opcoes) => agencias.talentos(contexto(id), opcoes),
    mercado: id => transacao(banco, () => contratos.mercado(contexto(id))),
    placar: (id, opcoes) => ranking.placar(contexto(id), opcoes),
    recados: (id, dono) => social.recadosAbertos(contexto(id), dono),
    // chave: um código que a página inventa para cada jogada. A mesma chave de novo devolve a resposta que já saiu.
    fazer: (id, comando, dados, chave) => transacao(banco, () => {
      exige(Object.hasOwn(COMANDOS, comando) && (local || !SO_LOCAL.includes(comando)), 'COMANDO_INVALIDO', 'Esta jogada não existe.', 404);
      const marca = comando + JSON.stringify(dados), feita = banco.prepare('select command, response from game_requests where player_id = ? and idempotency_key = ?').get(id, chave);
      if (feita) {
        exige(feita.command === marca, 'CHAVE_REPETIDA', 'Esta jogada já foi feita.');
        return { resultado: JSON.parse(feita.response), estado: retrato(contexto(id)) };
      }
      const c = contexto(id);
      agencias.acertar(c);
      const resultado = COMANDOS[comando](c, dados) ?? {}, novas = conquistas.verificar(c);
      if (novas.length) resultado.conquistas = novas;
      banco.prepare('insert into game_requests (player_id, idempotency_key, command, response, created_at) values (?, ?, ?, ?, ?)').run(id, chave, marca, JSON.stringify(resultado), c.agora);
      return { resultado, estado: retrato(contexto(id)) };
    })
  };
}
