// Jednoduchý počítačový velitel pro etapu 1 (jen tanky).
const LEVEL = {
  lehka: { wait: 45, every: 4, share: 0.5, focus: false },
  stredni: { wait: 25, every: 2, share: 1, focus: false },
  tezka: { wait: 10, every: 1, share: 1, focus: true },
};

export class Bot {
  constructor(slot, difficulty, wait) {
    this.slot = slot; this.cfg = LEVEL[difficulty] || LEVEL.stredni;
    this.startAt = null; this.wait = wait ?? this.cfg.wait; this.next = 0;
  }
  update(world) {
    if (this.startAt === null) this.startAt = world.time + this.wait;
    if (world.time < this.startAt || world.time < this.next || world.over) return;
    this.next = world.time + this.cfg.every;
    const mine = world.list.filter((u) => u.owner === this.slot);
    if (!mine.length) return;
    const team = mine[0].team;
    const foes = world.list.filter((u) => u.team !== team && world.visible(team, u));
    if (!foes.length) return;
    let cx = 0, cz = 0;
    for (const u of mine) { cx += u.x / mine.length; cz += u.z / mine.length; }
    const goal = foes.reduce((a, b) => (Math.hypot(a.x - cx, a.z - cz) <= Math.hypot(b.x - cx, b.z - cz) ? a : b));
    const idle = mine.filter((u) => u.order.k === 'idle' && !u.target);
    const count = Math.max(1, Math.ceil(mine.length * this.cfg.share));
    const busy = mine.length - idle.length;
    const send = idle.slice(0, Math.max(0, count - busy));
    if (send.length) world.order(send, { k: 'amove', x: goal.x, z: goal.z });
    if (this.cfg.focus) {
      // Těžký protivník soustředí palbu na nejslabší cíl v dostřelu.
      const fighting = mine.filter((u) => u.target);
      if (!fighting.length) return;
      const weak = foes.filter((e) => fighting.some((u) => world.canShoot(u, e))).sort((a, b) => a.hp - b.hp)[0];
      if (weak) for (const u of fighting) if (world.canShoot(u, weak)) u.target = weak.id;
    }
  }
}
