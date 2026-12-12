// Loja, estoque, lugar dos móveis, tamanho do escritório e café.
import { randomUUID } from 'node:crypto';
import { R, exige, perfilDe, registrar } from './base.mjs';
import { lancar } from './carteira.mjs';
import { mudarEnergia } from './carreira.mjs';

export const itens = (c, quem = c.id) => c.banco.prepare('select i.id, i.item_id item, p.position_x x, p.position_y y, p.rotation giro from game_player_inventory i left join game_office_placements p on p.inventory_item_id = i.id where i.player_id = ? order by i.acquired_at, i.seq').all(quem).map(x => ({ ...x }));
const postos = c => itens(c).filter(i => i.x !== null);
// Contam os equipamentos de mesa e os móveis que estão na sala.
export const idsQueContam = c => itens(c).filter(i => i.x !== null || !R.item(c.cfg, i.item)?.tamanho).map(i => i.item);
function meu(c, id) {
  const i = itens(c).find(x => x.id === id);
  exige(i, 'NAO_ENCONTRADO', 'Este item não existe.', 404);
  return i;
}
const tirar = (c, id) => c.banco.prepare('delete from game_office_placements where inventory_item_id = ?').run(id);
// Quando dá para passar o próximo café.
export function proximoCafe(c) {
  const { em } = c.banco.prepare(`select max(created_at) em from game_audit_logs where player_id = ? and type = 'office.coffee'`).get(c.id);
  return em === null ? 0 : em + c.cfg.cafe.cadaHoras * R.HORA;
}

export const comandos = {
  comprar(c, { item: qual }) {
    const i = R.item(c.cfg, qual), tem = itens(c);
    exige(i, 'ITEM_INVALIDO', 'Este item não existe.', 400);
    exige(R.nivelDe(c.cfg, perfilDe(c).general_xp) >= i.nivel, 'NIVEL_BAIXO', `Abre no nível ${i.nivel}.`);
    exige(!i.pede || tem.some(x => x.item === i.pede), 'FALTA_ITEM', `Antes, compre ${R.item(c.cfg, i.pede)?.nome}.`);
    exige(!i.unico || !tem.some(x => x.item === i.id), 'JA_TEM', 'Você já tem este item.');
    exige(tem.length < c.cfg.limites.itens, 'ESTOQUE_CHEIO', 'Seu estoque está cheio.');
    const id = randomUUID();
    lancar(c, -i.preco, 'office.item_purchased', i.nome, id);
    c.banco.prepare('insert into game_player_inventory (id, player_id, item_id, acquired_at) values (?, ?, ?, ?)').run(id, c.id, i.id, c.agora);
    registrar(c, 'office.item_purchased', `Você comprou: ${i.nome}.`, { item: i.id });
    return { id };
  },
  posicionar(c, { id, x, y, giro }) {
    const i = meu(c, id), outros = postos(c).filter(p => p.id !== id);
    if (giro === 1 && !R.item(c.cfg, i.item).gira) giro = 0;
    exige((giro === 0 || giro === 1) && R.cabe(c.cfg, perfilDe(c).office_level, outros, { item: i.item, x, y, giro }), 'NAO_CABE', 'Não cabe neste lugar.');
    c.banco.prepare('insert into game_office_placements (inventory_item_id, position_x, position_y, rotation) values (?, ?, ?, ?) on conflict (inventory_item_id) do update set position_x = excluded.position_x, position_y = excluded.position_y, rotation = excluded.rotation').run(id, x, y, giro);
    registrar(c, 'office.item_placed', null, { item: i.item, x, y, giro });
  },
  guardar(c, { id }) {
    const i = meu(c, id);
    tirar(c, id);
    registrar(c, 'office.item_stored', null, { item: i.item });
  },
  ampliar(c) {
    const p = perfilDe(c), n = p.office_level + 1, novo = R.estagio(c.cfg, n);
    exige(novo, 'ULTIMO_ESTAGIO', 'Este já é o maior escritório.');
    exige(R.nivelDe(c.cfg, p.general_xp) >= novo.nivel, 'NIVEL_BAIXO', `Abre no nível ${novo.nivel}.`);
    lancar(c, -novo.custo, 'office.upgraded', `Mudança para ${novo.nome}`, String(n));
    c.banco.prepare('update game_profiles set office_level = ? where id = ?').run(n, c.id);
    // o que ficou no caminho das mesas novas volta para o estoque
    const ficam = []; let guardados = 0;
    for (const q of postos(c)) if (R.cabe(c.cfg, n, ficam, q)) ficam.push(q); else { tirar(c, q.id); guardados++; }
    registrar(c, 'office.upgraded', `Seu escritório agora é: ${novo.nome}.`, { estagio: n, guardados });
    return { guardados };
  },
  cafe(c, { id }) {
    const i = meu(c, id);
    exige(R.item(c.cfg, i.item).acao === 'cafe', 'ITEM_INVALIDO', 'Este item não faz café.', 400);
    exige(i.x !== null, 'GUARDADO', 'Ponha a cafeteira na sala primeiro.');
    exige(c.agora >= proximoCafe(c), 'CAFE_PASSANDO', 'O próximo café ainda está passando.');
    mudarEnergia(c, c.cfg.cafe.energia);
    registrar(c, 'office.coffee');
    return { energia: c.cfg.cafe.energia };
  }
};
