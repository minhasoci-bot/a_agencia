// O que todo módulo do jogo usa.
// c, o contexto de uma jogada: { banco, cfg, id (quem joga), agora (a hora de quem joga), sorteio }
import '../../js/regras.js';

export const R = globalThis.Agencia;

// Um erro que quem joga deve ver. O código não muda; a mensagem é para a tela.
export class Falha extends Error {
  constructor(codigo, mensagem, status = 409) { super(mensagem); Object.assign(this, { codigo, status }); }
}
export function exige(certo, codigo, mensagem, status) { if (!certo) throw new Falha(codigo, mensagem, status); }

export const perfilDe = c => c.banco.prepare('select * from game_profiles where id = ?').get(c.id);
// Guarda o acontecimento. texto: a frase do diário, se houver.
export const registrarPara = (c, quem, tipo, texto = null, dados = {}) => c.banco.prepare('insert into game_audit_logs (player_id, type, text, data, created_at) values (?, ?, ?, ?, ?)').run(quem, tipo, texto, JSON.stringify(dados), c.agora);
export const registrar = (c, tipo, texto, dados) => registrarPara(c, c.id, tipo, texto, dados);
// Tira o que não é texto e junta os espaços.
export const limpar = texto => String(texto ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e]/g, ' ').replace(/\s+/g, ' ').trim();
export const DIA = 24 * R.HORA;
// Um aviso para alguém (pode ser quem joga). Aparece na aba Avisos do diário.
export const avisar = (c, para, tipo, texto, dados = {}) => c.banco.prepare('insert into game_notifications (player_id, type, text, data, created_at) values (?, ?, ?, ?, ?)').run(para, tipo, texto, JSON.stringify(dados), c.agora);
// O começo do dia (UTC) da hora de quem joga. Os limites diários contam a partir dele.
export const inicioDoDia = c => Math.floor(c.agora / (24 * R.HORA)) * 24 * R.HORA;
