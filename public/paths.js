// Finds a walking route around furniture and walls, and the small steps to use a chair.

/** Returns route(from, to): corner points that never cross a wall or furniture. */
export function createPaths(office) {
  const G = 0.15, X0 = -14.4, Z0 = -33, nx = 192, nz = 320, cost = new Uint8Array(nx * nz).fill(255), R = 0.25, TIGHT = 0.1;
  const at = (x, z) => { const i = Math.round((x - X0) / G), k = Math.round((z - Z0) / G); return i < 0 || k < 0 || i >= nx || k >= nz ? -1 : k * nx + i; };
  const measure = (i0 = 0, i1 = nx, k0 = 0, k1 = nz) => { for (let k = k0; k < k1; k++) for (let i = i0; i < i1; i++) {
    const x = X0 + i * G, z = Z0 + k * G;
    let gap = 9; for (const c of office.colliders) { const px = Math.max(c.x1, Math.min(x, c.x2)), pz = Math.max(c.z1, Math.min(z, c.z2)); gap = Math.min(gap, Math.hypot(x - px, z - pz)); }
    // Normal floor costs 1. A narrow gap, like between a sofa and its table, costs more. Chairs are only crossed when there is no other way.
    cost[k * nx + i] = gap <= TIGHT ? 255 : office.moving.some((c) => !c.off && (c.x - x) ** 2 + (c.z - z) ** 2 < 0.2) ? 60 : gap < R ? 8 : 1;
  } };
  measure();
  const point = (n) => [X0 + (n % nx) * G, Z0 + Math.floor(n / nx) * G];
  /** True when a straight line cuts through a wall or furniture. */
  const cuts = (x, z, [px, pz]) => { const n = Math.ceil(Math.hypot(px - x, pz - z) / 0.05); for (let i = 1; i <= n; i++) { const qx = x + ((px - x) * i) / n, qz = z + ((pz - z) * i) / n; if (office.colliders.some((c) => qx > c.x1 && qx < c.x2 && qz > c.z1 && qz < c.z2)) return true; } return false; };
  /** The nearest free cell that you can reach in a straight line. */
  const open = ([x, z]) => { let spare = -1; for (let r = 0; r < 14; r++) for (let a = 0; a < (r ? 16 : 1); a++) { const n = at(x + Math.sin(a * 0.3927) * r * G, z + Math.cos(a * 0.3927) * r * G); if (n < 0 || cost[n] === 255) continue; if (!cuts(x, z, point(n))) return n; if (spare < 0) spare = n; } return spare; };
  const straight = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(d / 0.07); for (let i = 0; i <= n; i++) { const c = at(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n); if (c < 0 || cost[c] > 1) return false; } return true; };
  const g = new Float32Array(nx * nz), came = new Int32Array(nx * nz);
  /** With "avoid", the way also goes around these people. The answer is null when they block every way. */
  route.settle = (spot) => { const m = open(spot); return m < 0 ? spot : point(m); };
  /** Furniture moved here: look at this part of the floor again. */
  route.again = (x1, x2, z1, z2) => measure(Math.max(0, Math.floor((x1 - X0) / G)), Math.min(nx, Math.ceil((x2 - X0) / G)), Math.max(0, Math.floor((z1 - Z0) / G)), Math.min(nz, Math.ceil((z2 - Z0) / G)));
  return route;
  function route(from, to, avoid) {
    if (!avoid?.length) return find(from, to);
    const was = [];
    for (const b of avoid) for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) { const x = b.x + dx * G, z = b.z + dz * G, n = at(x, z); if (n < 0 || cost[n] === 255) continue; const q = point(n); if ((q[0] - b.x) ** 2 + (q[1] - b.z) ** 2 < 0.27) { was.push([n, cost[n]]); cost[n] = 255; } }
    const way = find(from, to, true); for (const [n, c] of was.reverse()) cost[n] = c;
    return way;
  }
  function find(from, to, strict) {
    const s = open(from), e = open(to);
    if (s < 0 || e < 0) return strict ? null : [to];
    g.fill(Infinity); g[s] = 0; came[s] = -1;
    const ex = e % nx, ez = Math.floor(e / nx), far = (n) => { const dx = Math.abs((n % nx) - ex), dz = Math.abs(Math.floor(n / nx) - ez); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    const heap = [[far(s), s]];
    const push = (v) => { let i = heap.push(v) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= v[0]) break; heap[i] = heap[p]; i = p; } heap[i] = v; };
    const pop = () => { const first = heap[0], v = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= v[0]) break; heap[i] = heap[c]; i = c; } heap[i] = v; } return first; };
    while (heap.length) {
      const [f, n] = pop();
      if (n === e) break;
      if (f > g[n] + far(n) + 0.001) continue;
      const i = n % nx, k = Math.floor(n / nx);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if ((!dx && !dz) || i + dx < 0 || k + dz < 0 || i + dx >= nx || k + dz >= nz) continue;
        const m = n + dx + dz * nx;
        if (cost[m] === 255 || (dx && dz && (cost[n + dx] === 255 || cost[n + dz * nx] === 255))) continue;
        const d = g[n] + cost[m] * (dx && dz ? 1.414 : 1);
        if (d < g[m]) { g[m] = d; came[m] = n; push([d + far(m), m]); }
      }
    }
    if (g[e] === Infinity) return strict ? null : [to];
    const all = [to]; for (let n = e; n >= 0; n = came[n]) all.push(point(n)); all.push(from); all.reverse();
    // Pull the string tight, so people walk in straight lines instead of small steps.
    const out = []; let i = 0;
    while (i < all.length - 1) { let j = Math.min(all.length - 1, i + 90); while (j > i + 1 && !straight(all[i], all[j])) j--; out.push(all[j]); i = j; }
    return out;
  }
}

