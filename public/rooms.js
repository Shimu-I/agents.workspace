// Builds the office: entrance, corridor, desk office, meeting room and break room.
// Units are meters. Everything that never moves is merged by material, so the
// whole building is only a few dozen draw calls.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const H = 3.4; // ceiling height
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

export function canvasTexture(w, h, draw, repeat) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
const speckle = (base, colors, n, size) => (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) { g.fillStyle = colors[(rnd() * colors.length) | 0]; const [sw, sh] = size(); g.fillRect(rnd() * w, rnd() * h, sw, sh); }
};

const std = (color, roughness = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
export const mats = {
  wall: std("#eceae6", 0.95), blueWall: std("#8ba0ab", 0.95), ceiling: std("#f3f2ef", 1, { emissive: "#e9e6e0", emissiveIntensity: 0.42 }),
  floor: std("#ffffff", 0.38, { map: canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = "#a9a49d"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { const x = rnd() * w, y = rnd() * h, r = 20 + rnd() * 70, s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, rnd() > 0.5 ? "rgba(190,186,179,.22)" : "rgba(130,125,118,.16)"); s.addColorStop(1, "rgba(160,155,148,0)"); g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2); }
  }, [6, 6]) }),
  carpet: std("#ffffff", 1, { map: canvasTexture(512, 512, speckle("#969ba0", ["#828d98", "#a3a5a5", "#adaba6", "#76828f", "#969da3", "#b5b2ab"], 9000, () => [3 + rnd() * 20, 1 + rnd() * 2]), [2, 2]) }),
  wood: std("#ffffff", 0.6, { map: canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = "#d8c4a6"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 170; i++) { g.fillStyle = `rgba(${rnd() > 0.5 ? "178,152,118" : "236,220,194"},${0.06 + rnd() * 0.1})`; g.fillRect(rnd() * w, 0, 1 + rnd() * 3, h); }
  }) }),
  slat: std("#5b7a8f", 0.75), slatDark: std("#435f73", 0.9), black: std("#2b2f31", 0.5), white: std("#eff0ef", 0.45),
  fabric: std("#5e7a90", 0.95), fabricDark: std("#3f586c", 0.95), mesh: std("#5d7089", 0.9), screen: std("#101519", 0.35),
  pot: std("#e9e7e2", 0.8), soil: std("#4a3a2c", 1), stem: std("#58743a", 0.9),
  leaf: std("#3f8a36", 0.7, { side: THREE.DoubleSide }), leaf2: std("#5fa544", 0.7, { side: THREE.DoubleSide }),
  glass: new THREE.MeshStandardMaterial({ color: "#d5e6ea", transparent: true, opacity: 0.16, roughness: 0.08, depthWrite: false, side: THREE.DoubleSide }),
  light: new THREE.MeshBasicMaterial({ color: "#fffdf5" }), glow: new THREE.MeshBasicMaterial({ color: "#ffe2b0" }),
  water: std("#7db4e0", 0.2, { transparent: true, opacity: 0.75 }), red: std("#b63a34"), yellow: std("#d9a62c"), blue: std("#2f64a8"), book: std("#c9c6bd"), snack: std("#a86a30"),
  shade: new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, map: canvasTexture(64, 64, (g) => { const s = g.createRadialGradient(32, 32, 4, 32, 32, 32); s.addColorStop(0, "rgba(20,24,30,.5)"); s.addColorStop(1, "rgba(20,24,30,0)"); g.fillStyle = s; g.fillRect(0, 0, 64, 64); }) }),
  trees: new THREE.MeshBasicMaterial({ map: canvasTexture(512, 256, (g, w, h) => {
    const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, "#eef5f3"); s.addColorStop(1, "#bcd2a8"); g.fillStyle = s; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { g.fillStyle = ["rgba(120,160,88,.35)", "rgba(165,195,125,.35)", "rgba(230,240,222,.4)", "rgba(88,128,66,.3)"][(rnd() * 4) | 0]; g.beginPath(); g.arc(rnd() * w, rnd() * h, 1.5 + rnd() * 6, 0, 7); g.fill(); }
    g.filter = "blur(2px)"; g.drawImage(g.canvas, 0, 0); // one blur for the whole picture
  }) }),
};

