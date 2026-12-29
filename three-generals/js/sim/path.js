// Hledání cesty (A*) na mřížce mapy s vyhlazením trasy.
import { N, CELL, HALF } from './map.js';

export class Pathfinder {
  // sea = hledá cesty lodím po moři
  constructor(map, sea = false) {
    this.nav = sea ? map.seaNav : map.nav;
    const n = N * N;
    this.g = new Float32Array(n); this.stamp = new Uint32Array(n);
    this.closed = new Uint32Array(n); this.from = new Int32Array(n);
    this.run = 0; this.heap = new Int32Array(n * 4); this.key = new Float32Array(n * 4); this.size = 0;
  }
  cell(v) { return Math.min(N - 1, Math.max(0, Math.floor((v + HALF) / CELL))); }

  // Nejbližší volné místo k zadanému bodu.
  nearestFree(x, z) {
    const ci = this.cell(x), cj = this.cell(z);
    if (!this.nav[cj * N + ci]) {
      const lim = HALF - 0.01;
      return { x: Math.min(lim, Math.max(-lim, x)), z: Math.min(lim, Math.max(-lim, z)) };
    }
    for (let r = 1; r < N; r++) {
      let best = null, bd = Infinity;
      for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r) continue;
        if (i < 0 || j < 0 || i >= N || j >= N || this.nav[j * N + i]) continue;
        const px = (i + 0.5) * CELL - HALF, pz = (j + 0.5) * CELL - HALF;
        const d = (px - x) ** 2 + (pz - z) ** 2;
        if (d < bd) { bd = d; best = { x: px, z: pz }; }
      }
      if (best) return best;
    }
    return { x: 0, z: 0 };
  }

  lineClear(x0, z0, x1, z1) {
    const d = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(d / 0.7));
    for (let i = 0; i <= n; i++) {
      const a = this.cell(x0 + ((x1 - x0) * i) / n), b = this.cell(z0 + ((z1 - z0) * i) / n);
      if (this.nav[b * N + a]) return false;
    }
    return true;
  }

  push(node, k) {
    let i = this.size++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.key[p] <= k) break;
      this.key[i] = this.key[p]; this.heap[i] = this.heap[p]; i = p;
    }
    this.key[i] = k; this.heap[i] = node;
  }
  pop() {
    const top = this.heap[0]; this.size--;
    const k = this.key[this.size], node = this.heap[this.size];
    let i = 0;
    for (;;) {
      let c = i * 2 + 1;
      if (c >= this.size) break;
      if (c + 1 < this.size && this.key[c + 1] < this.key[c]) c++;
      if (this.key[c] >= k) break;
      this.key[i] = this.key[c]; this.heap[i] = this.heap[c]; i = c;
    }
    this.key[i] = k; this.heap[i] = node;
    return top;
  }

  // Vrátí seznam bodů trasy (bez startu). Cíl ve skále posune na okraj.
  find(x0, z0, x1, z1) {
    const goal = this.nearestFree(x1, z1);
    if (this.lineClear(x0, z0, goal.x, goal.z)) return [goal];
    const s = this.nearestFree(x0, z0);
    const start = this.cell(s.z) * N + this.cell(s.x);
    const gi = this.cell(goal.x), gj = this.cell(goal.z), end = gj * N + gi;
    const run = ++this.run; this.size = 0;
    const h = (k) => {
      const a = Math.abs((k % N) - gi), b = Math.abs(((k / N) | 0) - gj);
      return Math.max(a, b) + 0.4142 * Math.min(a, b);
    };
    this.g[start] = 0; this.stamp[start] = run; this.from[start] = -1; this.push(start, h(start));
    let found = false;
    while (this.size) {
      const k = this.pop();
      if (this.closed[k] === run) continue;
      this.closed[k] = run;
      if (k === end) { found = true; break; }
      const i = k % N, j = (k / N) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= N || b >= N) continue;
        const n = b * N + a;
        if (this.nav[n] || this.closed[n] === run) continue;
        if (di && dj && (this.nav[j * N + a] || this.nav[b * N + i])) continue;
        const g = this.g[k] + (di && dj ? 1.4142 : 1);
        if (this.stamp[n] !== run || g < this.g[n]) {
          this.g[n] = g; this.stamp[n] = run; this.from[n] = k; this.push(n, g + h(n));
        }
      }
    }
    if (!found) return [goal];
    const pts = [];
    for (let k = end; k !== -1; k = this.from[k]) {
      pts.push({ x: ((k % N) + 0.5) * CELL - HALF, z: (((k / N) | 0) + 0.5) * CELL - HALF });
    }
    pts.reverse(); pts[pts.length - 1] = goal;
    // Vyhlazení: vynechej body, které jdou objet přímo.
    const out = []; let cx = x0, cz = z0, i = 0;
    while (i < pts.length) {
      let j = Math.min(pts.length - 1, i + 40);
      while (j > i && !this.lineClear(cx, cz, pts[j].x, pts[j].z)) j--;
      out.push(pts[j]); cx = pts[j].x; cz = pts[j].z; i = j + 1;
    }
    return out;
  }
}
