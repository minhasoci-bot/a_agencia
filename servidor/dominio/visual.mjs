// O visual de quem joga: guarda só peças e cores que existem no catálogo (config.visual). O desenho fica na página.
import { exige, perfilDe, registrar } from './base.mjs';

const CORES = { pele: 'peles', corCabelo: 'cabelos', corCima: 'roupas', corBaixo: 'roupas', corPes: 'roupas', corChapeu: 'roupas' };
const PECAS = ['rosto', 'cabelo', 'cima', 'baixo', 'pes', 'chapeu', 'oculos', 'barba'];

// Confere tudo e devolve um visual limpo, só com as chaves conhecidas.
export function validar(cfg, v) {
  exige(v && typeof v === 'object' && !Array.isArray(v), 'VISUAL_INVALIDO', 'Visual inválido.', 400);
  const limpo = {};
  for (const k of PECAS) { exige(cfg.visual.partes[k].includes(v[k]), 'VISUAL_INVALIDO', `Peça inválida: ${k}.`, 400); limpo[k] = v[k]; }
  for (const [k, paleta] of Object.entries(CORES)) { exige(Number.isInteger(v[k]) && v[k] >= 0 && v[k] < cfg.visual[paleta].length, 'VISUAL_INVALIDO', `Cor inválida: ${k}.`, 400); limpo[k] = v[k]; }
  return limpo;
}

// O visual guardado, ou nulo. Um visual de uma versão antiga do catálogo, que não vale mais, conta como nulo.
export function visualDe(cfg, perfil) {
  if (!perfil?.look) return null;
  try { return validar(cfg, JSON.parse(perfil.look)); } catch { return null; }
}

export const comandos = {
  visual(c, { visual }) {
    const v = validar(c.cfg, visual), primeiro = !perfilDe(c).look;
    c.banco.prepare('update game_profiles set look = ? where id = ?').run(JSON.stringify(v), c.id);
    registrar(c, 'profile.look', primeiro ? 'Você montou seu visual.' : null, {});
    return { visual: v };
  }
};
