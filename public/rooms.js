// Builds the office: entrance, a long hallway, your office, the team office, the meeting
// room, the cafe, the library and three department rooms.
// Units are meters. Everything that never moves is merged by material, so the
// whole building is only a few dozen draw calls.
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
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
  doorGlass: new THREE.MeshStandardMaterial({ color: "#1f9aa8", transparent: true, opacity: 0.5, roughness: 0.15, depthWrite: false, side: THREE.DoubleSide }), door: std("#13707c", 0.45),
  light: new THREE.MeshBasicMaterial({ color: "#fffdf5" }), glow: new THREE.MeshBasicMaterial({ color: "#ffe2b0" }),
  navy: std("#1f3346", 0.9), oak: std("#c79a63", 0.6), tub: std("#3f6f9c", 0.9), leather: std("#23262b", 0.55), bread: std("#c98a45", 0.8), green: std("#4d7a58", 0.9), wine: std("#7a3b3a", 0.9), sand: std("#c4ad84", 0.9),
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
  let bins = new Map(); const parts = [bins], colliders = [], root = new THREE.Matrix4();
  const stack = [root];
  const top = () => stack[stack.length - 1];
  const put = (mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    for (const name of Object.keys(geo.attributes)) if (!["position", "normal", "uv"].includes(name)) geo.deleteAttribute(name);
    const g = geo.index ? geo.clone() : mergeVertices(geo); // corners are shared, so the graphics chip has less to do
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)).applyMatrix4(top());
    if (!bins.has(mat)) bins.set(mat, []);
    bins.get(mat).push(g);
  };
  const at = (x, y, z, ry, fn) => { stack.push(top().clone().multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z))); fn(); stack.pop(); };
  /** A local place and direction, in room coordinates. */
  const world = (x, z, ry = 0) => { const v = new THREE.Vector3(x, 0, z).applyMatrix4(top()), e = top().elements; return { x: v.x, z: v.z, ry: ry + Math.atan2(e[8], e[10]) }; };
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
    const p = world(x, z, ry); m.position.set(p.x, y, p.z); m.rotation.y = p.ry; scene.add(m); return m;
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
  // Chairs at a table can move. Each kind is drawn once and repeated, so moving them costs almost nothing.
  // x, z is where the chair stands when you sit at the table. "o" is how far it is pulled back right now.
  const kinds = {
    mesh() {
      shade(0.85, 0.85, 0, 0);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; box(mats.white, 0.045, 0.03, 0.3, Math.sin(a) * 0.15, 0.09, Math.cos(a) * 0.15, 0, a); put(mats.black, new THREE.SphereGeometry(0.032, 8, 6), Math.sin(a) * 0.3, 0.034, Math.cos(a) * 0.3); }
      cyl(mats.black, 0.028, 0.028, 0.32, 0, 0.25, 0, 10); soft(mats.fabricDark, 0.5, 0.09, 0.48, 0, 0.45, 0.02, 0.04);
      soft(mats.mesh, 0.45, 0.6, 0.03, 0, 0.86, -0.27, 0.014, -0.14);
      for (const s of [-1, 1]) { box(mats.white, 0.035, 0.66, 0.045, s * 0.235, 0.84, -0.27, -0.14); box(mats.white, 0.035, 0.03, 0.26, s * 0.27, 0.46, -0.16); box(mats.white, 0.03, 0.2, 0.03, s * 0.29, 0.56, -0.02); soft(mats.black, 0.06, 0.03, 0.26, s * 0.29, 0.665, 0.02, 0.012); }
      box(mats.white, 0.48, 0.05, 0.04, 0, 0.66, -0.25, -0.14);
    },
    /** Your own chair: tall and padded. */
    boss() {
      shade(0.95, 0.95, 0, 0);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; box(mats.white, 0.05, 0.035, 0.32, Math.sin(a) * 0.16, 0.09, Math.cos(a) * 0.16, 0, a); put(mats.black, new THREE.SphereGeometry(0.034, 8, 6), Math.sin(a) * 0.32, 0.036, Math.cos(a) * 0.32); }
      cyl(mats.black, 0.03, 0.03, 0.32, 0, 0.25, 0, 10); soft(mats.leather, 0.54, 0.12, 0.5, 0, 0.44, 0.02, 0.05);
      for (let i = 0; i < 5; i++) soft(mats.leather, 0.5 - (i === 4 ? 0.06 : 0), 0.17, 0.09, 0, 0.6 + i * 0.165, -0.26 - i * 0.022, 0.04, -0.13);
      for (const s of [-1, 1]) { box(mats.white, 0.035, 0.22, 0.04, s * 0.3, 0.55, -0.05); soft(mats.leather, 0.07, 0.04, 0.28, s * 0.3, 0.67, 0, 0.018); }
    },
    /** The round cafe chair. */
    tub() {
      shade(0.75, 0.75, 0, 0); cyl(mats.tub, 0.25, 0.23, 0.1, 0, 0.42, 0.02, 24);
      put(mats.tub, new THREE.CylinderGeometry(0.29, 0.26, 0.3, 24, 1, true, Math.PI * 0.62, Math.PI * 0.76), 0, 0.57, 0); put(mats.tub, new THREE.CylinderGeometry(0.255, 0.235, 0.3, 24, 1, true, Math.PI * 0.62, Math.PI * 0.76).scale(-1, 1, 1), 0, 0.57, 0);
      put(mats.tub, new THREE.TorusGeometry(0.272, 0.022, 8, 24, Math.PI * 0.76).rotateX(Math.PI / 2).rotateY(Math.PI * 1.12 + Math.PI * 0.76), 0, 0.72, 0);
      for (const a of [-1, 1]) for (const b of [-1, 1]) cyl(mats.oak, 0.017, 0.011, 0.4, a * 0.17, 0.2, b * 0.16, 8, b * -0.12, 0, a * 0.12);
    },
  };
  mats.tub.side = THREE.DoubleSide;
  const moving = [];
  /** Returns a seat at a table: the chair, and the height of the table top for the hands. */
  const chairAt = (x, z, ry, top = 0.762, kind = "mesh") => { const p = world(x, z, ry), chair = { ...p, kind, o: 0, held: 0 }; moving.push(chair); return { ...p, chair, top }; };
  const shellChair = (x, z, ry, high = 0) => at(x, 0, z, ry, () => {
    const y = 0.45 + high; shade(0.7, 0.7, 0, 0);
    soft(mats.fabric, 0.47, 0.07, 0.45, 0, y, 0.02, 0.034); soft(mats.fabric, 0.45, high ? 0.3 : 0.42, 0.06, 0, y + (high ? 0.17 : 0.22), -0.21, 0.03, -0.16);
    for (const a of [-1, 1]) for (const b of [-1, 1]) cyl(mats.wood, 0.018, 0.012, y, a * 0.2, y / 2, b * 0.19, 8, b * -0.09, 0, a * 0.09);
    if (high) for (const b of [-1, 1]) box(mats.wood, 0.42, 0.02, 0.02, 0, 0.28, b * 0.21);
    block(0.42, 0.42);
  });
  /** A sofa bent around a point. Returns its seats, which look at that point. */
  const curvedSofa = (x, z, dir, R, span, n, mat = mats.tub) => {
    const seats = [];
    for (let i = 0; i < n; i++) {
      const a = dir + (i / (n - 1) - 0.5) * span, w = ((R + 0.35) * span) / (n - 1);
      at(x + Math.sin(a) * R, 0, z + Math.cos(a) * R, a + Math.PI, () => { shade(w + 0.3, 1.1, 0, 0); soft(mat, w * 0.98, 0.32, 0.78, 0, 0.26, 0, 0.05); soft(mat, w * 0.94, 0.12, 0.62, 0, 0.44, 0.07, 0.05); soft(mat, w * 1.02, 0.5, 0.2, 0, 0.62, -0.32, 0.08); block(w, 0.8); });
      if (i % 2) { const p = world(x + Math.sin(a) * (R - 0.08), z + Math.cos(a) * (R - 0.08), a + Math.PI); seats.push({ ...p, front: true }); }
    }
    return seats;
  };
  const stools = []; // you can sit on them, and you look at the table
  const pouf = (x, z, mat = mats.fabricDark, look = [x, z + 1]) => { stools.push({ x, z, ry: Math.atan2(look[0] - x, look[1] - z), top: 0.42 }); shade(0.75, 0.75, x, z); cyl(mat, 0.27, 0.27, 0.36, x, 0.2, z, 28); cyl(mat, 0.25, 0.27, 0.05, x, 0.4, z, 28); at(x, 0, z, 0, () => block(0.5, 0.5)); };
  /** A light in the shape of a rounded rectangle, hanging from the ceiling. */
  const ringLamp = (x, z, w, d, y = 2.6) => at(x, y, z, 0, () => {
    const shape = (k) => { const a = w / 2 - k, b = d / 2 - k, r = 0.34 - k, p = new THREE.Shape(); p.moveTo(-a + r, -b); p.lineTo(a - r, -b); p.quadraticCurveTo(a, -b, a, -b + r); p.lineTo(a, b - r); p.quadraticCurveTo(a, b, a - r, b); p.lineTo(-a + r, b); p.quadraticCurveTo(-a, b, -a, b - r); p.lineTo(-a, -b + r); p.quadraticCurveTo(-a, -b, -a + r, -b); return p; };
    const outer = shape(0); outer.holes.push(shape(0.09)); put(mats.black, new THREE.ExtrudeGeometry(outer, { depth: 0.07, bevelEnabled: false }), 0, 0.07, 0, Math.PI / 2);
    const under = shape(0.015); under.holes.push(shape(0.075)); put(mats.light, new THREE.ShapeGeometry(under), 0, -0.004, 0, Math.PI / 2);
    for (const a of [-1, 1]) for (const b of [-1, 1]) cyl(mats.black, 0.004, 0.004, H - y, a * (w / 2 - 0.2), (H - y) / 2, b * (d / 2 - 0.2), 4);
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
  const books = (x, y, z, n, bright) => { let bx = x; for (let i = 0; i < n; i++) { const w = 0.025 + rnd() * 0.025, h = 0.18 + rnd() * 0.08; box((bright ? [mats.wine, mats.green, mats.blue, mats.sand, mats.book, mats.white, mats.navy, mats.yellow] : [mats.book, mats.white, mats.slat, mats.black])[(rnd() * (bright ? 8 : 4)) | 0], w, h, 0.16, bx, y + h / 2, z); bx += w + 0.003; } };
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
  /** A doorway with a coloured frame, and a tinted glass door that stands open into the room. */
  const glassDoors = []; // where every glass door stands
  const doorway = (width, x, hinge = 1) => {
    for (const s of [-1, 1]) box(mats.door, 0.1, 2.5, 0.17, x + (s * width) / 2, 1.25, 0); box(mats.door, width + 0.1, 0.1, 0.17, x, 2.5, 0);
    at(x + hinge * (width / 2 - 0.02), 0, -0.08, Math.PI / 2, () => {
      const w = width - 0.12, mid = w / 2; glassDoors.push({ ...world(mid, 0), w }); put(mats.doorGlass, new THREE.PlaneGeometry(w, 2.36), mid, 1.23, 0);
      for (const e of [0.03, w - 0.03]) box(mats.door, 0.06, 2.4, 0.05, e, 1.23, 0); for (const y of [0.06, 2.4]) box(mats.door, w, 0.08, 0.05, mid, y, 0);
      for (const f of [-1, 1]) box(mats.white, 0.035, 0.6, 0.035, w - 0.13, 1.1, f * 0.06); block(w, 0.05, mid);
    });
    box(mats.wall, width, H - 2.52, 0.1, x, (H + 2.52) / 2, 0); };

  // ---- Floor and ceiling ----
  for (const [mat, y, r] of [[mats.floor, 0, -1], [mats.ceiling, H, 1]]) { const f = new THREE.PlaneGeometry(29, 49), uv = f.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 1.63); put(mat, f, 0, y, -9, (r * Math.PI) / 2); }

  // ---- Entrance (front wall at z = 8) ----
  at(0, 0, 8, 0, () => {
    solid(4.9, -4.85, mats.wall); slats(1.5, H, -8.05, H / 2, 0); block(1.5, 0.15, -8.05, 0, true); solid(2.2, -9.8);
    at(0, 0, 0.09, 0, () => slats(4.4, 0.95, -4.75, 0.55, 0)); box(mats.glow, 4.4, 0.02, 0.05, -4.75, 1.05, 0.12); box(mats.glow, 4.4, 0.02, 0.05, -4.75, 3.3, 0.09); box(mats.glow, 2.2, 0.02, 0.05, 3.6, 0.09, 0.09);
    solid(2.6, 3.6); slats(1.4, H, 5.6, H / 2, 0); block(1.4, 0.15, 5.6, 0, true); solid(7.8, 10.2);
    box(mats.black, 4.6, 0.12, 0.2, 0, 2.75, 0); box(mats.wall, 4.6, H - 2.8, 0.12, 0, (H + 2.8) / 2, 0);
    for (const s of [-1, 1]) {
      box(mats.black, 0.12, 2.75, 0.2, s * 2.3, 1.37, 0); glassPanel(s * 1.95, 0, 0.6);
      at(s * 1.6, 0, 0, s * 1.15, () => { glassPanel(-s * 0.55, 0, 1.1, mats.doorGlass, mats.door); box(mats.white, 0.035, 0.9, 0.05, -s * 0.95, 1.2, 0.05); });
      block(0.75, 0.2, s * 1.95);
    }
    box(mats.black, 0.12, 0.22, 0.04, 3.1, 1.25, 0.08);
  });
  function glassPanel(x, z, w, glass = mats.glass, frame = mats.black) { put(glass, new THREE.PlaneGeometry(w, 2.6), x, 1.35, z); for (const s of [-1, 1]) box(frame, 0.05, 2.65, 0.05, x + (s * w) / 2, 1.33, z); for (const y of [0.04, 2.63]) box(frame, w, 0.06, 0.05, x, y, z); }
  sign(3.6, 1.9, -4.75, 2.1, 8.08, 0, (g, w) => { g.lineWidth = 0.07; g.strokeStyle = "#333a3d"; g.beginPath(); g.moveTo(1.5, 0.12); g.lineTo(1.25, 0.32); g.lineTo(1.5, 0.52); g.moveTo(2.1, 0.12); g.lineTo(2.35, 0.32); g.lineTo(2.1, 0.52); g.moveTo(1.9, 0.05); g.lineTo(1.7, 0.6); g.stroke(); words(g, "agents.workspace", w / 2, 1.05, 0.36, "#333a3d", 700, "center"); g.fillStyle = "#333a3d"; g.fillRect(0.6, 1.24, w - 1.2, 0.015); words(g, "Read · Review · Plan", w / 2, 1.55, 0.21, "#3a4043", 400, "center"); });
  sign(1.6, 1.2, 3.75, 1.95, 8.08, 0, (g) => { words(g, "Welcome", 0.05, 0.3, 0.25, "#333a3d", 600); g.fillStyle = "#555"; g.fillRect(0.05, 0.45, 1.3, 0.012); words(g, "Your team", 0.05, 0.75, 0.19, "#3a4043"); words(g, "is ready", 0.05, 0.99, 0.19, "#3a4043"); });
  bigPlant(-7.6, 8.8, 1.25); bigPlant(5.6, 8.8, 1.25);
  at(0, 0, 15, Math.PI, () => solid(22, 0)); at(-10.9, 0, 11.5, Math.PI / 2, () => solid(7, 0)); at(10.9, 0, 11.5, -Math.PI / 2, () => solid(7, 0));
  lamp(0, 11, 3.4);

  // ---- Hallway (x from -2.2 to 2.2, z from 8 to -33) ----
  at(-2.2, 0, 2.5, Math.PI / 2, () => { solid(1.6, -4.7); glassWall(6.95, -0.425); doorway(1.3, 3.7); glassWall(1.15, 4.925); }); // your office, z = 2.5 - x here
  at(-2.2, 0, 0, Math.PI / 2, () => { glassWall(8.8, 9.4); doorway(1.2, 4.4); solid(0.8, 3.4);
    glassWall(1.35, 14.675); doorway(1.3, 16); glassWall(6.85, 20.075); glassWall(1.85, 24.425); doorway(1.3, 26); glassWall(6.35, 29.825); }); // office side, z = -x here
  at(2.2, 0, 0, -Math.PI / 2, () => { glassWall(4.6, 5.7); doorway(1.4, 2.7, -1); solid(6, -1); doorway(1.4, -5.7); glassWall(1, -4.5); glassWall(7.6, -10.2);
    glassWall(1.35, -14.675); doorway(1.3, -16); glassWall(6.85, -20.075); glassWall(1.85, -24.425); doorway(1.3, -26); glassWall(6.35, -29.825); }); // z = x here
  // Room names: a sign above each door, and one that sticks out so you can read it from far down the hall.
  // Clicking a sign, or the upper part of a door, walks you in or out.
  const doors = [], doorTarget = (door, w, h, d, x, y, z, isSign) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false })); m.position.set(x, y, z); scene.add(m); door.targets.push(m); m.isSign = isSign; };
  for (const [name, side, z, room] of [["Office", -1, -4.4, "office"], ["Meeting room", 1, -5.7, "meeting"], ["Cafe", 1, 2.7, "rest"], ["My office", -1, -1.2, "mine"], ["Library", -1, -16, "library"], ["Research", 1, -16, "research"], ["Documents", -1, -26, "document"], ["Newsroom", 1, -26, "news"]]) {
    const door = { name, side, z, room, out: [side * 0.9, z], targets: [] }; doors.push(door);
    const leaf = glassDoors.reduce((a, b) => (Math.hypot(b.x - side * 2.8, b.z - z) < Math.hypot(a.x - side * 2.8, a.z - z) ? b : a)); doorTarget(door, leaf.w, 2.4, 0.12, leaf.x, 1.23, leaf.z);
    doorTarget(door, 0.3, 1.2, 1.25, side * 2.2, 1.9, z); door.targets.at(-1).isOpening = true; doorTarget(door, 0.16, 0.5, 1.75, side * 2.13, 2.85, z, true); doorTarget(door, 1.46, 0.44, 0.1, side * 1.42, 2.42, z + 0.95, true);
    const plate = (g, w, h) => { g.fillStyle = "#1c3f57"; g.fillRect(0, 0, w, h); g.fillStyle = "#7cc3de"; g.fillRect(0, h - 0.035, w, 0.035); words(g, name, w / 2, h * 0.66, h * 0.5, "#ffffff", 600, "center"); };
    sign(1.7, 0.42, side * 2.125, 2.85, z, -side * Math.PI / 2, plate);
    const x = side * 1.42, at2 = z + 0.95; box(mats.black, 1.44, 0.4, 0.05, x, 2.42, at2); box(mats.black, 0.03, H - 2.6, 0.03, x, (H + 2.6) / 2, at2);
    sign(1.4, 0.36, x, 2.42, at2 + 0.028, 0, plate); sign(1.4, 0.36, x, 2.42, at2 - 0.028, Math.PI, plate);
  }
  // Pictures on the wall, for a quiet look.
  const pictures = [["#f3e3c6", "#d98f4e", "#5f8a74", "#33566b"], ["#dbe9ee", "#f0c15a", "#7fa7b8", "#2e4c63"]];
  pictures.forEach(([sky, sunny, hill, near], i) => { const z = 0.75 - i * 2.4; at(2.12, 0, z, -Math.PI / 2, () => { box(mats.black, 1.5, 1.1, 0.03, 0, 1.68, 0); box(mats.white, 1.44, 1.04, 0.034, 0, 1.68, 0); box(mats.black, 0.7, 0.05, 0.1, 0, 2.33, 0.08); box(mats.glow, 0.62, 0.012, 0.06, 0, 2.3, 0.08); });
    sign(1.2, 0.8, 2.095, 1.68, z, -Math.PI / 2, (g, w, h) => { g.fillStyle = sky; g.fillRect(0, 0, w, h); g.fillStyle = sunny; g.beginPath(); g.arc(w * (i ? 0.7 : 0.32), h * 0.36, 0.13, 0, 7); g.fill(); [[hill, 0.55, 0.1, 3.2], [near, 0.75, 0.07, 4.6]].forEach(([c, y, k, f]) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w + 0.02; x += 0.02) g.lineTo(x, h * y + Math.sin(x * f + i * 2) * k); g.lineTo(w, h); g.fill(); }); }); });
  bigPlant(-1.8, 6.6); bigPlant(-1.8, -14.6, 1.1); bigPlant(1.8, -24.2, 1.1); bigPlant(-1.8, -24.2);
  for (let z = 5.5; z > -32; z -= 3) lamp(0, z, 2.4);
  for (let z = 7; z > -33; z -= 3) beam(-2.2, z, 2.2, z);

  // ---- Desk office (x -14 to -2.2, z -14 to -3) ----
  at(-8.1, 0, -14, 0, () => glassWall(11.8, 0)); at(-8.1, 0, -3, Math.PI, () => solid(11.8, 0));
  at(-14, 0, -8.5, Math.PI / 2, () => {
    solid(11, 0, mats.blueWall);
    for (let i = 0; i < 9; i++) box(mats.wood, 1.17, 1.05, 0.42, (i - 4) * 1.18, 0.55, 0.3);
    block(10.7, 0.5, 0, 0.3, true); box(mats.wood, 10.7, 0.035, 0.44, 0, 1.1, 0.3);
    for (let i = 0; i < 9; i++) { const x = (i - 4) * 1.18; if (i % 3 === 1) { slats(1.16, 1.25, x, 1.74, 0.42); continue; } box(mats.blueWall, 1.16, 1.25, 0.02, x, 1.74, 0.08); for (const s of [-1, 1]) box(mats.wood, 0.03, 1.25, 0.34, x + s * 0.575, 1.74, 0.25); box(mats.wood, 1.16, 0.03, 0.34, x, 1.7, 0.25); if (i % 2) books(x - 0.35, 1.72, 0.27, 9); else books(x - 0.1, 1.12, 0.27, 11); }
    box(mats.wood, 10.7, 0.035, 0.36, 0, 2.38, 0.25);
    hangingPlant(-4.6, 1.72, 0.27, 1.2); hangingPlant(0.95, 2.4, 0.27, 1.3); smallPlant(2.5, 1.72, 0.27, 1.5); hangingPlant(4.4, 2.4, 0.27, 1.2); box(mats.slatDark, 0.4, 0.26, 0.28, -2.2, 1.85, 0.27); box(mats.white, 0.34, 0.24, 0.26, 2.2, 1.24, 0.27);
  });
  rug(6.2, 7, -8.5, -8.6);
  /** A desk with a computer. In local space the person sits at +z and looks toward -z. */
  const workDesk = (panel) => {
    box(mats.wood, 1.7, 0.035, 0.8, 0, 0.74, 0.42); for (const s of [-1, 1]) { box(mats.white, 0.05, 0.72, 0.05, s * 0.82, 0.36, 0.78); box(mats.white, 0.05, 0.05, 0.76, s * 0.82, 0.03, 0.42); }
    for (let k = 0; k < 3; k++) box(mats.wood, 0.4, 0.17, 0.5, 0.56, 0.16 + k * 0.185, 0.45);
    if (panel) soft(mats.fabric, 1.66, 0.42, 0.035, 0, 0.97, 0, 0.015);
    soft(mats.black, 0.72, 0.43, 0.03, 0, 1.12, 0.2, 0.012); box(mats.black, 0.05, 0.2, 0.04, 0, 0.86, 0.18); box(mats.black, 0.24, 0.012, 0.16, 0, 0.765, 0.2);
    box(mats.black, 0.42, 0.015, 0.13, 0, 0.768, 0.53); soft(mats.black, 0.06, 0.025, 0.1, 0.3, 0.77, 0.53, 0.01);
    smallPlant(-0.62, 0.757, 0.24, 0.75);
    const canvas = document.createElement("canvas"); canvas.width = 512; canvas.height = 300;
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.39), new THREE.MeshBasicMaterial({ map: texture })), p = world(0, 0.217);
    screen.position.set(p.x, 1.12, p.z); screen.rotation.y = p.ry; scene.add(screen);
    return { ...chairAt(0, 0.98, Math.PI), canvas, texture, screen };
  };
  const desks = [];
  shade(3, 6.4, -8.5, -8.6);
  for (const side of [1, -1]) for (const cz of [-10.3, -8.6, -6.9]) at(-8.5, 0, cz, side > 0 ? Math.PI / 2 : -Math.PI / 2, () => desks.push({ ...workDesk(side > 0), team: "office" }));
  at(-8.5, 0, -8.6, 0, () => block(1.7, 5.2)); hangingPlant(-8.5, 1.0, -9.45, 0.9); hangingPlant(-8.5, 1.0, -7.75, 0.9);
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
  const screens = []; // click one to present
  const tv = document.createElement("canvas"); tv.width = 1475; tv.height = 810;
  const tvMap = new THREE.CanvasTexture(tv); tvMap.colorSpace = THREE.SRGBColorSpace; tvMap.anisotropy = 4;
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.95, 1.62), new THREE.MeshBasicMaterial({ map: tvMap })); m.position.set(6.8, 1.62, -13.785); scene.add(m); screens.push(m);
    const frame = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.05), new THREE.MeshBasicMaterial({ visible: false })); frame.position.set(6.8, 1.62, -13.78); scene.add(frame); screens.push(frame); }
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
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 1.5), new THREE.MeshBasicMaterial({ transparent: true, map: boardMap })); m.position.set(7, 1.65, -4.12); m.rotation.y = Math.PI; scene.add(m); screens.push(m); }
  /** The whiteboard always shows the team's real work. */
  const writeBoard = (lines) => { const g = board.getContext("2d"), hand = "'Comic Neue', 'Segoe Print', 'Noto Sans', sans-serif"; g.clearRect(0, 0, 1050, 450); g.fillStyle = "#30363a"; g.font = `64px ${hand}`; g.fillText("Our work", 70, 90); g.fillRect(70, 108, 270, 4); g.font = `40px ${hand}`; lines.forEach((t, i) => g.fillText(`•  ${t}`, 80, 178 + i * 62, 900)); boardMap.needsUpdate = true; };
  rug(7.6, 7.2, 6.8, -9.1);
  smallPlant(6.8, 0.765, -9.9, 1.5); box(mats.black, 0.1, 0.12, 0.1, 6.85, 0.82, -9.3); box(mats.black, 0.2, 0.006, 0.3, 6.8, 0.766, -8.7);
  // The table normally has 6 chairs. For a bigger meeting it grows, and more of the same chairs come: 10, or 14.
  const E = Math.PI / 2, rows = (x, half, zs) => zs.flatMap((z) => [-1, 1].map((s) => [x + s * (half + 0.17), z, -s * E]));
  const spots = {}, tables = [
    { x: 6.8, z: -9.4, w: 1.5, d: 4.2, seats: rows(6.8, 0.75, [-10.7, -9.4, -8.1]) },
    { x: 6.8, z: -8.95, w: 1.5, d: 5.7, seats: rows(6.8, 0.75, [-11.35, -10.15, -8.95, -7.75, -6.55]) },
    { x: 6.7, z: -8.93, w: 4.5, d: 6.05, seats: [...rows(6.7, 2.25, [-11.5, -10.3, -9.1, -7.9, -6.75]), ...[-1.8, 1.8, -0.6, 0.6].map((x) => [6.7 + x, -5.73, Math.PI])] },
  ];
  const meeting = tables[2].seats.map(([x, z, ry]) => chairAt(x, z, ry)), tableBlock = { x1: 0, x2: 0, z1: 0, z2: 0, tall: false }; colliders.push(tableBlock);
  const part = (mat, h, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat); m.scale.y = h; m.position.y = y; scene.add(m); return m; };
  const topPart = part(mats.wood, 0.045, 0.74), foot = part(mats.white, 0.66, 0.36), legs = [-1, 1].flatMap((a) => [-1, 1].map((b) => ({ a, b, m: part(mats.white, 0.72, 0.36) }))), bars = [-1, 1].map((b) => ({ b, m: part(mats.white, 0.06, 0.04) }));
  const dark = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mats.shade); dark.rotation.x = -Math.PI / 2; dark.position.y = 0.014; dark.renderOrder = 1; scene.add(dark);
  const shape = { x: 0, z: 0, w: 0, d: 0 }; let tableSize = -1;
  const drawTable = () => {
    const { x, z, w, d } = shape, put3 = (m, px, pz, sx, sz) => { m.position.x = px; m.position.z = pz; m.scale.x = sx; m.scale.z = sz; };
    put3(topPart, x, z, w, d); put3(foot, x, z, w - 1, d - 1.6); for (const { a, b, m } of legs) put3(m, x + a * (w / 2 - 0.07), z + b * (d / 2 - 0.15), 0.07, 0.07); for (const { b, m } of bars) put3(m, x, z + b * (d / 2 - 0.15), w - 0.1, 0.07);
    dark.position.x = x; dark.position.z = z; dark.scale.set(w + 1.1, d + 1, 1);
  };
  /** Set the table for this many people. Returns true when it changed. Chairs that are not needed are put away ("off"). */
  const setTable = (people) => {
    const size = people <= 6 ? 0 : people <= 10 ? 1 : 2; if (size === tableSize) return false;
    const t = tables[size], first = tableSize < 0; tableSize = size;
    meeting.forEach((c, i) => { const to = t.seats[i], was = c.off; c.off = c.chair.off = !to; if (!to) return; const [x, z, ry] = to; Object.assign(c, { x, z, ry }); Object.assign(c.chair, { x, z, ry, o: 0, held: 0 }); if (was || first) Object.assign(c.chair, { px: x, pz: z, pr: ry }); });
    Object.assign(tableBlock, { x1: t.x - t.w / 2, x2: t.x + t.w / 2, z1: t.z - t.d / 2, z2: t.z + t.d / 2 });
    spots.meeting = [[6.8, -6.1, 0], [6.8, -5.2, 0], [6.7, -4.6, 0]][size]; // where you stand when you come in
    if (first) { Object.assign(shape, { x: t.x, z: t.z, w: t.w, d: t.d }); drawTable(); for (const c of meeting) c.chair.show = c.off ? 0 : 1; }
    return true;
  };
  const growTable = (dt) => { const t = tables[tableSize]; let far = 0; for (const k of ["x", "z", "w", "d"]) far = Math.max(far, Math.abs(t[k] - shape[k])); if (!far) return; for (const k of ["x", "z", "w", "d"]) shape[k] = far < 0.003 ? t[k] : shape[k] + (t[k] - shape[k]) * (1 - Math.exp(-dt * 4)); drawTable(); };
  setTable(6);
  bigPlant(2.95, -12.9, 1.1); lamp(6.8, -10.4, 3.4); lamp(6.8, -8.2, 3.4); for (const z of [-6, -12]) beam(2.2, z, 11, z);

  // ---- Your own office (x -10.6 to -2.2, z -3 to 6.4) ----
  at(-6.4, 0, 6.4, Math.PI, () => {
    solid(8.4, 0); box(mats.slatDark, 3.7, 3.05, 0.06, 0, 1.55, 0.09); for (const s of [-1, 1]) { slats(1, H, s * 3.7, H / 2, 0.08); box(mats.glow, 0.025, 3.05, 0.03, s * 1.87, 1.55, 0.12); }
    box(mats.glow, 3.7, 0.025, 0.03, 0, 3.08, 0.12);
    for (const x of [-2.53, 2.53]) {
      box(mats.wood, 1.3, 0.8, 0.4, x, 0.4, 0.24); box(mats.wood, 1.3, 2.3, 0.03, x, 1.95, 0.07); for (const s of [-1, 1]) box(mats.wood, 0.04, 3.05, 0.4, x + s * 0.65, 1.53, 0.24);
      for (const y of [0.82, 1.38, 1.94, 2.5, 3.05]) { box(mats.wood, 1.3, 0.035, 0.38, x, y, 0.24); if (y > 1) box(mats.glow, 1.2, 0.012, 0.03, x, y - 0.025, 0.1); }
      books(x - 0.5, 0.84, 0.24, 9); books(x + 0.05, 1.4, 0.24, 9); books(x - 0.45, 1.96, 0.24, 8); hangingPlant(x + (x < 0 ? -0.3 : 0.3), 2.52, 0.26, 1);
      for (const [dx, y] of [[0.35, 0.84], [-0.35, 1.4], [0.35, 1.96]]) { box(mats.black, 0.16, 0.05, 0.12, x + dx, y + 0.025, 0.26); cyl(mats.yellow, 0.012, 0.03, 0.08, x + dx, y + 0.09, 0.26, 10); cyl(mats.yellow, 0.06, 0.025, 0.12, x + dx, y + 0.19, 0.26, 16); }
    }
    block(8.2, 0.44, 0, 0.22, true);
  });
  at(-10.6, 0, 1.7, Math.PI / 2, () => {
    solid(2, 3.7); windows(7.4, -1, 0.9, 2.95); box(mats.wood, 3.6, 0.72, 0.42, -1.2, 0.36, 0.3); box(mats.white, 3.64, 0.03, 0.45, -1.2, 0.735, 0.3); block(3.6, 0.45, -1.2, 0.3);
    smallPlant(-2.4, 0.75, 0.3, 1.7); smallPlant(-2, 0.75, 0.3, 1.3); box(mats.black, 0.3, 0.07, 0.22, 0, 0.785, 0.3); put(mats.yellow, new THREE.TorusGeometry(0.1, 0.03, 10, 24), 0, 0.93, 0.3);
    box(mats.black, 1.1, 1.6, 0.03, 3.7, 1.8, 0.08); box(mats.white, 1.04, 1.54, 0.035, 3.7, 1.8, 0.08);
  });
  sign(1, 1.5, -10.49, 1.8, -2, Math.PI / 2, (g) => { ["Care", "Learn", "Share"].forEach((t, i) => words(g, t, 0.14, 0.48 + i * 0.32, 0.23, "#333a3d")); g.fillStyle = "#333a3d"; g.fillRect(0.14, 1.27, 0.3, 0.012); });
  // Your desk. You sit at +z and look into the room.
  at(-6.4, 0, 4.6, 0, () => {
    shade(3.4, 1.7, 0, 0); box(mats.wood, 2.9, 0.06, 0.95, 0, 0.75, 0); box(mats.wood, 0.7, 0.72, 0.8, 1, 0.36, 0); box(mats.white, 0.08, 0.72, 0.8, -1.3, 0.36, 0); box(mats.slatDark, 1.95, 0.5, 0.04, -0.3, 0.46, -0.3); block(2.9, 0.95);
    box(mats.white, 0.36, 0.015, 0.25, 0, 0.79, 0.14); box(mats.white, 0.36, 0.24, 0.012, 0, 0.905, -0.01, -0.2);
    smallPlant(1.15, 0.78, -0.1, 1.5); cyl(mats.black, 0.04, 0.035, 0.1, 0.7, 0.83, -0.1, 14); for (const i of [-1, 0, 1]) cyl(mats.slat, 0.005, 0.005, 0.16, 0.7 + i * 0.015, 0.88, -0.1, 5, i * 0.1, 0, i * 0.15);
    cyl(mats.black, 0.08, 0.09, 0.02, -1.05, 0.79, 0, 18); cyl(mats.black, 0.008, 0.008, 0.42, -1.05, 1, 0, 6, 0, 0, 0.12); box(mats.black, 0.34, 0.025, 0.07, -0.95, 1.21, 0, 0, 0, -0.08); box(mats.glow, 0.28, 0.008, 0.045, -0.95, 1.195, 0, 0, 0, -0.08);
  });
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.33, 0.21), new THREE.MeshBasicMaterial({ map: canvasTexture(330, 210, (g, w, h) => { g.fillStyle = "#f3f7f6"; g.fillRect(0, 0, w, h); g.fillStyle = "#0f6466"; g.fillRect(0, 0, w, 26); [70, 110, 52, 128, 92].forEach((b, i) => g.fillRect(150 + i * 33, 190 - b, 22, b)); g.lineWidth = 16; g.strokeStyle = "#cfdedb"; g.beginPath(); g.arc(75, 115, 40, 0, 7); g.stroke(); g.strokeStyle = "#0f6466"; g.beginPath(); g.arc(75, 115, 40, -1.57, 2.6); g.stroke(); }) })); m.position.set(-6.4, 0.907, 4.6); m.rotation.x = -0.2; scene.add(m); }
  const laptop = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.34), new THREE.MeshBasicMaterial({ visible: false })); laptop.position.set(-6.4, 0.9, 4.66); scene.add(laptop);
  const mySeat = { ...chairAt(-6.4, 5.24, Math.PI, 0.78, "boss"), room: "mine" }; shellChair(-5.7, 3.3, 0); shellChair(-7.1, 3.3, 0);
  rug(6.4, 3.4, -6.4, 0.9); sofa(-8.6, 0.9, Math.PI / 2, 2.1); sofa(-4.3, 0.25, -Math.PI / 2, 1.05); sofa(-4.3, 1.55, -Math.PI / 2, 1.05);
  box(mats.wood, 0.95, 0.05, 1.5, -6.45, 0.42, 0.9); for (const a of [-1, 1]) for (const b of [-1, 1]) box(mats.white, 0.05, 0.4, 0.05, -6.45 + a * 0.42, 0.2, 0.9 + b * 0.68); for (const b of [-1, 1]) box(mats.white, 0.84, 0.04, 0.05, -6.45, 0.03, 0.9 + b * 0.68);
  shade(1.5, 2.1, -6.45, 0.9); at(-6.45, 0, 0.9, 0, () => block(0.95, 1.5)); smallPlant(-6.45, 0.445, 1.2, 1.5); box(mats.book, 0.24, 0.035, 0.32, -6.4, 0.465, 0.6, 0, 0.2); box(mats.black, 0.2, 0.035, 0.28, -6.4, 0.5, 0.6, 0, -0.1);
  // Your assistant's desk, beside yours.
  let assistant;
  at(-3.4, 0, 4.45, 0, () => {
    shade(1.9, 1.3, 0, 0); box(mats.wood, 1.4, 0.04, 0.66, 0, 0.742, 0); block(1.4, 0.66);
    for (const a of [-1, 1]) { for (const b of [-1, 1]) box(mats.white, 0.05, 0.72, 0.05, a * 0.66, 0.36, b * 0.29); box(mats.white, 0.05, 0.05, 0.6, a * 0.66, 0.03, 0); } box(mats.white, 1.32, 0.05, 0.04, 0, 0.69, -0.29); box(mats.white, 1.3, 0.34, 0.02, 0, 0.5, -0.27);
    box(mats.white, 0.34, 0.014, 0.23, 0, 0.77, 0.08); box(mats.white, 0.34, 0.22, 0.012, 0, 0.88, -0.05, -0.2); smallPlant(-0.55, 0.762, -0.1, 1.1); smallPlant(0.56, 0.762, 0.02, 0.8);
    box(mats.navy, 0.3, 0.13, 0.03, 0.3, 0.83, -0.24); sign(0.28, 0.12, 0.3, 0.83, -0.257, Math.PI, (g, w, h) => words(g, "PA", w / 2, h * 0.78, 0.1, "#fff", 700, "center"), 700); box(mats.book, 0.2, 0.02, 0.27, -0.32, 0.772, 0.12, 0, 0.2);
    const canvas = document.createElement("canvas"); canvas.width = 330; canvas.height = 210; const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.31, 0.19), new THREE.MeshBasicMaterial({ map: texture })), p = world(0, -0.04); m.position.set(p.x, 0.883, p.z); m.rotation.x = -0.2; scene.add(m);
    assistant = { ...chairAt(0, 0.5, Math.PI), canvas, texture };
  });
  bigPlant(-2.75, 2.7, 1); bigPlant(-10, 5.5, 1.2); bigPlant(-10, -2.4, 1); bigPlant(-2.75, 0.3, 1);
  lamp(-6.4, 2.4, 4.2); lamp(-6.4, 0.4, 3.4); for (const z of [-1, 4.6]) beam(-10.6, z, -2.2, z);
  const mine = [
    { x: -5.7, z: 3.3, ry: 0 }, { x: -7.1, z: 3.3, ry: 0 }, { x: -4.4, z: 0.25, ry: -Math.PI / 2, front: true }, { x: -4.4, z: 1.55, ry: -Math.PI / 2, front: true }, { x: -8.45, z: 0.42, ry: Math.PI / 2, front: true },
  ];

  // ---- Cafe, the break room (x 2.2 to 14, z -4 to 8) ----
  const cupIcon = (g, x, y, k, color) => { g.save(); g.translate(x, y); g.scale(k, k); g.strokeStyle = color; g.lineWidth = 0.055; g.lineCap = g.lineJoin = "round"; g.beginPath(); g.moveTo(-0.24, -0.05); g.lineTo(-0.2, 0.2); g.quadraticCurveTo(-0.18, 0.28, -0.1, 0.28); g.lineTo(0.1, 0.28); g.quadraticCurveTo(0.18, 0.28, 0.2, 0.2); g.lineTo(0.24, -0.05); g.closePath(); g.moveTo(0.235, 0.0); g.arc(0.25, 0.09, 0.09, -1.5, 1.7); for (const s of [-0.1, 0.06]) { g.moveTo(s, -0.16); g.quadraticCurveTo(s + 0.07, -0.23, s, -0.29); g.quadraticCurveTo(s - 0.05, -0.35, s + 0.02, -0.41); } g.stroke(); g.restore(); };
  const machine = (x, y, z) => { soft(mats.black, 0.46, 0.42, 0.4, x, y + 0.23, z, 0.03); box(mats.white, 0.4, 0.05, 0.36, x, y + 0.46, z); box(mats.black, 0.4, 0.03, 0.16, x, y + 0.03, z + 0.24); for (const s of [-1, 1]) { cyl(mats.white, 0.018, 0.018, 0.07, x + s * 0.09, y + 0.24, z + 0.22, 10); cyl(mats.white, 0.034, 0.028, 0.07, x + s * 0.09, y + 0.09, z + 0.24, 14); } box(mats.glow, 0.24, 0.03, 0.01, x, y + 0.37, z + 0.205); };
  at(8.1, 0, -4, 0, () => {
    box(mats.navy, 11.7, H, 0.03, 0, H / 2, 0.075); sign(1.5, 1.5, -1.7, 2.4, 0.11, 0, (g, w, h) => { g.shadowColor = "#ffd58f"; g.shadowBlur = 26; cupIcon(g, w / 2, h / 2 + 0.06, 1.75, "#fff3d6"); });
    // Behind the counter: a work top with machines and cups, and two shelves on each side of the sign.
    box(mats.oak, 5.9, 0.88, 0.52, -1.7, 0.45, 0.36); box(mats.white, 5.96, 0.04, 0.56, -1.7, 0.91, 0.36); block(5.9, 0.56, -1.7, 0.34, true);
    machine(-3.4, 0.93, 0.34); machine(-2.75, 0.93, 0.34); for (let i = 0; i < 6; i++) for (let k = 0; k < 3; k++) cyl(mats.white, 0.036, 0.028, 0.08, -0.6 + i * 0.1, 0.97 + k * 0.07, 0.36, 12);
    for (const x of [-3.7, 0.3]) for (const y of [1.65, 2.15]) { box(mats.oak, 1.7, 0.04, 0.26, x, y, 0.22); box(mats.glow, 1.6, 0.012, 0.03, x, y - 0.03, 0.12); for (let i = 0; i < 6; i++) if ((i * 7 + y * 20) % 3 > 0.9) cyl(i % 2 ? mats.white : mats.sand, 0.045, 0.036, 0.11, x - 0.65 + i * 0.2, y + 0.075, 0.22, 12); smallPlant(x + 0.68, y + 0.02, 0.22, 0.8); }
    // The counter, with wooden slats and a glass case of pastries
    box(mats.oak, 5.7, 1.02, 0.5, -1.7, 0.52, 2.05); for (let i = 0; i < 64; i++) box(mats.wood, 0.05, 1, 0.035, -4.5 + i * 0.089, 0.52, 2.315); box(mats.white, 5.86, 0.05, 0.68, -1.7, 1.055, 2.06); box(mats.glow, 5.6, 0.015, 0.03, -1.7, 1.02, 2.37); block(5.86, 0.7, -1.7, 2.06, true);
    box(mats.black, 1.7, 0.03, 0.5, -3.5, 1.095, 2.06); for (const y of [1.3, 1.52]) box(mats.glass, 1.66, 0.012, 0.46, -3.5, y, 2.06); for (const z of [1.82, 2.3]) put(mats.glass, new THREE.PlaneGeometry(1.7, 0.42), -3.5, 1.31, z); for (const s of [-1, 1]) for (const z of [1.82, 2.3]) box(mats.black, 0.02, 0.43, 0.02, -3.5 + s * 0.84, 1.31, z); box(mats.glow, 1.6, 0.012, 0.03, -3.5, 1.505, 1.86);
    for (let r = 0; r < 2; r++) for (let i = 0; i < 8; i++) { const x = -4.2 + i * 0.2, y = 1.14 + r * 0.2; if (i % 3 === r) put(mats.bread, new THREE.TorusGeometry(0.05, 0.027, 8, 16).rotateX(Math.PI / 2), x, y, 2.08); else if (i % 3 === 2) soft(mats.snack, 0.13, 0.06, 0.1, x, y, 2.08, 0.02); else put(mats.bread, new THREE.SphereGeometry(0.06, 12, 8).scale(1.2, 0.65, 0.9), x, y, 2.08); }
    smallPlant(0.9, 1.08, 2.05, 1.3); soft(mats.black, 0.28, 0.2, 0.03, -0.3, 1.19, 2.02, 0.012, -0.3); for (let i = 0; i < 3; i++) cyl(mats.white, 0.04, 0.03, 0.09, -1.5 + i * 0.13, 1.125, 2.1, 14);
    for (const x of [-3.5, -1.7, 0.1]) { put(mats.black, new THREE.SphereGeometry(0.24, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), x, 2.2, 2.05); put(mats.glow, new THREE.CircleGeometry(0.21, 24), x, 2.205, 2.05, Math.PI / 2); cyl(mats.black, 0.006, 0.006, 1, x, 2.9, 2.05, 5); }
    // Make your own coffee
    box(mats.oak, 3, 0.88, 0.5, 3.6, 0.45, 0.35); box(mats.white, 3.06, 0.04, 0.54, 3.6, 0.91, 0.35); block(3, 0.55, 3.6, 0.33, true); machine(3.2, 0.93, 0.33); cyl(mats.glass, 0.09, 0.09, 0.26, 4.05, 1.06, 0.34, 16); cyl(mats.snack, 0.08, 0.08, 0.17, 4.05, 1.02, 0.34, 16); for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) cyl(mats.white, 0.036, 0.028, 0.09, 2.4 + i * 0.1, 0.98 + k * 0.05, 0.36, 12); smallPlant(4.75, 0.93, 0.34, 1.3);
    for (const y of [1.65, 2.1, 2.55]) { box(mats.oak, 3, 0.04, 0.28, 3.6, y, 0.22); box(mats.glow, 2.9, 0.012, 0.03, 3.6, y - 0.03, 0.12); books(2.3 + (y > 2 ? 1.2 : 0), y + 0.02, 0.22, 11, true); smallPlant(y > 2 ? 2.5 : 4.7, y + 0.02, 0.22, 0.9); }
  });
  at(14, 0, 2, -Math.PI / 2, () => { windows(12, 0, 1.45, 2.95); box(mats.oak, 5.4, 0.05, 0.5, -2.2, 1.02, 0.32); box(mats.oak, 5.4, 0.98, 0.04, -2.2, 0.5, 0.1); box(mats.glow, 5.3, 0.015, 0.03, -2.2, 1.2, 0.09); block(5.4, 0.5, -2.2, 0.3); smallPlant(-4.5, 1.045, 0.3, 1.2); smallPlant(0.1, 1.045, 0.3, 1.2); });
  for (const z of [-0.9, 0.2, 1.3]) shellChair(12.95, z, Math.PI / 2, 0.27);
  box(mats.navy, 0.5, H, 0.9, 13.8, H / 2, 3.6); at(13.8, 0, 3.6, 0, () => block(0.5, 0.9, 0, 0, true)); sign(0.8, 0.8, 13.54, 1.9, 3.6, -Math.PI / 2, (g, w, h) => cupIcon(g, w / 2, h / 2 + 0.04, 1.1, "#fff3d6"));
  const rest = [];
  for (const x of [5.3, 8.6]) { cyl(mats.oak, 0.48, 0.48, 0.035, x, 0.74, 0.9, 36); cyl(mats.black, 0.035, 0.035, 0.72, x, 0.37, 0.9); cyl(mats.black, 0.26, 0.28, 0.02, x, 0.012, 0.9, 28); shade(1.4, 1.4, x, 0.9); at(x, 0, 0.9, 0, () => block(0.7, 0.7)); smallPlant(x, 0.757, 0.9, 0.8); for (const s of [-1, 1]) rest.push(chairAt(x + s * 0.68, 0.9, s < 0 ? Math.PI / 2 : -Math.PI / 2, 0.757, "tub")); }
  rug(5.6, 3.9, 9.3, 5.4); rest.push(...curvedSofa(9.3, 4.6, 0, 1.95, 2.3, 7)); cyl(mats.oak, 0.45, 0.45, 0.04, 9.3, 0.4, 4.7, 36); cyl(mats.black, 0.03, 0.2, 0.38, 9.3, 0.2, 4.7); at(9.3, 0, 4.7, 0, () => block(0.75, 0.75)); smallPlant(9.2, 0.42, 4.7, 1.2); box(mats.wine, 0.2, 0.03, 0.27, 9.5, 0.435, 4.65, 0, 0.4); pouf(8.05, 3.9, undefined, [9.3, 4.7]); pouf(10.6, 3.9, mats.tub, [9.3, 4.7]);
  at(12.3, 0, 6.6, 0, () => { cyl(mats.black, 0.16, 0.18, 0.03, 0, 0.015, 0, 20); cyl(mats.black, 0.012, 0.012, 1.5, 0, 0.75, 0, 8); put(mats.glow, new THREE.SphereGeometry(0.17, 20, 14), 0, 1.62, 0); block(0.3, 0.3); });
  bigPlant(13.3, 7.1, 1.2); bigPlant(3, 7.2, 1.2); bigPlant(3.1, -0.9, 1.1); ringLamp(7, 0.9, 5, 1.3); ringLamp(9.3, 4.9, 2.6, 2.2);
  for (const z of [2.8, 6.5]) beam(2.2, z, 14, z);

  // ---- Everything behind z = -14 is a second set of meshes, so it is skipped when it is out of view. ----
  bins = new Map(); parts.push(bins);
  at(0, 0, -33, 0, () => windows(4.4, 0, 0.9, 2.9));
  roundTable(0, -31.2); shellChair(-0.95, -31.2, Math.PI / 2); shellChair(0.95, -31.2, -Math.PI / 2); bigPlant(-1.75, -32.2); bigPlant(1.75, -32.2);

  // ---- Library (x -14 to -2.2, z -23.5 to -14) ----
  const read = [], myShelves = [];
  at(-8.1, 0, -23.5, 0, () => {
    solid(11.8, 0);
    for (const x of [-4.75, -2.62, 2.62, 4.75]) {
      box(mats.oak, 2.1, 2.95, 0.03, x, 1.48, 0.09); for (const s of [-1, 1]) box(mats.oak, 0.05, 2.95, 0.36, x + s * 1.04, 1.48, 0.25); box(mats.oak, 2.1, 0.12, 0.36, x, 0.06, 0.25);
      [0.14, 0.62, 1.1, 1.58, 2.06, 2.54, 2.95].forEach((y, r) => { box(mats.oak, 2.05, 0.035, 0.35, x, y, 0.25); if (r) box(mats.glow, 1.95, 0.014, 0.03, x, y - 0.026, 0.4); if (r < 6 && r !== 2 && r !== 3) { const n = 26 + ((r * 5 + x * 3) % 9 | 0); books(x - 0.98, y + 0.02, 0.28, n, true); } });
      // The two rows at eye level hold your own books. Every book is one real file.
      const canvas = document.createElement("canvas"); canvas.width = 1200; canvas.height = 564; const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 0.94), new THREE.MeshBasicMaterial({ map: texture })), w = world(x, 0.365); mesh.position.set(w.x, 1.588, w.z); scene.add(mesh);
      const head = document.createElement("canvas"); head.width = 700; head.height = 124; const headTexture = new THREE.CanvasTexture(head); headTexture.colorSpace = THREE.SRGBColorSpace; const top = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.3), new THREE.MeshBasicMaterial({ map: headTexture })), tw = world(x, 0.445); top.position.set(tw.x, 2.74, tw.z); scene.add(top);
      myShelves.push({ canvas, texture, mesh, head, headTexture, slots: [] });
      read.push({ ...world(x, 0.98, Math.PI), book: true });
    }
    box(mats.navy, 3, 2.95, 0.05, 0, 1.48, 0.1); for (const s of [-1, 1]) box(mats.glow, 0.025, 2.9, 0.03, s * 1.45, 1.48, 0.13);
    sign(2.6, 1.7, 0, 1.75, 0.135, 0, (g, w) => { g.strokeStyle = "#ffe2b0"; g.lineWidth = 0.035; g.lineJoin = "round"; g.beginPath(); g.moveTo(w / 2, 0.24); g.quadraticCurveTo(w / 2 - 0.2, 0.1, w / 2 - 0.42, 0.18); g.lineTo(w / 2 - 0.42, 0.52); g.quadraticCurveTo(w / 2 - 0.2, 0.44, w / 2, 0.58); g.quadraticCurveTo(w / 2 + 0.2, 0.44, w / 2 + 0.42, 0.52); g.lineTo(w / 2 + 0.42, 0.18); g.quadraticCurveTo(w / 2 + 0.2, 0.1, w / 2, 0.24); g.lineTo(w / 2, 0.58); g.stroke(); words(g, "Open a book,", w / 2, 0.98, 0.27, "#fff", 600, "center"); words(g, "open a door.", w / 2, 1.32, 0.27, "#fff", 600, "center"); });
    box(mats.oak, 2.7, 0.42, 0.4, 0, 0.21, 0.3); smallPlant(-0.9, 0.42, 0.3, 1.5); smallPlant(0.9, 0.42, 0.3, 1.3); books(-0.4, 0.42, 0.3, 14, true); block(11.6, 0.5, 0, 0.22, true);
  });
  at(-14, 0, -18.75, Math.PI / 2, () => { windows(9.5, 0, 0.95, 3); box(mats.oak, 8.6, 0.8, 0.36, 0, 0.4, 0.28); box(mats.white, 8.64, 0.03, 0.4, 0, 0.815, 0.28); for (let i = 0; i < 6; i++) { box(mats.navy, 1.3, 0.62, 0.02, (i - 2.5) * 1.42, 0.42, 0.465); books((i - 2.5) * 1.42 - 0.58, 0.14, 0.4, 22, true); } block(8.6, 0.42, 0, 0.28); for (const x of [-3.6, -0.4, 3]) smallPlant(x, 0.83, 0.28, 1.5); });
  const study = [];
  for (const x of [-11, -7.2]) {
    box(mats.oak, 1.1, 0.045, 3, x, 0.74, -19); for (const s of [-1, 1]) { for (const e of [-1, 1]) box(mats.black, 0.06, 0.72, 0.06, x + e * 0.47, 0.36, -19 + s * 1.38); box(mats.black, 1, 0.05, 0.06, x, 0.69, -19 + s * 1.38); } shade(1.9, 3.8, x, -19); at(x, 0, -19, 0, () => block(1.1, 3)); rug(3.4, 4.2, x, -19);
    smallPlant(x, 0.762, -19, 1.2); cyl(mats.black, 0.08, 0.09, 0.02, x + 0.1, 0.775, -19.95, 18); cyl(mats.black, 0.008, 0.008, 0.36, x + 0.1, 0.95, -19.95, 6); put(mats.glow, new THREE.SphereGeometry(0.075, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), x + 0.1, 1.12, -19.95); [mats.wine, mats.blue, mats.sand].forEach((m, i) => box(m, 0.2, 0.035, 0.27, x - 0.1, 0.78 + i * 0.036, -18.1, 0, 0.3 * i));
    for (const z of [-19.75, -18.25]) for (const s of [-1, 1]) study.push(chairAt(x + s * 0.72, z, s < 0 ? Math.PI / 2 : -Math.PI / 2)); ringLamp(x, -19, 1.2, 3);
  }
  const nook = curvedSofa(-4.7, -20.6, Math.PI, 1.6, 1.9, 5); cyl(mats.oak, 0.42, 0.42, 0.04, -4.7, 0.4, -20.5, 36); cyl(mats.black, 0.03, 0.18, 0.38, -4.7, 0.2, -20.5); at(-4.7, 0, -20.5, 0, () => block(0.7, 0.7)); smallPlant(-4.75, 0.42, -20.5, 1); pouf(-5.75, -19.75, undefined, [-4.7, -20.5]); pouf(-3.75, -19.6, mats.tub, [-4.7, -20.5]);
  at(-8.1, 0, -14, Math.PI, () => { for (const [x, w] of [[-3.6, 3.2], [4.1, 3]]) { box(mats.oak, w, 0.95, 0.34, x, 0.48, 0.3); for (const y of [0.08, 0.5]) { box(mats.navy, w - 0.1, 0.36, 0.02, x, y + 0.2, 0.46); books(x - w / 2 + 0.08, y, 0.4, Math.floor(w / 0.048), true); } box(mats.white, w + 0.04, 0.03, 0.38, x, 0.965, 0.3); block(w, 0.4, x, 0.3); smallPlant(x + 0.9, 0.98, 0.3, 1.3); smallPlant(x - 1, 0.98, 0.3, 1); } });
  bigPlant(-3, -14.8, 1.1); bigPlant(-13.1, -14.9, 1.2); for (const z of [-17, -21.5]) beam(-14, z, -2.2, z);
  let shelves; { const m = new THREE.Mesh(new THREE.BoxGeometry(11.4, 2.9, 0.4), new THREE.MeshBasicMaterial({ visible: false })); m.position.set(-8.1, 1.45, -23.2); scene.add(m); shelves = m; }
  at(-8.6, 0, -14.3, Math.PI, () => { desks.push({ ...workDesk(false), team: "library" }); block(1.7, 0.85, 0, 0.42); });

  // ---- Department rooms: three desks at the window, and a big board that shows the work as it moves from desk to desk. ----
  const boards = {};
  /** Local space: the door is on the -x side, 8.8 wide and 9.5 deep. "end" is the side wall with the board. */
  const department = (team, side, cz, end, color, props) => at(side * 6.6, 0, cz, side > 0 ? 0 : Math.PI, () => {
    const paint = std(color, 0.95);
    at(4.4, 0, 0, -Math.PI / 2, () => windows(9.5, 0, 1.0, 2.9));
    at(0, 0, end * 4.75, end > 0 ? Math.PI : 0, () => {
      box(paint, 8.6, H, 0.03, 0, H / 2, 0.075); box(mats.black, 3.9, 1.72, 0.05, 0.2, 1.85, 0.11); box(mats.glow, 3.9, 0.02, 0.03, 0.2, 2.78, 0.12);
      const canvas = document.createElement("canvas"); canvas.width = 1140; canvas.height = 480; const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.6), new THREE.MeshBasicMaterial({ map: texture })), p = world(0.2, 0.14); m.position.set(p.x, 1.85, p.z); m.rotation.y = p.ry; scene.add(m); boards[team] = { canvas, texture, mesh: m, color };
      box(mats.oak, 4.4, 0.62, 0.42, 0.2, 0.31, 0.32); box(mats.white, 4.44, 0.03, 0.45, 0.2, 0.635, 0.32); block(4.4, 0.5, 0.2, 0.3); props(paint);
    });
    rug(5.2, 6.6, 1.6, 0);
    for (const z of [-2.75, 0, 2.75]) at(3.5, 0, z, -Math.PI / 2, () => { desks.push({ ...workDesk(false), team }); block(1.7, 0.85, 0, 0.42); });
    roundTable(-1.4, end * 0.9, 0.55); for (const a of [0.4, 2.5, 4.6]) shellChair(-1.4 + Math.sin(a) * 0.95, end * 0.9 + Math.cos(a) * 0.95, a + Math.PI);
    bigPlant(-3.8, end * 4.1, 1.1); bigPlant(3.9, end * -4.2, 1.2); for (const z of [-2, 2]) lamp(1.2, z, 4.4); beam(-4.4, 0, 4.4, 0);
  });
  at(6.6, 0, -23.5, 0, () => solid(8.8, 0)); at(6.6, 0, -33, 0, () => solid(8.8, 0)); at(-6.6, 0, -33, 0, () => solid(8.8, 0));
  department("research", 1, -18.75, -1, "#4f7a66", () => { for (const x of [-3.3, 3.4]) { box(mats.oak, 1.3, 2.6, 0.03, x, 1.3, 0.11); for (const y of [0.05, 0.6, 1.1, 1.6, 2.1, 2.6]) { box(mats.oak, 1.3, 0.035, 0.32, x, y, 0.26); if (y < 2.5) books(x - 0.6, y + 0.02, 0.27, 15 + ((y * 10) % 5 | 0), true); } block(1.3, 0.4, x, 0.25, true); } cyl(mats.black, 0.12, 0.14, 0.03, -1.4, 0.665, 0.32, 20); put(mats.blue, new THREE.SphereGeometry(0.16, 24, 16), -1.4, 0.87, 0.32); smallPlant(1.7, 0.65, 0.32, 1.2); });
  department("document", -1, -28.25, 1, "#3f688f", () => { for (const x of [-3.5, -2.85]) { box(mats.white, 0.58, 1.3, 0.5, x, 0.65, 0.36); for (let i = 0; i < 4; i++) { box(mats.book, 0.52, 0.28, 0.02, x, 0.2 + i * 0.31, 0.615); box(mats.black, 0.16, 0.02, 0.02, x, 0.25 + i * 0.31, 0.63); } } block(1.3, 0.55, -3.18, 0.35); soft(mats.white, 0.75, 0.75, 0.6, 3.3, 0.4, 0.42, 0.04); soft(mats.black, 0.7, 0.12, 0.55, 3.3, 0.85, 0.42, 0.03); box(mats.white, 0.42, 0.015, 0.3, 3.3, 0.93, 0.5); box(mats.glow, 0.16, 0.06, 0.01, 3.48, 0.86, 0.7); block(0.8, 0.65, 3.3, 0.4); for (let i = 0; i < 3; i++) { box(mats.black, 0.34, 0.02, 0.26, -1.2, 0.68 + i * 0.09, 0.32); box(mats.white, 0.28, 0.03 + i * 0.01, 0.22, -1.2, 0.705 + i * 0.09, 0.32); } smallPlant(1.8, 0.65, 0.32, 1.2); });
  department("news", 1, -28.25, -1, "#a65a3c", () => { for (const [i, x] of [-3.5, -2.7].entries()) { cyl(mats.black, 0.27, 0.27, 0.04, x, 2.2, 0.12, 32, Math.PI / 2); cyl(mats.white, 0.245, 0.245, 0.045, x, 2.2, 0.122, 32, Math.PI / 2); box(mats.black, 0.02, 0.15, 0.01, x, 2.27, 0.15); box(mats.black, 0.02, 0.19, 0.01, x + 0.05, 2.17, 0.15, 0, 0, 1.2 + i); } for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) box(k % 2 ? mats.white : mats.book, 0.26, 0.34, 0.012, 2.75 + i * 0.36, 1.05 + k * 0.45, 0.16, -0.12); box(mats.oak, 1.6, 0.03, 0.2, 3.3, 0.85, 0.18); smallPlant(-1.5, 0.65, 0.32, 1.2); box(mats.black, 0.5, 0.32, 0.03, 1.6, 0.85, 0.3, -0.1); });

  // Merge everything
  const merge = (map, target) => { for (const [mat, list] of map) { const m = target(mergeGeometries(list), mat); if (mat === mats.shade) m.renderOrder = 1; if (mat === mats.glass || mat === mats.doorGlass) m.renderOrder = 2; scene.add(m); } };
  // One piece for each area, so everything behind you is skipped.
  const areas = new Map();
  for (const set of parts) for (const [mat, list] of set) for (const g of list) {
    g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3()), key = `${c.x < -2.2 ? 0 : c.x > 2.2 ? 2 : 1} ${c.z > 3 ? 0 : c.z > -4 ? 1 : c.z > -14 ? 2 : c.z > -23.5 ? 3 : 4}`;
    if (!areas.has(key)) areas.set(key, new Map()); const area = areas.get(key); if (!area.has(mat)) area.set(mat, []); area.get(mat).push(g);
  }
  for (const area of areas.values()) merge(area, (g, mat) => { const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; return m; });
  const copies = {};
  for (const kind of Object.keys(kinds)) {
    const list = moving.filter((c) => c.kind === kind); bins = new Map(); kinds[kind](); copies[kind] = [];
    merge(bins, (g, mat) => { const m = new THREE.InstancedMesh(g, mat, list.length); m.frustumCulled = false; copies[kind].push(m); return m; });
    list.forEach((c, i) => { c.i = i; });
  }
  const spot = new THREE.Object3D();
  /** Draw the chairs where they are now. A chair that nobody holds slides back under its table. */
  const moveChairs = (dt) => {
    growTable(dt); const ease = 1 - Math.exp(-dt * 5);
    for (const c of moving) {
      if (c.held > 0) c.held--; else c.o *= Math.exp(-dt * 5); if (c.o < 0.002) c.o = 0;
      // Meeting chairs also move to a new place, and appear or go away, when the table changes.
      let live = false;
      if (c.show !== undefined) { const want = c.off ? 0 : 1; if (c.show !== want) { live = true; c.show = Math.abs(want - c.show) < 0.01 ? want : c.show + (want - c.show) * ease; } if (!c.off && (c.px !== c.x || c.pz !== c.z || c.pr !== c.ry)) { live = true; const near = Math.hypot(c.px - c.x, c.pz - c.z) + Math.abs(c.pr - c.ry) < 0.004; for (const [p, k] of [["px", "x"], ["pz", "z"], ["pr", "ry"]]) c[p] = near ? c[k] : c[p] + (c[k] - c[p]) * ease; } }
      if (c.drawn === c.o && !live) continue; c.drawn = c.o;
      const x = c.px ?? c.x, z = c.pz ?? c.z, ry = c.pr ?? c.ry;
      spot.position.set(x - Math.sin(ry) * c.o, 0, z - Math.cos(ry) * c.o); spot.rotation.y = ry; spot.scale.setScalar(Math.max(0.0001, c.show ?? 1)); spot.updateMatrix(); for (const m of copies[c.kind]) { m.setMatrixAt(c.i, spot.matrix); m.instanceMatrix.needsUpdate = true; }
    }
  };
  moveChairs(0);

  return {
    colliders, doors, desks, writeBoard, showSlide, screens, laptop, assistant, boards, shelves, myShelves, moving, moveChairs, setTable,
    /** Where you stand to present, and the camera that shows you and your slides. */
    stage: { x: 8.75, z: -12.75, ry: -0.3, camera: [7.15, 1.85, -8.9], look: [7.2, 1.5, -13.7], audience: [6.3, 2.6, -7], watch: [7.35, 1.3, -13.7] },
    /** More places where only you sit. */
    extraSeats: [mySeat, { x: -8.45, z: 1.38, ry: Math.PI / 2, front: true, room: "mine" },
      ...[-0.9, 0.2, 1.3].map((z) => ({ x: 12.95, z, ry: Math.PI / 2, up: 0.24, top: 0.81 })), { x: -0.95, z: -31.2, ry: Math.PI / 2 }, { x: 0.95, z: -31.2, ry: -Math.PI / 2 }, { x: -4.1, z: -10.95, ry: Math.PI }, { x: -4.1, z: -12.85, ry: 0 }, { x: -5.05, z: -11.9, ry: Math.PI / 2 }, ...stools],
    /** Every place for the team. Places without a chair are for standing. */
    seats: {
      desk: desks, meeting, mine, rest, study: [...study, ...nook],
      stage: [{ x: 8.75, z: -12.75, ry: -0.3 }], pa: [assistant],
      read, brew: [{ x: 11.3, z: -2.95, ry: Math.PI }], view: [{ x: 0.75, z: 0.75, ry: Math.PI / 2 }, { x: 0.75, z: -1.65, ry: Math.PI / 2 }],
    },
    /** Where you stand and look when you use a room button. */
    spots: Object.assign(spots, { entrance: [0, 12.6, 0], office: [-5.9, -5.7, 0.75], rest: [3.6, 3.9, -0.95], mine: [-5, -1.1, 2.95], library: [-6, -17, 1.0], research: [5.4, -17.2, -0.95], document: [-5.4, -27.2, 0.95], news: [5.4, -27.2, -0.95] }),
  };
}