/** A point beside a chair: "side" to its left or right, "back" behind the seat. */
export const beside = (c, side, back) => [c.x + Math.cos(c.ry) * side - Math.sin(c.ry) * back, c.z - Math.sin(c.ry) * side - Math.cos(c.ry) * back];
// The chair is pulled far enough to stand in front of it, and it stays there ("keep") until someone sits or pushes it back.
const THIGH = 0.41, pulled = (c) => (c.kind === "tub" ? 0.62 : 0.74);
const spotAt = (c, side, back, more) => { const [x, z] = beside(c, side, back); return { x, z, keep: c.chair, ...more }; };
/** Bend the knees with both feet in one place: the hips go back and down together. Backwards for standing up. */
function lower(c, back, up, seconds) {
  return { act: "bend", keep: c.chair, seconds, ry: c.ry, each(k, body) {
    const e = k * k * (3 - 2 * k), bend = (up ? 1 - e : e) * 1.5, [x, z] = beside(c, 0, back - THIGH + (THIGH * Math.sin(bend)) / Math.sin(1.5));
    body.root.position.x = x; body.root.position.z = z; body.knees = bend; if (bend > 0.9) body.pose = "sit";
  } };
}
/** Hold the chair, pull it back, step in front of it, turn, sit down, and move closer to the table. */
export function sitDown(c, quick) {
  if (!c.chair) return c.front || c.side ? [c.side, [c.x, c.z, c.ry]] : [[c.x, c.z]];
  const s = c.hand ?? 1, back = pulled(c), front = back - THIGH;
  return [beside(c, 0.64 * s, 0.6), { act: "pull", chair: c.chair, to: back, seconds: quick ? 0.7 : 1.15, ry: c.ry - (s * Math.PI) / 2 }, spotAt(c, 0.64 * s, front, { speed: 1.2 }), spotAt(c, 0, front, { speed: 1.1 }),
    { act: "turn", keep: c.chair, seconds: quick ? 0.25 : 0.35, ry: c.ry }, lower(c, back, false, quick ? 0.55 : 0.8), { x: c.x, z: c.z, ry: c.ry, chair: c.chair, speed: quick ? 0.9 : 0.55 }];
}
/** The same in reverse: slide back, stand up, step out, and push the chair in. */
export function standUp(c, quick) {
  if (!c.chair) return c.side ? [[...c.side, c.ry]] : [];
  const s = c.hand ?? 1, back = pulled(c), front = back - THIGH, end = beside(c, 0, back);
  return [{ x: end[0], z: end[1], ry: c.ry, chair: c.chair, speed: 0.85 }, lower(c, back, true, quick ? 0.5 : 0.7), spotAt(c, 0.64 * s, front, { speed: 1.1 }), spotAt(c, 0.64 * s, 0.6, { speed: 1.2 }),
    { act: "pull", chair: c.chair, to: 0, seconds: quick ? 0.55 : 0.9, ry: c.ry - (s * Math.PI) / 2 }];
}