/** Seats, screens, walking paths and walls that the rest of the app uses. */
export function buildOffice(scene) {
  const bins = new Map(), colliders = [], root = new THREE.Matrix4();
  const stack = [root];
  const top = () => stack[stack.length - 1];
  const put = (mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const name of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)).applyMatrix4(top());
    if (!bins.has(mat)) bins.set(mat, []);
    bins.get(mat).push(g);
  };
  const at = (x, y, z, ry, fn) => { stack.push(top().clone().multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z))); fn(); stack.pop(); };
  const box = (mat, w, h, d, x, y, z, ...r) => put(mat, new THREE.BoxGeometry(w, h, d), x, y, z, ...r);
  const soft = (mat, w, h, d, x, y, z, radius = 0.05, ...r) => put(mat, new RoundedBoxGeometry(w, h, d, 2, radius), x, y, z, ...r);
  const cyl = (mat, r1, r2, h, x, y, z, seg = 16, ...r) => put(mat, new THREE.CylinderGeometry(r1, r2, h, seg), x, y, z, ...r);
  const shade = (w, d, x, z) => put(mats.shade, new THREE.PlaneGeometry(w, d), x, 0.014, z, -Math.PI / 2);
  /** Stop people walking through a w by d area, in the current local space. */
  const block = (w, d, x = 0, z = 0, tall = false) => {
    const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => new THREE.Vector3(x + (a * w) / 2, 0, z + (b * d) / 2).applyMatrix4(top()));
    colliders.push({ x1: Math.min(...p.map((v) => v.x)), x2: Math.max(...p.map((v) => v.x)), z1: Math.min(...p.map((v) => v.z)), z2: Math.max(...p.map((v) => v.z)), tall });
  };
  const sign = (w, h, x, y, z, ry, draw, px = 256) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ transparent: true, map: canvasTexture(w * px, h * px, (g, cw, ch) => { g.scale(px, px); draw(g, cw / px, ch / px); }) }));
    m.position.set(x, y, z); m.rotation.y = ry; scene.add(m);
  };
  const words = (g, text, x, y, size, color, weight = 400, align = "left") => { g.font = `${weight} ${size}px "Noto Sans", sans-serif`; g.fillStyle = color; g.textAlign = align; g.fillText(text, x, y); };

  // ---- Plants ----
  const leafShape = (len, wide) => { const g = new THREE.PlaneGeometry(wide, len, 2, 4); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) / len + 0.5; p.setXYZ(i, p.getX(i) * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.06)), t * len, Math.abs(p.getX(i)) * 0.35 - t * t * len * 0.35); } g.computeVertexNormals(); return g; };
  const leaves = (n, len, wide, y, spread) => { for (let i = 0; i < n; i++) { const l = leafShape(len * (0.7 + rnd() * 0.5), wide), a = (i / n) * Math.PI * 2 + rnd() * 0.6; l.rotateX(-(0.15 + rnd() * spread)); l.rotateY(a); put(i % 3 ? mats.leaf : mats.leaf2, l, 0, y, 0); } };
  const bigPlant = (x, z, tall = 1) => at(x, 0, z, rnd() * 6, () => {
    shade(0.9, 0.9, 0, 0); cyl(mats.pot, 0.24, 0.19, 0.5, 0, 0.25, 0, 20); cyl(mats.soil, 0.21, 0.21, 0.02, 0, 0.495, 0); block(0.5, 0.5);
    for (let i = 0; i < 6; i++) { const a = i * 1.05; cyl(mats.stem, 0.012, 0.018, 0.9 * tall, Math.cos(a) * 0.09, 0.5 + 0.42 * tall, Math.sin(a) * 0.09, 5, Math.sin(a) * 0.16, 0, -Math.cos(a) * 0.16); }
    for (let k = 0; k < 4; k++) leaves(8, 0.62, 0.13, 0.62 + k * 0.22 * tall, 1.1 - k * 0.2);
  });
  const smallPlant = (x, y, z, s = 1) => at(x, y, z, rnd() * 6, () => { cyl(mats.pot, 0.085 * s, 0.065 * s, 0.15 * s, 0, 0.075 * s, 0, 14); leaves(13, 0.24 * s, 0.09 * s, 0.13 * s, 1.2); leaves(8, 0.2 * s, 0.08 * s, 0.16 * s, 0.6); });
  const hangingPlant = (x, y, z, drop = 1) => at(x, y, z, 0, () => {
    smallPlant(0, 0, 0, 1.3);
    for (let i = 0; i < 6; i++) for (let k = 0; k < 9 * drop; k++) { const l = leafShape(0.1, 0.075); l.rotateX(2.6); l.rotateY(rnd() * 6); put(k % 2 ? mats.leaf : mats.leaf2, l, (i - 2.5) * 0.055 + Math.sin(k + i) * 0.025, 0.16 - k * 0.075 * (0.6 + ((i * 7) % 5) / 8), 0.13 + rnd() * 0.03); }
  });

  // ---- Furniture. Seats face their local +z. ----
  const officeChair = (x, z, ry) => at(x, 0, z, ry, () => {
    shade(0.85, 0.85, 0, 0);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; box(mats.white, 0.045, 0.03, 0.3, Math.sin(a) * 0.15, 0.09, Math.cos(a) * 0.15, 0, a); put(mats.black, new THREE.SphereGeometry(0.032, 8, 6), Math.sin(a) * 0.3, 0.034, Math.cos(a) * 0.3); }
    cyl(mats.black, 0.028, 0.028, 0.32, 0, 0.25, 0, 10); soft(mats.fabricDark, 0.5, 0.09, 0.48, 0, 0.45, 0.02, 0.04);
    soft(mats.mesh, 0.45, 0.6, 0.03, 0, 0.86, -0.27, 0.014, -0.14);
    for (const s of [-1, 1]) { box(mats.white, 0.035, 0.66, 0.045, s * 0.235, 0.84, -0.27, -0.14); box(mats.white, 0.035, 0.03, 0.26, s * 0.27, 0.46, -0.16); box(mats.white, 0.03, 0.2, 0.03, s * 0.29, 0.56, -0.02); soft(mats.black, 0.06, 0.03, 0.26, s * 0.29, 0.665, 0.02, 0.012); }
    box(mats.white, 0.48, 0.05, 0.04, 0, 0.66, -0.25, -0.14);
  });
  const shellChair = (x, z, ry, high = 0) => at(x, 0, z, ry, () => {
    const y = 0.45 + high; shade(0.7, 0.7, 0, 0);
    soft(mats.fabric, 0.47, 0.07, 0.45, 0, y, 0.02, 0.034); soft(mats.fabric, 0.45, high ? 0.3 : 0.42, 0.06, 0, y + (high ? 0.17 : 0.22), -0.21, 0.03, -0.16);
    for (const a of [-1, 1]) for (const b of [-1, 1]) cyl(mats.wood, 0.018, 0.012, y, a * 0.2, y / 2, b * 0.19, 8, b * -0.09, 0, a * 0.09);
    if (high) for (const b of [-1, 1]) box(mats.wood, 0.42, 0.02, 0.02, 0, 0.28, b * 0.21);
    block(0.42, 0.42);
  });
  const roundTable = (x, z, r = 0.6) => { cyl(mats.wood, r, r, 0.035, x, 0.74, z, 36); cyl(mats.white, 0.05, 0.05, 0.72, x, 0.37, z); cyl(mats.white, 0.28, 0.3, 0.02, x, 0.012, z, 28); shade(r * 2.6, r * 2.6, x, z); smallPlant(x, 0.757, z, 1.1); at(x, 0, z, 0, () => block(r * 1.6, r * 1.6)); };
  const sofa = (x, z, ry, w) => at(x, 0, z, ry, () => {
    shade(w + 0.5, 1.3, 0, 0); soft(mats.fabric, w, 0.3, 0.85, 0, 0.27, 0, 0.05); soft(mats.fabric, w, 0.52, 0.2, 0, 0.6, -0.34, 0.06);
    for (const s of [-1, 1]) soft(mats.fabric, 0.17, 0.42, 0.85, s * (w / 2 - 0.085), 0.44, 0, 0.05);
    const n = w > 1.2 ? 2 : 1, cw = (w - 0.36) / n; for (let i = 0; i < n; i++) soft(mats.fabric, cw - 0.02, 0.12, 0.62, (i - (n - 1) / 2) * cw, 0.44, 0.09, 0.045);
    for (const a of [-1, 1]) for (const b of [-1, 1]) box(mats.white, 0.03, 0.13, 0.03, a * (w / 2 - 0.06), 0.065, b * 0.36);
    block(w, 0.85);
  });
  const slats = (w, h, x, y, z) => { box(mats.slatDark, w, h, 0.03, x, y, z); const n = Math.round(w / 0.085); for (let i = 0; i < n; i++) box(mats.slat, 0.052, h, 0.045, x - w / 2 + (i + 0.5) * (w / n), y, z + 0.03); };
  const books = (x, y, z, n) => { let bx = x; for (let i = 0; i < n; i++) { const w = 0.025 + rnd() * 0.025, h = 0.18 + rnd() * 0.08; box([mats.book, mats.white, mats.slat, mats.black][(rnd() * 4) | 0], w, h, 0.16, bx, y + h / 2, z); bx += w + 0.003; } };
  const lamp = (x, z, len, ry = 0) => at(x, 2.75, z, ry, () => { box(mats.black, len, 0.08, 0.09, 0, 0, 0); box(mats.light, len - 0.04, 0.012, 0.06, 0, -0.045, 0); for (const s of [-1, 1]) cyl(mats.black, 0.004, 0.004, 0.62, s * len * 0.4, 0.33, 0, 4); });
  const beam = (x1, z1, x2, z2) => box(mats.wall, Math.max(0.18, Math.abs(x2 - x1)), 0.18, Math.max(0.18, Math.abs(z2 - z1)), (x1 + x2) / 2, H - 0.09, (z1 + z2) / 2);
  const rug = (w, d, x, z) => box(mats.carpet, w, 0.012, d, x, 0.006, z);

  // ---- Walls. Local x runs along the wall, local +z looks into the room. ----
  const solid = (len, x, mat = mats.wall, h = H, y = 0) => { box(mat, len, h, 0.12, x, y + h / 2, 0); if (y < 1) { block(len, 0.12, x, 0, true); box(mats.black, len, 0.07, 0.135, x, 0.035, 0); } };
  const glassWall = (len, x) => {
    const n = Math.max(1, Math.round(len / 1.1)); put(mats.glass, new THREE.PlaneGeometry(len, 2.7), x, 1.35, 0);
    for (let i = 0; i <= n; i++) box(mats.black, 0.05, 2.7, 0.07, x - len / 2 + (i / n) * len, 1.35, 0);
    for (const y of [0.04, 2.7]) box(mats.black, len, 0.07, 0.07, x, y, 0); box(mats.wall, len, H - 2.72, 0.1, x, (H + 2.72) / 2, 0); block(len, 0.1, x, 0, true);
  };
  const windows = (len, x, low = 1.55, high = 3.0) => {
    solid(len, x, mats.wall, low); box(mats.wall, len, H - high, 0.12, x, (H + high) / 2, 0);
    const n = Math.max(1, Math.round(len / 1.7)), mid = low + (high - low) * 0.55;
    put(mats.trees, new THREE.PlaneGeometry(len + 0.4, high - low + 0.6), x, (low + high) / 2, -0.5);
    for (let i = 0; i <= n; i++) box(mats.black, 0.07, high - low, 0.09, x - len / 2 + (i / n) * len, (low + high) / 2, 0.02);
    for (const y of [low, mid, high]) box(mats.black, len, 0.06, 0.09, x, y, 0.02);
  };
  const doorway = (width, x) => { for (const s of [-1, 1]) box(mats.black, 0.07, 2.5, 0.14, x + (s * width) / 2, 1.25, 0); box(mats.black, width + 0.07, 0.07, 0.14, x, 2.5, 0); box(mats.wall, width, H - 2.52, 0.1, x, (H + 2.52) / 2, 0); };

  // ---- Floor and ceiling ----
  { const f = new THREE.PlaneGeometry(29, 30); put(mats.floor, f, 0, 0, 0.5, -Math.PI / 2); put(mats.ceiling, new THREE.PlaneGeometry(29, 30), 0, H, 0.5, Math.PI / 2); }

  // ---- Entrance (front wall at z = 8) ----
  at(0, 0, 8, 0, () => {
    solid(4.9, -4.85, mats.wall); slats(1.5, H, -8.05, H / 2, 0); block(1.5, 0.15, -8.05, 0, true); solid(2.2, -9.8);
    at(0, 0, 0.09, 0, () => slats(4.4, 0.95, -4.75, 0.55, 0)); box(mats.glow, 4.4, 0.02, 0.05, -4.75, 1.05, 0.12); box(mats.glow, 4.4, 0.02, 0.05, -4.75, 3.3, 0.09); box(mats.glow, 2.2, 0.02, 0.05, 3.6, 0.09, 0.09);
    solid(2.6, 3.6); slats(1.4, H, 5.6, H / 2, 0); block(1.4, 0.15, 5.6, 0, true); solid(7.8, 10.2);
    box(mats.black, 4.6, 0.12, 0.2, 0, 2.75, 0); box(mats.wall, 4.6, H - 2.8, 0.12, 0, (H + 2.8) / 2, 0);
    for (const s of [-1, 1]) {
      box(mats.black, 0.12, 2.75, 0.2, s * 2.3, 1.37, 0); glassPanel(s * 1.95, 0, 0.6, 0);
      at(s * 1.6, 0, 0, s * 1.15, () => { glassPanel(-s * 0.55, 0, 1.1, 0); box(mats.black, 0.03, 0.9, 0.05, -s * 0.95, 1.2, 0.05); });
      block(0.75, 0.2, s * 1.95);
    }
    box(mats.black, 0.12, 0.22, 0.04, 3.1, 1.25, 0.08);
  });
  function glassPanel(x, z, w) { put(mats.glass, new THREE.PlaneGeometry(w, 2.6), x, 1.35, z); for (const s of [-1, 1]) box(mats.black, 0.05, 2.65, 0.05, x + (s * w) / 2, 1.33, z); for (const y of [0.04, 2.63]) box(mats.black, w, 0.06, 0.05, x, y, z); }
  sign(3.6, 1.9, -4.75, 2.1, 8.08, 0, (g, w) => { g.lineWidth = 0.07; g.strokeStyle = "#333a3d"; g.beginPath(); g.moveTo(1.5, 0.12); g.lineTo(1.25, 0.32); g.lineTo(1.5, 0.52); g.moveTo(2.1, 0.12); g.lineTo(2.35, 0.32); g.lineTo(2.1, 0.52); g.moveTo(1.9, 0.05); g.lineTo(1.7, 0.6); g.stroke(); words(g, "agents.workspace", w / 2, 1.05, 0.36, "#333a3d", 700, "center"); g.fillStyle = "#333a3d"; g.fillRect(0.6, 1.24, w - 1.2, 0.015); words(g, "Read · Review · Plan", w / 2, 1.55, 0.21, "#3a4043", 400, "center"); });
  sign(1.6, 1.2, 3.75, 1.95, 8.08, 0, (g) => { words(g, "Welcome", 0.05, 0.3, 0.25, "#333a3d", 600); g.fillStyle = "#555"; g.fillRect(0.05, 0.45, 1.3, 0.012); words(g, "Your team", 0.05, 0.75, 0.19, "#3a4043"); words(g, "is ready", 0.05, 0.99, 0.19, "#3a4043"); });
  bigPlant(-7.6, 8.8, 1.25); bigPlant(5.6, 8.8, 1.25);
  at(0, 0, 15, Math.PI, () => solid(22, 0)); at(-10.9, 0, 11.5, Math.PI / 2, () => solid(7, 0)); at(10.9, 0, 11.5, -Math.PI / 2, () => solid(7, 0));
  lamp(0, 11, 3.4);

  // ---- Corridor (x from -2.2 to 2.2) ----
  at(-2.2, 0, 2.5, Math.PI / 2, () => solid(11, 0)); // left wall with pictures
  for (const z of [1, 2.2]) { box(mats.black, 0.03, 1, 0.75, -2.12, 1.7, z); box(mats.fabric, 0.034, 0.86, 0.6, -2.118, 1.7, z); box(mats.white, 0.038, 0.4, 0.3, -2.116, 1.6, z + 0.08, 0.5); }
  at(-2.2, 0, 0, Math.PI / 2, () => { glassWall(8.8, 9.4); doorway(1.2, 4.4); solid(0.8, 3.4); }); // office side, z = -x here
  at(2.2, 0, 0, -Math.PI / 2, () => { glassWall(4.6, 5.7); doorway(1.4, 2.7); solid(6, -1); doorway(1.4, -5.7); glassWall(1, -4.5); glassWall(7.6, -10.2); });
  // Room names: a sign above each door, and one that sticks out so you can read it from far down the hall.
  for (const [name, side, z] of [["Office", -1, -4.4], ["Meeting room", 1, -5.7], ["Break room", 1, 2.7]]) {
    const plate = (g, w, h) => { g.fillStyle = "#1c3f57"; g.fillRect(0, 0, w, h); g.fillStyle = "#7cc3de"; g.fillRect(0, h - 0.035, w, 0.035); words(g, name, w / 2, h * 0.66, h * 0.5, "#ffffff", 600, "center"); };
    sign(1.7, 0.42, side * 2.125, 2.85, z, -side * Math.PI / 2, plate);
    const x = side * 1.42, at2 = z + 0.95; box(mats.black, 1.44, 0.4, 0.05, x, 2.42, at2); box(mats.black, 0.03, H - 2.6, 0.03, x, (H + 2.6) / 2, at2);
    sign(1.4, 0.36, x, 2.42, at2 + 0.028, 0, plate); sign(1.4, 0.36, x, 2.42, at2 - 0.028, Math.PI, plate);
  }
  at(0, 0, -14, 0, () => windows(4.4, 0, 0.9, 2.9));
  roundTable(0, -12.3); shellChair(-0.95, -12.3, Math.PI / 2); shellChair(0.95, -12.3, -Math.PI / 2); bigPlant(-1.75, -11.2); bigPlant(1.75, -11.2); bigPlant(-1.8, 6.6);
  for (let z = 5.5; z > -13; z -= 3) lamp(0, z, 2.4);
  for (let z = 7; z > -14; z -= 3) beam(-2.2, z, 2.2, z);

  // ---- Desk office (x -14 to -2.2, z -14 to -3) ----
  at(-8.1, 0, -14, 0, () => windows(11.8, 0)); at(-8.1, 0, -3, Math.PI, () => solid(11.8, 0));
  at(-14, 0, -8.5, Math.PI / 2, () => {
    solid(11, 0, mats.blueWall);
    for (let i = 0; i < 9; i++) box(mats.wood, 1.17, 1.05, 0.42, (i - 4) * 1.18, 0.55, 0.3);
    block(10.7, 0.5, 0, 0.3, true); box(mats.wood, 10.7, 0.035, 0.44, 0, 1.1, 0.3);
    for (let i = 0; i < 9; i++) { const x = (i - 4) * 1.18; if (i % 3 === 1) { slats(1.16, 1.25, x, 1.74, 0.42); continue; } box(mats.blueWall, 1.16, 1.25, 0.02, x, 1.74, 0.08); for (const s of [-1, 1]) box(mats.wood, 0.03, 1.25, 0.34, x + s * 0.575, 1.74, 0.25); box(mats.wood, 1.16, 0.03, 0.34, x, 1.7, 0.25); if (i % 2) books(x - 0.35, 1.72, 0.27, 9); else books(x - 0.1, 1.12, 0.27, 11); }
    box(mats.wood, 10.7, 0.035, 0.36, 0, 2.38, 0.25);
    hangingPlant(-4.6, 1.72, 0.27, 1.2); hangingPlant(0.95, 2.4, 0.27, 1.3); smallPlant(2.5, 1.72, 0.27, 1.5); hangingPlant(4.4, 2.4, 0.27, 1.2); box(mats.slatDark, 0.4, 0.26, 0.28, -2.2, 1.85, 0.27); box(mats.white, 0.34, 0.24, 0.26, 2.2, 1.24, 0.27);
  });
  rug(6.2, 7, -8.5, -8.6);
  const desks = [], columns = [-10.3, -8.6, -6.9];
  shade(3, 6.4, -8.5, -8.6);
  for (const cz of columns) for (const side of [1, -1]) at(-8.5, 0, cz, side > 0 ? Math.PI / 2 : -Math.PI / 2, () => {
    // Local: the person sits at +z looking toward -z.
    box(mats.wood, 1.7, 0.035, 0.8, 0, 0.74, 0.42); for (const s of [-1, 1]) { box(mats.white, 0.05, 0.72, 0.05, s * 0.82, 0.36, 0.78); box(mats.white, 0.05, 0.05, 0.76, s * 0.82, 0.03, 0.42); }
    for (let k = 0; k < 3; k++) box(mats.wood, 0.4, 0.17, 0.5, 0.56, 0.16 + k * 0.185, 0.45);
    if (side > 0) soft(mats.fabric, 1.66, 0.42, 0.035, 0, 0.97, 0, 0.015);
    soft(mats.black, 0.72, 0.43, 0.03, 0, 1.12, 0.2, 0.012); box(mats.black, 0.05, 0.2, 0.04, 0, 0.86, 0.18); box(mats.black, 0.24, 0.012, 0.16, 0, 0.765, 0.2);
    box(mats.black, 0.42, 0.015, 0.13, 0, 0.768, 0.52); soft(mats.black, 0.06, 0.025, 0.1, 0.3, 0.77, 0.52, 0.01);
    smallPlant(-0.62, 0.757, 0.24, 0.75);
  });
  at(-8.5, 0, -8.6, 0, () => block(1.7, 5.2)); hangingPlant(-8.5, 1.0, -9.45, 0.9); hangingPlant(-8.5, 1.0, -7.75, 0.9);
  for (const side of [1, -1]) for (const cz of columns) {
    const x = -8.5 + side * 1.2, ry = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    officeChair(x, cz, ry);
    const canvas = document.createElement("canvas"); canvas.width = 512; canvas.height = 300;
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.39), new THREE.MeshBasicMaterial({ map: texture }));
    screen.position.set(-8.5 + side * 0.217, 1.12, cz); screen.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2; scene.add(screen);
    desks.push({ x, z: cz, ry, canvas, texture, screen, aisle: side > 0 ? -6.2 : -10.9 });
  }
  roundTable(-4.1, -11.9); shellChair(-4.1, -10.95, Math.PI); shellChair(-4.1, -12.85, 0); shellChair(-5.05, -11.9, Math.PI / 2); bigPlant(-6.3, -13.3, 1.3); bigPlant(-12.9, -13.3, 1.1); bigPlant(-3, -3.7);
  for (const x of [-10.5, -8.5, -6.5]) lamp(x, -8.6, 5, Math.PI / 2);
  cyl(mats.white, 0.2, 0.2, 10.5, -12.6, 3.1, -8.5, 16, Math.PI / 2);
  for (const z of [-5, -8, -11]) beam(-14, z, -2.2, z);

  // ---- Meeting room (x 2.2 to 11, z -14 to -4) ----
  at(6.6, 0, -14, 0, () => {
    solid(8.8, 0); box(mats.wood, 4.2, 2.7, 0.1, 0.2, 1.35, 0.1); for (const x of [-2.4, 2.8]) slats(0.95, 2.7, x, 1.35, 0.1);
    for (const x of [-3.5, 3.75]) { const w = x < 0 ? 1.2 : 0.9; box(mats.wood, w, 0.5, 0.36, x, 0.25, 0.22); for (const s of [-1, 1]) box(mats.wood, 0.04, 2.7, 0.36, x + (s * w) / 2, 1.35, 0.22); for (const y of [0.5, 1.02, 1.54, 2.06, 2.68]) { box(mats.wood, w, 0.035, 0.36, x, y, 0.22); if (y > 0.6) box(mats.glow, w - 0.1, 0.012, 0.03, x, y - 0.025, 0.08); } books(x - 0.25, 0.52, 0.22, 8); books(x - 0.1, 1.04, 0.22, 7); hangingPlant(x, 2.08, 0.24, 0.7); }
    block(8.6, 0.45, 0, 0.2, true); box(mats.black, 3.05, 1.72, 0.05, 0.2, 1.62, 0.18);
  });
