// Ověření příkazů od hráčů. Hostitel nikdy nevěří tomu, co přijde ze sítě.
import { HALF } from './map.js';

const POINT = new Set(['move', 'amove', 'patrol']);

// owners = Set míst, za která smí odesílatel velet. Vrací true, když byl příkaz proveden.
export function applyCommand(world, owners, cmd) {
  if (!cmd || typeof cmd !== 'object' || world.over) return false;
  if (!Array.isArray(cmd.ids) || !cmd.ids.length || cmd.ids.length > 400) return false;
  const units = [];
  for (const id of new Set(cmd.ids)) {
    const u = Number.isInteger(id) ? world.units.get(id) : null;
    if (u && owners.has(u.owner)) units.push(u);
  }
  if (!units.length) return false;
  if (POINT.has(cmd.k)) {
    if (!Number.isFinite(cmd.x) || !Number.isFinite(cmd.z)) return false;
    if (Math.abs(cmd.x) > HALF || Math.abs(cmd.z) > HALF) return false;
    world.order(units, { k: cmd.k, x: cmd.x, z: cmd.z });
    return true;
  }
  if (cmd.k === 'attack') {
    const t = Number.isInteger(cmd.t) ? world.units.get(cmd.t) : null;
    if (!t || t.team === units[0].team || !world.visible(units[0].team, t)) return false;
    world.order(units, { k: 'attack', t: t.id });
    return true;
  }
  if (cmd.k === 'stop') { world.order(units, { k: 'stop' }); return true; }
  return false;
}
