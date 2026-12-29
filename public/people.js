// The office employees: human bodies built from simple shapes, with joints that
// walk, sit, type, listen and talk.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
const sphere = (r) => new THREE.SphereGeometry(r, 18, 14);
const capsule = (r, l) => new THREE.CapsuleGeometry(r, l, 5, 12);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

/** Merge colored shapes into one mesh, so each body part is a single draw call. */
function part(shapes) {
  const list = shapes.map(([geo, color, pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0]]) => {
    const g = geo.toNonIndexed(), c = new THREE.Color(color), n = g.attributes.position.count, colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.deleteAttribute("uv");
    return g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale)));
  });
  return new THREE.Mesh(mergeGeometries(list), material);
}
const joint = (parent, x, y, z, mesh) => { const g = new THREE.Group(); g.position.set(x, y, z); if (mesh) g.add(mesh); parent.add(g); return g; };

const shirt = "#ece8e0", navy = "#3d4b64", strap = "#2c4270", shoe = "#f4f2ee", dark = "#262a33";
// One uniform for the whole team. Hair, skin and glasses tell people apart.
const looks = [
  { skin: "#f2c7a6", hair: "#2b211e", style: "bun", glasses: true, female: true },
  { skin: "#efc3a0", hair: "#1d1c20", style: "messy", glasses: true, female: false },
  { skin: "#c98d66", hair: "#3a221a", style: "long", glasses: false, female: true },
  { skin: "#f4d0b4", hair: "#a9703a", style: "bob", glasses: true, female: true },
  { skin: "#8f5d40", hair: "#17120f", style: "crop", glasses: false, female: false },
  // You, the manager: a blazer and long wavy hair.
  { skin: "#f0c6a8", hair: "#2a1c18", style: "wavy", glasses: false, female: true, blazer: "#33415c" },
];
export const YOU = 5;
// Points must run bottom to top, otherwise the surface is inside out.
const lathe = (points) => new THREE.LatheGeometry((points[0][1] > points.at(-1)[1] ? [...points].reverse() : points).map(([r, y]) => new THREE.Vector2(r, y)), 22);
/** A thin rod from one point to another, for straps and glasses. */
function rod(color, r, a, b) {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), dir = to.clone().sub(from), g = new THREE.CylinderGeometry(r, r, dir.length(), 6);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  return [g, color, from.add(to).multiplyScalar(0.5).toArray()];
}
/** A sphere shaped into a face: rounder on top, narrowing to a soft chin. */
function faceShape() {
  const r = 0.118, g = new THREE.SphereGeometry(r, 36, 28), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), t = Math.max(0, -y / r); p.setXYZ(i, p.getX(i) * (1 - 0.36 * t ** 1.7), y * 1.12, p.getZ(i) * (1 - 0.12 * t * t)); }
  g.computeVertexNormals(); return g;
}
/** One soft lock of hair. */
const lock = (color, pos, len, wide, rot) => [sphere(1), color, pos, [wide, len, wide * 0.55], rot];