const tv = document.createElement("canvas"); tv.width = 1475; tv.height = 810;
  const tvMap = new THREE.CanvasTexture(tv); tvMap.colorSpace = THREE.SRGBColorSpace; tvMap.anisotropy = 4;
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.95, 1.62), new THREE.MeshBasicMaterial({ map: tvMap })); m.position.set(6.8, 1.62, -13.785); scene.add(m); }
  /** The meeting room screen: your slide, or the office title when nobody is presenting. */
  const showSlide = (slide) => {
    const g = tv.getContext("2d"), w = tv.width, h = tv.height, font = (px, weight = 400) => { g.font = `${weight} ${px}px "Noto Sans", sans-serif`; };
    const back = g.createLinearGradient(0, 0, w, h); back.addColorStop(0, "#111a27"); back.addColorStop(1, "#1c3853"); g.fillStyle = back; g.fillRect(0, 0, w, h);
    g.fillStyle = "#28567f"; g.globalAlpha = slide?.lines.length ? 0.35 : 1; g.beginPath(); g.moveTo(500, h); g.quadraticCurveTo(1100, h * 0.9, w, h * 0.45); g.lineTo(w, h); g.fill(); g.globalAlpha = 1;
    const wrap = (text, width) => { const out = []; let line = ""; for (const word of text.split(" ")) { if (line && g.measureText(`${line} ${word}`).width > width) { out.push(line); line = word; } else line = line ? `${line} ${word}` : word; } return [...out, line]; };
    g.fillStyle = "#fff";
    if (!slide || !slide.lines.length) {
      font(100, 600); const lines = wrap(slide?.title ?? "Team meeting", w - 260).slice(0, 4); lines.forEach((l, i) => g.fillText(l, 120, 330 + i * 120 - (lines.length - 1) * 50));
      font(46); g.fillStyle = "#d6e0ea"; g.fillText(slide ? "agents.workspace" : "agents.workspace  ·  discuss, decide, do", 120, 460 + (lines.length - 1) * 70);
    } else {
      g.fillStyle = "#7cc3de"; g.fillRect(80, 76, 12, 78); g.fillStyle = "#fff"; font(62, 600); g.fillText(slide.title, 116, 138, w - 200);
      font(46); let y = 236;
      for (const text of slide.lines) { g.fillStyle = "#7cc3de"; g.beginPath(); g.arc(100, y - 15, 9, 0, 7); g.fill(); g.fillStyle = "#eef4f8"; for (const l of wrap(text, w - 240)) { g.fillText(l, 136, y); y += 58; } y += 16; }
    }
    if (slide) { font(32); g.fillStyle = "#d6e0ea"; g.textAlign = "right"; g.fillText(slide.count, w - 60, h - 44); g.textAlign = "left"; }
    tvMap.needsUpdate = true;
  };
  showSlide(null);
  at(11, 0, -9, -Math.PI / 2, () => windows(10, 0, 1.0, 2.9)); at(8.1, 0, -4, Math.PI, () => solid(11.8, 0));
  box(mats.white, 3.7, 1.65, 0.04, 7, 1.65, -4.09); const board = document.createElement("canvas"); board.width = 1050; board.height = 450;
  const boardMap = new THREE.CanvasTexture(board); boardMap.colorSpace = THREE.SRGBColorSpace;
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 1.5), new THREE.MeshBasicMaterial({ transparent: true, map: boardMap })); m.position.set(7, 1.65, -4.12); m.rotation.y = Math.PI; scene.add(m); }
  /** The whiteboard always shows the team's real work. */
  const writeBoard = (lines) => { const g = board.getContext("2d"), hand = "'Comic Neue', 'Segoe Print', 'Noto Sans', sans-serif"; g.clearRect(0, 0, 1050, 450); g.fillStyle = "#30363a"; g.font = `64px ${hand}`; g.fillText("Our work", 70, 90); g.fillRect(70, 108, 270, 4); g.font = `40px ${hand}`; lines.forEach((t, i) => g.fillText(`•  ${t}`, 80, 178 + i * 62, 900)); boardMap.needsUpdate = true; };
  rug(5.4, 6.4, 6.8, -9.3); shade(2.6, 5.2, 6.8, -9.4);
  box(mats.wood, 1.5, 0.045, 4.2, 6.8, 0.74, -9.4); box(mats.white, 0.5, 0.66, 2.6, 6.8, 0.36, -9.4); at(6.8, 0, -9.4, 0, () => block(1.5, 4.2));
  for (const s of [-1, 1]) { for (const e of [-1, 1]) box(mats.white, 0.07, 0.72, 0.07, 6.8 + e * 0.68, 0.36, -9.4 + s * 1.95); box(mats.white, 1.4, 0.06, 0.07, 6.8, 0.04, -9.4 + s * 1.95); }
  smallPlant(6.8, 0.765, -9.9, 1.5); box(mats.black, 0.1, 0.12, 0.1, 6.85, 0.82, -9.3); box(mats.black, 0.2, 0.006, 0.3, 6.8, 0.766, -8.7);
  const meeting = [];
  for (const z of [-10.7, -9.4, -8.1]) for (const s of [-1, 1]) { const x = 6.8 + s * 1.2; officeChair(x, z, s < 0 ? Math.PI / 2 : -Math.PI / 2); meeting.push({ x, z, ry: s < 0 ? Math.PI / 2 : -Math.PI / 2, aisle: s < 0 ? 4.4 : 9.3 }); }
  bigPlant(2.95, -12.9, 1.1); lamp(6.8, -10.4, 3.4); lamp(6.8, -8.2, 3.4); for (const z of [-6, -12]) beam(2.2, z, 11, z);

  // ---- Break room (x 2.2 to 14, z -4 to 8) ----
  at(8.1, 0, -4, 0, () => {
    slats(1.4, H, -5.1, H / 2, 0.1); slats(1.6, 1, 3.3, 2.9, 0.1);
    for (let i = 0; i < 7; i++) box(mats.wood, 0.83, 0.88, 0.6, -3.85 + i * 0.85, 0.46, 0.36); box(mats.wood, 6, 0.04, 0.64, -1.3, 0.92, 0.37); box(mats.wood, 6, 1.5, 0.03, -1.3, 1.7, 0.08); block(6, 0.7, -1.3, 0.35, true);
    for (const y of [1.55, 2.0]) { box(mats.wood, 6, 0.04, 0.26, -1.3, y, 0.2); box(mats.glow, 5.8, 0.012, 0.03, -1.3, y - 0.03, 0.12); }
    hangingPlant(-3.8, 2.03, 0.22, 1.4); books(-1.6, 1.57, 0.2, 5); box(mats.black, 0.42, 0.36, 0.03, -0.1, 2.2, 0.18, -0.12); smallPlant(0.6, 2.02, 0.2, 0.9);
    soft(mats.black, 0.42, 0.55, 0.42, -1.7, 1.22, 0.35, 0.03); box(mats.white, 0.16, 0.14, 0.1, -1.7, 1.12, 0.56); box(mats.water, 0.12, 0.07, 0.01, -1.7, 1.38, 0.565);
    for (const x of [-2.6, -2.4]) cyl(mats.white, 0.045, 0.035, 0.38, x, 1.13, 0.35, 12);
    for (let i = 0; i < 4; i++) { cyl(mats.snack, 0.07, 0.07, 0.16, -1.1 + i * 0.24, 1.03, 0.35, 14); cyl(mats.glass, 0.08, 0.08, 0.22, -1.1 + i * 0.24, 1.05, 0.35, 14); cyl(mats.black, 0.08, 0.08, 0.02, -1.1 + i * 0.24, 1.17, 0.35, 14); }
    soft(mats.white, 0.34, 0.42, 0.34, 0.5, 1.15, 0.35, 0.03); box(mats.black, 0.2, 0.2, 0.02, 0.5, 1.2, 0.525); cyl(mats.water, 0.14, 0.14, 0.32, 0.5, 1.53, 0.35, 18);
    // Drinks fridge
    box(mats.black, 0.95, 2.05, 0.06, 2.3, 1.04, 0.1); for (const s of [-1, 1]) box(mats.black, 0.06, 2.05, 0.66, 2.3 + s * 0.46, 1.04, 0.4); for (const y of [0.1, 2.05]) box(mats.black, 0.95, 0.12, 0.66, 2.3, y, 0.4);
    for (let r = 0; r < 4; r++) { box(mats.white, 0.86, 0.015, 0.5, 2.3, 0.3 + r * 0.42, 0.38); for (let i = 0; i < 9; i++) cyl([mats.blue, mats.blue, mats.red, mats.yellow][r], 0.035, 0.035, 0.17, 1.94 + i * 0.09, 0.4 + r * 0.42, 0.5, 10); }
    box(mats.light, 0.8, 0.02, 0.05, 2.3, 1.97, 0.6); put(mats.glass, new THREE.PlaneGeometry(0.9, 1.9), 2.3, 1.05, 0.73); block(1, 0.75, 2.3, 0.4, true);
    // Snack shelf
    for (const s of [-1, 1]) box(mats.wood, 0.04, 2.35, 0.45, 3.4 + s * 0.5, 1.18, 0.3); for (const y of [0.05, 0.7, 1.1, 1.5, 1.9, 2.35]) { box(mats.wood, 1, 0.035, 0.45, 3.4, y, 0.3); if (y > 0.8) box(mats.glow, 0.9, 0.012, 0.03, 3.4, y - 0.025, 0.12); }
    [0.7, 1.1, 1.5].forEach((y, r) => { for (let i = 0; i < 3; i++) soft([mats.yellow, mats.yellow, mats.red][r], 0.2, 0.25, 0.09, 3.12 + i * 0.28, y + 0.15, 0.38, 0.04, -0.15); }); smallPlant(3.4, 1.92, 0.3, 1.1); hangingPlant(2.4, 2.12, 0.3, 0.8); block(1.05, 0.5, 3.4, 0.3, true);
  });
  sign(2, 0.8, 5.9, 2.72, -3.93, 0, (g) => { words(g, "Well done today", 0.05, 0.28, 0.24, "#3a4043"); words(g, "Rest a little", 0.05, 0.56, 0.24, "#3a4043"); g.fillStyle = "#3a4043"; g.fillRect(0.05, 0.7, 0.35, 0.012); });
  at(14, 0, 2, -Math.PI / 2, () => { windows(12, 0, 1.45, 2.95); box(mats.wood, 5.4, 0.05, 0.5, -2.2, 1.02, 0.32); box(mats.wood, 5.4, 0.98, 0.04, -2.2, 0.5, 0.1); box(mats.glow, 5.3, 0.015, 0.03, -2.2, 1.2, 0.09); block(5.4, 0.5, -2.2, 0.3); smallPlant(-4.5, 1.045, 0.3, 1.2); smallPlant(0.1, 1.045, 0.3, 1.2); });
  for (const z of [-2.2, -1, 0.2, 1.4]) shellChair(12.95, z, Math.PI / 2, 0.27);
  box(mats.wall, 0.5, H, 0.9, 13.8, H / 2, 3.6); at(13.8, 0, 3.6, 0, () => block(0.5, 0.9, 0, 0, true)); sign(0.8, 1.5, 13.54, 1.9, 3.6, -Math.PI / 2, (g) => { ["Work", "hard,", "stay", "kind"].forEach((t, i) => words(g, t, 0.05, 0.3 + i * 0.3, 0.25, "#3a4043")); g.fillStyle = "#3a4043"; g.fillRect(0.05, 1.35, 0.5, 0.012); });
  rug(5.2, 4.6, 7.2, 1.4);
  cyl(mats.wood, 0.6, 0.6, 0.035, 7.2, 0.42, 1.5, 36); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.78; box(mats.white, 0.035, 0.4, 0.035, 7.2 + Math.cos(a) * 0.45, 0.2, 1.5 + Math.sin(a) * 0.45); } shade(1.6, 1.6, 7.2, 1.5); smallPlant(7.1, 0.437, 1.45, 1.6); for (let i = 0; i < 3; i++) box([mats.book, mats.slat, mats.white][i], 0.26 - i * 0.02, 0.035, 0.18, 7.5, 0.46 + i * 0.036, 1.6, 0, 0.2 * i); at(7.2, 0, 1.5, 0, () => block(0.95, 0.95));
  sofa(5.15, 1.5, Math.PI / 2, 1.9); sofa(7.2, -0.5, 0, 1.9); sofa(9.25, 2.1, -Math.PI / 2, 1.05);
  const rest = [
    { x: 5.3, z: 1.95, ry: Math.PI / 2, via: [[3.9, 3.9], [6.2, 3.6], [6.2, 1.95]] }, { x: 7.6, z: -0.35, ry: 0, via: [[3.9, 3.9], [8.3, 3.6], [8.3, 0.55], [7.6, 0.5]] },
    { x: 9.1, z: 2.1, ry: -Math.PI / 2, via: [[3.9, 3.9], [8.2, 3.6], [8.2, 2.1]] }, { x: 5.3, z: 1.05, ry: Math.PI / 2, via: [[3.9, 3.9], [6.2, 3.6], [6.2, 1.05]] }, { x: 6.8, z: -0.35, ry: 0, via: [[3.9, 3.9], [6.2, 3.6], [6.2, 0.55], [6.8, 0.5]] },
  ];
  for (const x of [6.9, 8.4]) at(x, 0, 6.9, Math.PI, () => { shade(1.5, 1.5, 0, 0); put(mats.fabric, new THREE.SphereGeometry(0.55, 24, 16).scale(1, 0.55, 1), 0, 0.28, 0); put(mats.fabric, new THREE.SphereGeometry(0.42, 24, 16).scale(1, 1.05, 0.62), 0, 0.55, -0.26, -0.35); block(0.95, 0.95); }); // beanbags
  roundTable(11, 5.6); shellChair(10.05, 5.6, Math.PI / 2); shellChair(11.95, 5.6, -Math.PI / 2); shellChair(11, 6.55, Math.PI); bigPlant(13.4, 5, 1.2); bigPlant(3.2, -2.9, 1.3); bigPlant(3, 7.2, 1.1);
  { const w = 4.4, d = 1.5; for (const s of [-1, 1]) { box(mats.black, w, 0.1, 0.1, 7.2, 2.75, 1.4 + (s * d) / 2); box(mats.light, w - 0.06, 0.012, 0.06, 7.2, 2.695, 1.4 + (s * d) / 2); box(mats.black, 0.1, 0.1, d, 7.2 + (s * w) / 2, 2.75, 1.4); box(mats.light, 0.06, 0.012, d, 7.2 + (s * w) / 2, 2.695, 1.4); } }
  for (const z of [-1, 2, 5]) beam(2.2, z, 14, z);

  // Merge everything
  for (const [mat, list] of bins) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.matrixAutoUpdate = false; if (mat === mats.shade) m.renderOrder = 1; if (mat === mats.glass) m.renderOrder = 2; scene.add(m); }

  // Walking routes. "out" goes from the seat to the corridor point "hall".
  const officeRoute = (d) => ({ ...d, hall: [0, -4.4], out: [[d.aisle, d.z], [d.aisle, -4.4]] });
  return {
    colliders, desks, writeBoard, showSlide,
    /** Where you stand to present, and the camera that shows you and your slides. */
    stage: { x: 8.75, z: -12.75, ry: -0.3, camera: [7.15, 1.85, -8.9], look: [7.2, 1.5, -13.7] },
    /** More places where only you sit: beanbags and the coffee table. */
    extraSeats: [{ x: 6.9, z: 6.85, ry: Math.PI }, { x: 8.4, z: 6.85, ry: Math.PI }, { x: 10.05, z: 5.6, ry: Math.PI / 2 }, { x: 11.95, z: 5.6, ry: -Math.PI / 2 }, { x: 11, z: 6.55, ry: Math.PI }],
    seats: {
      desk: desks.map(officeRoute),
      meeting: meeting.map((m) => ({ ...m, hall: [0, -5.7], out: [[m.aisle, m.z], [m.aisle, -5.7]] })),
      rest: rest.map((r) => ({ ...r, hall: [0, 2.7], out: [...r.via].reverse().concat([[3.2, 2.7]]) })),
    },
    /** Where you stand and look when you use a room button. */
    spots: { entrance: [0, 12.6, 0], office: [-3.6, -4.3, 0.95], meeting: [6.8, -6.1, 0], rest: [4.6, 6.6, -0.5] },
  };
}