export class Person {
  constructor(look, name) {
    const L = (this.look = looks[look] ?? looks[0]), F = L.female, hair = L.hair, top = L.blazer ?? shirt;
    this.root = new THREE.Group();
    this.hips = joint(this.root, 0, 0.93, 0, part([
      [lathe([[0.001, -0.11], [0.105, -0.1], [F ? 0.143 : 0.133, -0.055], [F ? 0.143 : 0.132, -0.01], [F ? 0.132 : 0.128, 0.05], [F ? 0.112 : 0.124, 0.12], [0.001, 0.121]]), navy, [0, 0, 0], [1, 1, 0.76]],
      [new THREE.CylinderGeometry(F ? 0.115 : 0.127, F ? 0.117 : 0.128, 0.03, 24), F ? strap : dark, [0, 0.105, 0], [1, 1, 0.77]], [box(0.03, 0.026, 0.01), "#9aa0a8", [0, 0.105, F ? 0.09 : 0.098]],
    ]));
    const bust = F ? 0.142 : 0.152, front = (y) => (y > 0.3 ? 0.098 : 0.1);
    this.torso = joint(this.hips, 0, 0.11, 0, part([
      [lathe([[0.001, -0.005], [F ? 0.114 : 0.126, 0], [F ? 0.118 : 0.132, 0.08], [bust, 0.22], [bust + 0.004, 0.31], [0.125, 0.385], [0.07, 0.425], [0.001, 0.43]]), top, [0, 0, 0], [1, 1, 0.68]],
      ...(L.blazer ? [[box(0.085, 0.2, 0.02), shirt, [0, 0.315, 0.09], [1, 1, 1], [-0.12, 0, 0]], ...[-1, 1].map((s) => [box(0.035, 0.2, 0.014), "#283449", [s * 0.05, 0.315, 0.1], [1, 1, 1], [-0.12, 0, s * -0.22]])] : []),
      [capsule(0.054, F ? 0.2 : 0.25), top, [0, 0.345, -0.005], [1, 1, 0.95], [0, 0, Math.PI / 2]],
      [new THREE.CylinderGeometry(0.044, 0.05, 0.13, 16), L.skin, [0, 0.45, 0]],
      ...[-1, 1].flatMap((s) => [
        [box(0.062, 0.05, 0.012), shirt, [s * 0.036, 0.418, 0.062], [1, 1, 1], [-0.55, s * 0.35, s * -0.5]],
        rod(strap, 0.0065, [s * 0.062, 0.415, 0.035], [s * 0.045, 0.33, front(0.33) + (F ? 0.012 : 0)]), rod(strap, 0.0065, [s * 0.045, 0.33, front(0.33) + (F ? 0.012 : 0)], [0, 0.17, 0.108]),
      ]),
      ...(F ? [] : [[box(0.026, 0.026, 0.016), navy, [0, 0.392, 0.082]], [box(0.034, 0.23, 0.008), navy, [0, 0.268, 0.1], [1, 1, 1], [-0.06, 0, 0]]]),
      [box(0.062, 0.085, 0.008), strap, [0, 0.12, 0.103]], [box(0.05, 0.062, 0.009), "#f7f7f5", [0, 0.115, 0.104]], [sphere(0.011), L.skin, [0, 0.125, 0.109], [1, 1.1, 0.2]], [box(0.034, 0.006, 0.01), "#8d97a5", [0, 0.098, 0.105]],
      ...[0.25, 0.31, 0.37].map((y) => [sphere(0.005), "#cfc9be", [0, y, 0.106 + (F && y < 0.3 ? 0.006 : 0) - (y > 0.35 ? 0.018 : 0)], [1, 1, 0.5]]),
    ]));

    // ---- Head ----
    const H = [[faceShape(), L.skin, [0, 0.125, 0]], [sphere(0.0105), L.skin, [0, 0.093, 0.117], [0.9, 0.85, 1]]];
    for (const s of [-1, 1]) H.push(
      [sphere(0.026), L.skin, [s * 0.113, 0.115, -0.004], [0.45, 1.15, 0.8]],
      [sphere(0.0245), "#fdfdfd", [s * 0.043, 0.123, 0.0995], [1, 1.1, 0.5]], [sphere(0.0172), "#6b4328", [s * 0.0425, 0.122, 0.108], [1, 1.08, 0.3]], [sphere(0.0105), "#15100d", [s * 0.0425, 0.122, 0.1107], [1, 1.08, 0.3]], [sphere(0.0046), "#ffffff", [s * 0.0425 + 0.006, 0.13, 0.1133], [1, 1, 0.4]],
      [sphere(0.026), "#1d1614", [s * 0.0435, 0.1455, 0.0995], [1.06, F ? 0.17 : 0.12, 0.52], [0, 0, s * -0.08]],
    );
    if (L.glasses) {
      const metal = F ? "#6b4b34" : "#23252b";
      for (const s of [-1, 1]) H.push([new THREE.TorusGeometry(F ? 0.0365 : 0.0355, 0.0022, 6, F ? 28 : 28), metal, [s * 0.0445, 0.121, 0.121], F ? [1, 1, 1] : [1.08, 0.82, 1]], rod(metal, 0.0019, [s * 0.081, 0.125, 0.119], [s * 0.114, 0.125, 0.012]));
      H.push(rod(metal, 0.0021, [-0.009, 0.125, 0.122], [0.009, 0.125, 0.122]));
    }
    // Hair: a cap set back from the face, then soft locks on top.
    H.push([sphere(0.124), hair, [0, 0.143, -0.028], [1.02, 1.1, 1.02]]);
    let seed = 11 + look * 17; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    if (F) {
      for (const s of [-1, 1]) H.push(lock(hair, [s * 0.052, 0.222, 0.066], 0.07, 0.034, [0.55, 0, s * 0.95]), lock(hair, [s * 0.098, 0.172, 0.044], 0.062, 0.026, [0.2, s * 0.9, s * 0.22]), lock(hair, [s * 0.03, 0.247, 0.03], 0.075, 0.04, [1, 0, s * 0.5]));
      H.push(lock(hair, [-0.03, 0.212, 0.09], 0.04, 0.015, [0.35, 0, -0.75]));
    }
    if (L.style === "bun") {
      H.push([sphere(0.06), hair, [0, 0.29, -0.062], [1, 0.92, 0.95]], lock(hair, [0.03, 0.315, -0.045], 0.045, 0.02, [0, 0, 1]), lock(hair, [-0.035, 0.28, -0.03], 0.04, 0.02, [0, 0, -0.7]));
      for (const s of [-1, 1]) H.push(lock(hair, [s * 0.112, 0.075, 0.034], 0.062, 0.0085, [0.1, 0, s * 0.1]), lock(hair, [s * 0.05, 0.02, -0.085], 0.045, 0.012, [0.2, 0, s * 0.2]));
    }
    if (L.style === "long") { H.push([capsule(0.07, 0.19), hair, [0, -0.005, -0.088], [1.5, 1, 0.62]]); for (const s of [-1, 1]) H.push(lock(hair, [s * 0.108, 0.02, 0.012], 0.14, 0.026, [0, 0, s * 0.02])); }
    if (L.style === "wavy") {
      H.push([capsule(0.072, 0.17), hair, [0, 0.005, -0.086], [1.5, 1, 0.66]]);
      for (let i = 0; i < 16; i++) { const a = Math.PI + (i / 15) * Math.PI, low = i % 2; H.push(lock(hair, [Math.cos(a) * 0.115, (low ? -0.075 : 0.0) + rnd() * 0.02, Math.sin(a) * 0.075 - 0.025], 0.085, 0.031, [0, 0, (rnd() - 0.5) * 0.5])); }
      for (const s of [-1, 1]) H.push(lock(hair, [s * 0.112, 0.045, 0.022], 0.1, 0.022, [0, 0, s * 0.12]), lock(hair, [s * 0.112, -0.055, 0.035], 0.06, 0.02, [0, 0, s * -0.25]));
    }
    if (L.style === "bob") { H.push([capsule(0.075, 0.06), hair, [0, 0.055, -0.07], [1.45, 1, 0.75]]); for (const s of [-1, 1]) H.push(lock(hair, [s * 0.112, 0.07, 0.015], 0.085, 0.03, [0, 0, s * -0.06])); }
    if (L.style === "messy") {
      for (let i = 0; i < 26; i++) { const a = rnd() * 6.283, up = 0.35 + rnd() * 0.95, x = Math.cos(a) * Math.cos(up) * 0.115, z = Math.sin(a) * Math.cos(up) * 0.115 - 0.026; if (z > 0.05 && up < 0.8) continue; H.push([sphere(1), hair, [x * 1.02, 0.146 + Math.sin(up) * 0.122, z], [0.036 + rnd() * 0.012, 0.024 + rnd() * 0.008, 0.04], [rnd() - 0.5, rnd() * 3, -x * 5 + (rnd() - 0.5) * 0.8]]); }
      [[-0.085, 0.193, 0.062, 0.5], [-0.056, 0.206, 0.083, 0.35], [-0.022, 0.21, 0.096, 0.55], [0.016, 0.213, 0.096, -0.35], [0.05, 0.207, 0.085, -0.5], [0.084, 0.192, 0.06, -0.3]].forEach(([x, y, z, t]) => H.push(lock(hair, [x, y, z], 0.038, 0.024, [0.45, 0, t * 1.5])));
      for (const s of [-1, 1]) H.push(lock(hair, [s * 0.113, 0.145, 0.015], 0.045, 0.018, [0, 0, 0]));
    }
    if (L.style === "crop") { H.push([sphere(0.112), hair, [0, 0.213, -0.008], [0.98, 0.68, 0.98]]); H.push([sphere(0.07), hair, [0, 0.03, 0.03], [1.03, 0.62, 0.9]]); }
    this.head = joint(this.torso, 0, 0.47, 0, part(H)); this.head.scale.setScalar(1.08);
    this.lids = part([-1, 1].map((s) => [sphere(0.0262), L.skin, [s * 0.043, 0.123, 0.1], [1, 1.1, 0.56]])); this.head.add(this.lids);
    this.brows = [-1, 1].map((s) => { const j = joint(this.head, s * 0.043, 0.176, 0.1045, part([[capsule(0.0042, 0.03), hair, [0, 0, 0], [1, 1, 0.7], [0, 0, Math.PI / 2]]])); return { s, j }; });
    const lip = L.skin === "#8f5d40" ? "#6d3a30" : "#b0574c";
    this.smile = part([[new THREE.TorusGeometry(0.021, 0.0028, 6, 14, Math.PI * 0.8), lip, [0, 0.017, 0], [1, 1, 1], [0, 0, Math.PI * 1.1]]]); this.smile.position.set(0, 0.062, 0.1045); this.head.add(this.smile);
    this.mouth = part([[sphere(0.017), "#5d211f", [0, 0, 0], [1.15, 0.85, 0.35]], [sphere(0.012), "#f5efea", [0, 0.0085, 0.0012], [1.1, 0.3, 0.42]]]); this.mouth.position.set(0, 0.056, 0.1025); this.head.add(this.mouth);
    // The big smile when you appreciate them: an open laugh, rosy cheeks and a floating heart.
    this.grin = part([[new THREE.CylinderGeometry(0.031, 0.031, 0.006, 24, 1, false, Math.PI / 2, Math.PI), "#6b2422", [0, 0, 0], [1, 1, 0.86], [-Math.PI / 2, 0, 0]], [box(0.046, 0.0075, 0.004), "#ffffff", [0, -0.0045, 0.0035]],
      ...[-1, 1].map((s) => [sphere(0.015), L.skin === "#8f5d40" ? "#a85a45" : "#ee9f8c", [s * 0.056, 0.022, -0.0215], [1.1, 0.7, 0.3], [0, s * 0.6, 0]])]);
    this.grin.position.set(0, 0.07, 0.107); this.head.add(this.grin); this.joy = 0;
    const heart = new THREE.Shape(); heart.moveTo(0, -0.05); heart.bezierCurveTo(-0.09, 0.01, -0.045, 0.075, 0, 0.032); heart.bezierCurveTo(0.045, 0.075, 0.09, 0.01, 0, -0.05);
    this.heart = new THREE.Mesh(new THREE.ShapeGeometry(heart), new THREE.MeshBasicMaterial({ color: "#e0526b", side: THREE.DoubleSide, transparent: true })); this.heart.visible = false; this.root.add(this.heart);

    // ---- Arms with rolled-up sleeves, legs with wide or straight trousers ----
    this.arms = [-1, 1].map((s) => {
      const upper = joint(this.torso, s * (F ? 0.152 : 0.175), 0.343, 0, part([[capsule(0.043, 0.19), top, [0, -0.115, 0], [1, 1, 1]]]));
      const hand = [[capsule(0.031, 0.16), L.skin, [0, -0.115, 0]], [new THREE.CylinderGeometry(0.047, 0.046, 0.045, 16), top, [0, -0.035, 0]], [sphere(0.047), top, [0, -0.005, 0]],
        [sphere(0.034), L.skin, [0, -0.235, 0.002], [0.62, 1.05, 0.95]], [capsule(0.012, 0.028), L.skin, [0, -0.232, 0.032], [1, 1, 1], [0.6, 0, 0]], ...[-1.5, -0.5, 0.5, 1.5].map((f) => [capsule(0.0088, 0.04), L.skin, [0, -0.278, f * 0.0155], [1, 1, 1], [0.12, 0, 0]])];
      if (!F && s > 0) hand.push([new THREE.CylinderGeometry(0.0335, 0.0335, 0.02, 16), dark, [0, -0.185, 0]], [new THREE.CylinderGeometry(0.017, 0.017, 0.012, 16), "#9aa0a8", [0.032, -0.185, 0], [1, 1, 1], [0, 0, Math.PI / 2]]);
      return { s, upper, lower: joint(upper, 0, -0.255, 0, part(hand)) };
    });
    this.cup = part([[new THREE.CylinderGeometry(0.036, 0.027, 0.105, 18), "#f3efe8"], [new THREE.CylinderGeometry(0.0355, 0.0305, 0.05, 18), "#c9a67d", [0, 0, 0], [1.02, 1, 1.02]], [new THREE.CylinderGeometry(0.034, 0.038, 0.016, 18), dark, [0, 0.058, 0]]]);
    this.cup.position.set(-0.045, -0.262, 0.012); this.cup.rotation.x = 1.75; this.arms[1].lower.add(this.cup);
    this.legs = [-1, 1].map((s) => {
      const upper = joint(this.hips, s * 0.071, -0.04, 0, part([[lathe([[0.001, 0.05], [0.05, 0.04], [0.07, 0.01], [0.077, -0.05], [F ? 0.076 : 0.07, -0.2], [F ? 0.077 : 0.066, -0.41], [F ? 0.066 : 0.056, -0.447], [F ? 0.04 : 0.035, -0.474], [0.001, -0.485]]), navy]]));
      const lower = joint(upper, 0, -0.41, 0, part([
        [lathe([[0.001, 0.06], [0.04, 0.05], [F ? 0.066 : 0.055, 0.02], [F ? 0.0765 : 0.0655, -0.03], [F ? 0.083 : 0.064, -0.2], [F ? 0.094 : 0.065, -0.41], [F ? 0.086 : 0.058, -0.412], [0.001, -0.4]]), navy],
        [capsule(0.043, 0.13), shoe, [0, -0.425, 0.048], [1.02, 1, 0.92], [Math.PI / 2, 0, 0]], [box(0.074, 0.02, 0.165), "#dedbd5", [0, -0.464, 0.043]],
      ]));
      return { s, upper, lower };
    });
    // Easy-to-click invisible body
    this.target = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 1.8, 8), new THREE.MeshBasicMaterial({ visible: false })); this.target.position.y = 0.9; this.root.add(this.target);
    this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); this.tag.scale.set(0.68, 0.17, 1); this.root.add(this.tag);
    this.setTag(name, "");
    this.pose = "stand"; this.mood = "neutral"; this.talking = false; this.path = []; this.t = Math.random() * 10; this.nextBlink = 2; this.lookAt = null;
  }
  setTag(name, status) {
    const key = `${name}|${status}`;
    if (this.tagKey === key) return;
    this.tagKey = key;
    const c = document.createElement("canvas"); c.width = 512; c.height = 128;
    const g = c.getContext("2d"); g.fillStyle = "rgba(28,43,51,.82)"; g.beginPath(); g.roundRect(56, 8, 400, 112, 18); g.fill();
    g.textAlign = "center"; g.fillStyle = "#fff"; g.font = "600 44px 'Noto Sans', sans-serif"; g.fillText(name, 256, status ? 56 : 80);
    g.fillStyle = "#bfe0ec"; g.font = "30px 'Noto Sans', sans-serif"; g.fillText(status, 256, 100, 380);
    this.tag.material.map?.dispose(); this.tag.material.map = new THREE.CanvasTexture(c); this.tag.material.map.colorSpace = THREE.SRGBColorSpace; this.tag.material.needsUpdate = true;
  }
  walk(points, then) { this.path = points.map(([x, z]) => new THREE.Vector3(x, 0, z)); this.then = then; this.pose = "walk"; }
  get walking() { return this.path.length > 0; }

  update(dt) {
    this.t += dt;
    const t = this.t, p = this.root.position;
    if (this.path.length) {
      const to = this.path[0], dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz), step = (this.speed ?? 1.45) * dt;
      if (d <= step) { p.copy(to); this.path.shift(); if (!this.path.length) this.then?.(); }
      else { p.x += (dx / d) * step; p.z += (dz / d) * step; this.face = Math.atan2(dx, dz); }
    }
    if (this.face !== undefined) { const diff = Math.atan2(Math.sin(this.face - this.root.rotation.y), Math.cos(this.face - this.root.rotation.y)); this.root.rotation.y += diff * Math.min(1, dt * 9); }

    // Target joint angles for the current pose, eased so movement stays soft.
    const ease = Math.min(1, dt * 8), to = (o, axis, v) => { o.rotation[axis] += (v - o.rotation[axis]) * ease; };
    const sit = this.pose !== "stand" && this.pose !== "walk", walk = this.pose === "walk", s = Math.sin(t * 7.2);
    this.hips.position.y += ((sit ? 0.565 : 0.93 + (walk ? Math.abs(Math.cos(t * 7.2)) * 0.018 : 0)) - this.hips.position.y) * ease;
    to(this.torso, "x", this.pose === "type" ? 0.07 : sit ? -0.04 : 0.015 + Math.sin(t * 1.5) * 0.008);
    const lounge = this.pose === "coffee"; // legs crossed on the sofa
    for (const l of this.legs) { const over = lounge && l.s > 0; to(l.upper, "z", over ? -0.36 : 0); to(l.upper, "x", over ? -1.74 : sit ? -1.5 : walk ? s * l.s * 0.46 : 0); to(l.lower, "x", over ? 1.3 : sit ? 1.5 : walk ? Math.max(0, -Math.cos(t * 7.2) * l.s) * 0.75 : 0); }
    for (const a of this.arms) {
      let inward = 0, up = Math.sin(t * 1.5) * 0.02, low = -0.15, out = a.s * 0.08;
      if (this.handUp && a.s > 0 && !walk && !this.talking) { up = -2.75; low = -0.2; out = 0.1; }
      else if (this.joy > 0 && !walk && !this.talking) { up = -0.75; low = -1.95; out = 0; inward = a.s * -0.55; } // hands to the heart
      else if (walk) { up = -s * a.s * 0.42; low = -0.35; }
      else if (this.pose === "type") { up = -0.62; low = -1.12 + Math.sin(t * 15 + a.s * 2) * 0.045; }
      else if (this.talking) { up = -0.35 + Math.sin(t * 2.3 + a.s) * 0.16; low = -1.05 + Math.sin(t * 3.1 + a.s * 2) * 0.24; out = a.s * 0.16; }
      else if (a.s > 0 && (this.mood === "thinking" || (this.pose === "sit" && Math.sin(t * 0.17) > 0.75))) { up = -0.6; low = -2.5; out = 0; inward = -0.45; }
      else if (this.pose === "coffee" && a.s > 0) { const sip = Math.max(0, Math.sin(t * 0.45) - 0.8) * 5; up = -0.4 - sip * 0.42; low = -1.25 - sip * 0.72; out = 0.05 - sip * 0.2; }
      else if (sit) { up = -0.42; low = -0.78; }
      to(a.upper, "x", up); to(a.upper, "z", out); to(a.lower, "x", low); to(a.lower, "z", inward);
    }
    let yaw = Math.sin(t * 0.5) * 0.07, nod = this.pose === "type" ? 0.1 : 0;
    if (this.lookAt && !walk) { const want = Math.atan2(this.lookAt.x - p.x, this.lookAt.z - p.z) - this.root.rotation.y; yaw = Math.max(-1.15, Math.min(1.15, Math.atan2(Math.sin(want), Math.cos(want)))); nod = sit ? -0.12 : 0; }
    if (this.talking) nod += Math.sin(t * 4) * 0.035;
    to(this.head, "y", yaw); to(this.head, "x", nod);
    this.cup.visible = this.pose === "coffee";
    // Expressions: neutral, happy, thinking and worried.
    const open = this.talking ? Math.abs(Math.sin(t * 9) + Math.sin(t * 6.1)) * 0.5 : 0, mood = this.mood;
    this.mouth.visible = open > 0.18; this.smile.visible = !this.mouth.visible; this.mouth.scale.y = Math.max(0.2, open * 1.15);
    this.smile.scale.set(mood === "happy" ? 1.2 : 0.95, mood === "worried" ? -0.8 : mood === "thinking" ? 0.25 : 1, 1); this.smile.position.y = mood === "worried" ? 0.049 : 0.062;
    for (const { s: side, j } of this.brows) { to(j, "z", side * (mood === "worried" ? -0.32 : mood === "thinking" && side > 0 ? 0.2 : -0.06)); const y = mood === "happy" ? 0.183 : mood === "thinking" && side > 0 ? 0.188 : 0.177; j.position.y += (y - j.position.y) * ease; }
    this.joy = Math.max(0, this.joy - dt);
    const glad = this.joy > 0; this.grin.visible = glad;
    if (glad) { this.smile.visible = this.mouth.visible = false; this.grin.scale.y = this.talking ? 0.7 + open * 0.6 : 1; for (const { j } of this.brows) j.position.y += (0.186 - j.position.y) * ease; }
    this.heart.visible = glad && this.joy > 2;
    if (this.heart.visible) { const k = 1 - (this.joy - 2) / 4; this.heart.position.set(0.2 + Math.sin(t * 2.4) * 0.03, this.hips.position.y + 0.72 + k * 0.32, 0.05); this.heart.rotation.y = this.lookAt ? Math.atan2(this.lookAt.x - p.x, this.lookAt.z - p.z) - this.root.rotation.y : 0; this.heart.material.opacity = Math.min(1, (1 - k) * 3); }
    if (t > this.nextBlink) this.nextBlink = t + 2 + Math.random() * 3.5;
    this.lids.visible = this.nextBlink - t < 0.12;
    this.tag.position.y = this.hips.position.y + 1.05;
  }
  dispose() { this.root.removeFromParent(); this.root.traverse((o) => { o.geometry?.dispose(); }); this.tag.material.map?.dispose(); }
}
