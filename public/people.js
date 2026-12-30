// The office employees: human bodies built from simple shapes, with joints that
// walk, sit, type, listen and talk.
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
const sphere = (r) => new THREE.SphereGeometry(r, 18, 14);
const capsule = (r, l) => new THREE.CapsuleGeometry(r, l, 5, 12);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

/** Merge colored shapes into one mesh, so each body part is a single draw call. */
function part(shapes) {
  const list = shapes.map(([geo, color, pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0]]) => {
    const g = geo.index ? geo.clone() : mergeVertices(geo), c = new THREE.Color(color), n = g.attributes.position.count, colors = new Float32Array(n * 3);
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
  // Your assistant: a teal blazer.
  { skin: "#e8b48f", hair: "#5b2f1c", style: "bob", glasses: false, female: true, blazer: "#1f7f7a" },
  // Documents: blue shirts.
  { skin: "#f1c9aa", hair: "#8a5a33", style: "messy", glasses: false, female: false, top: "#c9dbea" },
  { skin: "#d9a27c", hair: "#1f1816", style: "bun", glasses: false, female: true, top: "#c9dbea" },
  { skin: "#7a4b32", hair: "#120e0c", style: "crop", glasses: true, female: false, top: "#c9dbea" },
  // Research: green shirts.
  { skin: "#f5d6bd", hair: "#c08a4a", style: "wavy", glasses: true, female: true, top: "#cfe3d3" },
  { skin: "#e6b592", hair: "#4a2c1a", style: "crop", glasses: true, female: false, top: "#cfe3d3" },
  { skin: "#8a583c", hair: "#1a1310", style: "bun", glasses: true, female: true, top: "#cfe3d3" },
  // Newsroom: warm orange shirts.
  { skin: "#c48a62", hair: "#17130f", style: "messy", glasses: false, female: false, top: "#f0d8be" },
  { skin: "#f3cdb0", hair: "#7c2f1d", style: "long", glasses: true, female: true, top: "#f0d8be" },
  { skin: "#efc6a4", hair: "#b98a50", style: "messy", glasses: true, female: false, top: "#f0d8be" },
  // Library: a soft purple shirt.
  { skin: "#eec3a3", hair: "#8d8a88", style: "bun", glasses: true, female: true, top: "#dccfe6" },
];
export const LOOKS = looks.length;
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
/** How far forward the face is at this point of the head. */
function faceZ(x, y) {
  const r = 0.118, h = (y - 0.125) / 1.12, t = Math.max(0, -h / r), w = x / (1 - 0.36 * t ** 1.7);
  return (1 - 0.12 * t * t) * Math.sqrt(Math.max(0, r * r - h * h - w * w));
}
/** Wrap a flat mouth around the face, so it lies on the skin from every side. */
function onFace(head, y, shapes) {
  const mesh = part(shapes), p = mesh.geometry.attributes.position, z0 = faceZ(0, y);
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + faceZ(p.getX(i), y) - z0);
  mesh.geometry.computeVertexNormals();
  const j = joint(head, 0, y, z0); j.rotation.x = Math.atan2(faceZ(0, y + 0.01) - faceZ(0, y - 0.01), 0.02); j.add(mesh);
  return mesh;
}
/** One soft lock of hair. */
const lock = (color, pos, len, wide, rot) => [sphere(1), color, pos, [wide, len, wide * 0.55], rot];

/** A normal piece of a walk: not pulling a chair, reaching or sitting down. */
export const plain = (q) => !q.act && !q.chair && !q.keep && q.ry === undefined && !q.pose;
export class Person {
  constructor(look, name) {
    const L = (this.look = looks[look] ?? looks[0]), F = L.female, hair = L.hair, top = L.blazer ?? L.top ?? shirt;
    const deep = ["#8f5d40", "#7a4b32", "#8a583c"].includes(L.skin);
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
    const lip = deep ? "#6d3a30" : "#b0574c";
    this.smile = onFace(this.head, 0.06, [[new THREE.TorusGeometry(0.021, 0.0028, 6, 18, Math.PI * 0.8), lip, [0, 0.017, 0.0008], [1, 1, 0.7], [0, 0, Math.PI * 1.1]]]);
    this.mouth = onFace(this.head, 0.056, [[sphere(0.017), "#5d211f", [0, 0, 0], [1.15, 0.85, 0.11]], [sphere(0.012), "#f5efea", [0, 0.0075, 0.0009], [1.1, 0.3, 0.12]]]);
    // The big smile when you appreciate them: an open laugh, rosy cheeks and a floating heart.
    this.grin = onFace(this.head, 0.062, [[new THREE.RingGeometry(0.0004, 0.029, 28, 8, Math.PI, Math.PI), "#6b2422", [0, 0.01, 0.0018], [1, 0.9, 1]], [new THREE.PlaneGeometry(0.046, 0.0075, 14, 1), "#ffffff", [0, 0.0055, 0.0026]]]);
    this.blush = part([-1, 1].map((s) => [sphere(0.015), deep ? "#a85a45" : "#ee9f8c", [s * 0.064, 0.09, faceZ(0.064, 0.09)], [1.05, 0.7, 0.14], [0.2, s * 0.68, 0]])); this.head.add(this.blush);
    this.joy = 0;
    const heart = new THREE.Shape(); heart.moveTo(0, -0.05); heart.bezierCurveTo(-0.09, 0.01, -0.045, 0.075, 0, 0.032); heart.bezierCurveTo(0.045, 0.075, 0.09, 0.01, 0, -0.05);
    this.heart = new THREE.Mesh(new THREE.ShapeGeometry(heart), new THREE.MeshBasicMaterial({ color: "#e0526b", side: THREE.DoubleSide, transparent: true })); this.heart.visible = false; this.root.add(this.heart);

    // ---- Arms with rolled-up sleeves, legs with wide or straight trousers ----
    this.arms = [-1, 1].map((s) => {
      const upper = joint(this.torso, s * (F ? 0.152 : 0.175), 0.343, 0, part([[capsule(0.043, 0.19), top, [0, -0.115, 0], [1, 1, 1]]]));
      const fore = [[capsule(0.031, 0.14), L.skin, [0, -0.105, 0]], [new THREE.CylinderGeometry(0.047, 0.046, 0.045, 16), top, [0, -0.035, 0]], [sphere(0.047), top, [0, -0.005, 0]]];
      if (!F && s > 0) fore.push([new THREE.CylinderGeometry(0.0335, 0.0335, 0.02, 16), dark, [0, -0.175, 0]], [new THREE.CylinderGeometry(0.017, 0.017, 0.012, 16), "#9aa0a8", [0.032, -0.175, 0], [1, 1, 1], [0, 0, Math.PI / 2]]);
      const lower = joint(upper, 0, -0.255, 0, part(fore));
      // The wrist and the knuckles bend, so a hand can rest on a table or hold a cup. The palm faces the body.
      const hand = joint(lower, 0, -0.2, 0, part([[sphere(0.034), L.skin, [0, -0.034, 0.002], [0.6, 1.05, 0.95]], [capsule(0.0115, 0.026), L.skin, [-s * 0.006, -0.03, 0.033], [1, 1, 1], [0.55, 0, 0]]]));
      const [fingers, others] = [[-1.5, 0.5], [-0.5, 1.5]].map((set) => joint(hand, 0, -0.06, 0, part(set.flatMap((f) => { const l = 0.024 - Math.abs(f - 0.5) * 0.003; return [[capsule(0.0086, l), L.skin, [0, -0.014, f * 0.0155]], [capsule(0.008, l - 0.004), L.skin, [-s * 0.0085, -0.014 - l * 1.25, f * 0.0152], [1, 1, 1], [0, 0, -s * 0.5]]]; })))); // two sets, so they can press keys in turn
      return { s, upper, lower, hand, fingers, others };
    });
    this.cup = part([[new THREE.CylinderGeometry(0.036, 0.027, 0.105, 18), "#f3efe8"], [new THREE.CylinderGeometry(0.0355, 0.0305, 0.05, 18), "#c9a67d", [0, 0, 0], [1.02, 1, 1.02]], [new THREE.CylinderGeometry(0.034, 0.038, 0.016, 18), dark, [0, 0.058, 0]]]);
    this.cup.position.set(-0.052, -0.045, 0.008); this.cup.rotation.x = Math.PI / 2; this.arms[1].hand.add(this.cup);
    // A book, held in front of the chest. Its two halves open like a real one.
    this.book = joint(this.root, 0, 0, 0); this.book.visible = false;
    const cover = ["#7a3b34", "#2f5d73", "#6b5a2e", "#4d6b45", "#8a5a2b", "#33415c"][look] ?? "#2f5d73";
    this.covers = [-1, 1].map((s) => joint(this.book, 0, 0, 0, part([[box(0.135, 0.19, 0.006), cover, [s * 0.0675, 0, -0.012]], [box(0.127, 0.18, 0.016), "#f4efe3", [s * 0.065, 0, 0]], ...[0, 1, 2, 3, 4, 5, 6].map((i) => [box(i === 6 ? 0.05 : 0.095, 0.0035, 0.001), "#a59d8d", [s * 0.066 - (i === 6 ? 0.022 : 0), 0.066 - i * 0.02, 0.0086]])])));
    this.page = joint(this.book, 0, 0, 0.01, part([[box(0.125, 0.178, 0.0008), "#fbf7ec", [0.0635, 0, 0]]]));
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
    this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); this.tag.scale.set(0.88, 0.3025, 1); this.root.add(this.tag);
    this.setTag(name, "");
    this.opened = 0; this.carry = this.reach = null; this.reading = false; this.pose = "stand"; this.mood = "neutral"; this.talking = false; this.path = []; this.t = Math.random() * 10; this.nextBlink = 2; this.lookAt = null;
  }
  /** The name box: the colour shows the team, and a gold border shows the leader. */
  setTag(name, status, { color = "#1c2b33", level = "", leader = false } = {}) {
    const key = `${name}|${status}|${color}|${level}`;
    if (this.tagKey === key) return;
    this.tagKey = key;
    const c = document.createElement("canvas"); c.width = 512; c.height = 176;
    const g = c.getContext("2d"); g.fillStyle = color; g.beginPath(); g.roundRect(48, 12, 416, 152, 26); g.fill();
    if (leader) { g.strokeStyle = "#ffc93c"; g.lineWidth = 13; g.stroke(); }
    g.textAlign = "center"; g.fillStyle = "#fff"; g.font = "600 44px 'Noto Sans', sans-serif"; g.fillText(name, 256, level ? 60 : 82);
    g.font = "600 31px 'Noto Sans', sans-serif"; if (level) { g.fillStyle = leader ? "#ffe08a" : "#fff"; g.fillText(level, 256, 102, 380); }
    g.fillStyle = "#eef6f8"; g.font = "28px 'Noto Sans', sans-serif"; g.fillText(status, 256, level ? 143 : 124, 380);
    this.tag.material.map?.dispose(); this.tag.material.map = new THREE.CanvasTexture(c); this.tag.material.map.colorSpace = THREE.SRGBColorSpace; this.tag.material.needsUpdate = true;
  }
  /** Walk along points. A point with a direction, [x, z, ry], is reached sitting: sliding into or out of a chair. */
  walk(points, then) { this.path = points.map((q) => (Array.isArray(q) ? { x: q[0], z: q[1], ry: q[2] } : { ...q })); this.then = then; this.reach = null; this.pose = "walk"; }
  /** One moment of the current path: walk, slide with a chair, pull a chair, or do something on the spot. */
  follow(dt) {
    const a = this.path[0]; if (a.keep) a.keep.held = 2; // the chair stays where it was pulled
    const p = this.root.position, next = () => { this.path.shift(); if (!this.path.length) { const then = this.then; this.then = null; then?.(); } };
    if (a.act) {
      if (a.t === undefined) { a.t = 0; a.start?.(); if (a.chair) a.from = a.chair.o; }
      a.t += dt; this.pose = a.pose ?? "stand"; if (a.ry !== undefined) this.face = a.ry;
      const k = Math.min(1, a.t / a.seconds);
      if (a.chair) { const e = Math.max(0, Math.min(1, (k - 0.28) / 0.72)), c = a.chair; c.held = 2; c.o = a.from + (a.to - a.from) * e * e * (3 - 2 * e); const b = c.o + 0.27; this.reach = new THREE.Vector3(c.x - Math.sin(c.ry) * b + (p.x - c.x) * 0.22, 1.1, c.z - Math.cos(c.ry) * b + (p.z - c.z) * 0.12); }
      else this.reach = a.reach ?? null;
      a.each?.(k, this);
      if (k >= 1) { this.reach = null; next(); }
      return;
    }
    if (this.hold && plain(a)) { this.pose = "stand"; return; } // someone else goes first
    const dx = a.x - p.x, dz = a.z - p.z, d = Math.hypot(dx, dz), step = (a.speed ?? (a.ry === undefined ? this.speed ?? 1.45 : 1.15)) * dt;
    this.pose = a.pose ?? (a.ry === undefined ? "walk" : "sit");
    if (d <= step) { p.x = a.x; p.z = a.z; } else { p.x += (dx / d) * step; p.z += (dz / d) * step; }
    if (a.ry !== undefined) this.face = a.ry; else if (d > 0.01) this.face = Math.atan2(dx, dz);
    if (a.chair) { const c = a.chair; c.held = 2; c.o = Math.max(0, (c.x - p.x) * Math.sin(c.ry) + (c.z - p.z) * Math.cos(c.ry)); }
    if (d <= step) next();
  }
  get walking() { return this.path.length > 0; }

  update(dt) {
    this.t += dt;
    const t = this.t, p = this.root.position;
    this.knees = null; if (this.path.length) this.follow(dt);
    if (this.face !== undefined) { const diff = Math.atan2(Math.sin(this.face - this.root.rotation.y), Math.cos(this.face - this.root.rotation.y)); this.root.rotation.y += diff * Math.min(1, dt * 9); }

    // Target joint angles for the current pose, eased so movement stays soft.
    const ease = Math.min(1, dt * 8), to = (o, axis, v) => { o.rotation[axis] += (v - o.rotation[axis]) * ease; };
    const sit = this.pose !== "stand" && this.pose !== "walk", walk = this.pose === "walk", s = Math.sin(t * 7.2);
    this.hips.position.y += ((sit ? 0.565 : 0.93 + (walk ? Math.abs(Math.cos(t * 7.2)) * 0.018 : 0)) - this.hips.position.y) * ease;
    to(this.torso, "x", this.pose === "type" ? 0.07 : sit ? -0.04 : 0.015 + Math.sin(t * 1.5) * 0.008);
    const lounge = this.pose === "coffee"; // legs crossed on the sofa
    for (const l of this.legs) { const over = lounge && l.s > 0; to(l.upper, "z", over ? -0.36 : 0); to(l.upper, "x", over ? -1.74 : sit ? -1.5 : walk ? s * l.s * 0.46 : 0); to(l.lower, "x", over ? 1.3 : sit ? 1.5 : walk ? Math.max(0, -Math.cos(t * 7.2) * l.s) * 0.75 : 0); }
    if (this.knees !== null) { // sitting down or standing up: the feet stay where they are
      this.hips.position.y = 0.565 + 0.365 * (Math.cos(this.knees) - Math.cos(1.5)) / (1 - Math.cos(1.5)); this.torso.rotation.x = Math.sin((this.knees / 1.5) * Math.PI) * 0.38;
      for (const l of this.legs) { l.upper.rotation.set(-this.knees, 0, 0); l.lower.rotation.x = this.knees; }
    }
    this.moveArms(ease, sit, walk, s, to);
    let yaw = this.pose === "type" ? Math.sin(t * 0.9) * 0.05 : Math.sin(t * 0.5) * 0.07, nod = this.pose === "type" ? (this.typing().keys ? 0.3 : 0.06) + (this.typing().what === "type" ? Math.sin(t * 7.5) * 0.006 : 0) : this.carry === "book" && this.opened > 0.5 ? 0.34 : 0;
    if (this.lookAt && !walk) { const want = Math.atan2(this.lookAt.x - p.x, this.lookAt.z - p.z) - this.root.rotation.y; yaw = Math.max(-1.15, Math.min(1.15, Math.atan2(Math.sin(want), Math.cos(want)))); nod = sit ? -0.12 : 0; }
    if (this.talking) nod += Math.sin(t * 4) * 0.035;
    to(this.head, "y", yaw); to(this.head, "x", nod);
    this.cup.visible = this.pose === "coffee" || this.carry === "cup"; this.openBook(dt, sit);
    // Expressions: neutral, happy, thinking and worried.
    const open = this.talking ? Math.abs(Math.sin(t * 9) + Math.sin(t * 6.1)) * 0.5 : 0, mood = this.mood;
    this.mouth.visible = open > 0.18; this.smile.visible = !this.mouth.visible; this.mouth.scale.y = Math.max(0.2, open * 1.15);
    this.smile.scale.set(mood === "happy" ? 1.2 : 0.95, mood === "worried" ? -0.8 : mood === "thinking" ? 0.25 : 1, 1); this.smile.position.y = mood === "worried" ? -0.009 : 0;
    for (const { s: side, j } of this.brows) { to(j, "z", side * (mood === "worried" ? -0.32 : mood === "thinking" && side > 0 ? 0.2 : -0.06)); const y = mood === "happy" ? 0.183 : mood === "thinking" && side > 0 ? 0.188 : 0.177; j.position.y += (y - j.position.y) * ease; }
    this.joy = Math.max(0, this.joy - dt);
    const glad = this.joy > 0; this.grin.visible = this.blush.visible = glad;
    if (glad) { this.smile.visible = this.mouth.visible = false; this.grin.scale.y = this.talking ? 0.7 + open * 0.6 : 1; for (const { j } of this.brows) j.position.y += (0.186 - j.position.y) * ease; }
    this.heart.visible = glad && this.joy > 2;
    if (this.heart.visible) { const k = 1 - (this.joy - 2) / 4; this.heart.position.set(0.2 + Math.sin(t * 2.4) * 0.03, this.hips.position.y + 0.72 + k * 0.32, 0.05); this.heart.rotation.y = this.lookAt ? Math.atan2(this.lookAt.x - p.x, this.lookAt.z - p.z) - this.root.rotation.y : 0; this.heart.material.opacity = Math.min(1, (1 - k) * 3); }
    if (t > this.nextBlink) this.nextBlink = t + 2 + Math.random() * 3.5;
    this.lids.visible = this.nextBlink - t < 0.12;
    this.tag.position.y = this.hips.position.y + 1.12;
  }
  /** What someone at a computer does now: type, stop to read, or use the mouse. Everybody has their own rhythm. */
  typing() { const p = (this.t * 0.9 + (this.beat ??= Math.random() * 40)) % 21; return { what: p < 7 || (p > 8.3 && p < 14) || p > 17.5 ? "type" : p > 14.3 && p < 17 ? "mouse" : "read", keys: p > 4 && p < 4.9 }; }
  /** Decide where each hand is. Hands always rest on something real, or move while talking. */
  moveArms(ease, sit, walk, stride, to) {
    const t = this.t, y = this.hips.position.y + 0.453, V = (a, b, c) => new THREE.Vector3(a, b, c), pose = this.pose, table = sit && this.top;
    // Talking: a new gesture every two seconds or so, with a small beat on the words.
    const turn = Math.floor(t / 2.3), gesture = [0, 1, 2, 1, 3, 0, 2][turn % 7], lead = turn % 2 ? 1 : -1, beat = Math.sin(t * 5.2) * 0.016, low = table ? this.top + 0.07 : 0;
    for (const a of this.arms) {
      const s = a.s, spot = (x, h, z, f, n, curl, quick = 1) => this.place(a, V(s * x, h, z), V(...f), V(...n), curl, Math.min(1, ease * quick));
      const rest = () => table ? spot(0.14, this.top + 0.026, 0.3, [-s * 0.55, 0, 0.83], [0, -1, 0], 0.12) : spot(0.1, 0.632, 0.2, [-s * 0.25, -0.04, 0.97], [0, -1, 0], 0.1);
      if (this.reach && s < 0) { this.reachTo(a, ease); continue; }
      if (this.carry === "book") { const k = this.opened, h = this.book.position; spot(0.04 + k * 0.098, h.y - 0.05, h.z + 0.012 + k * 0.012, [-s * 0.3, 0.72, 0.5], [-s * 0.55, 0.45, -0.6], 0.5); continue; }
      if (s > 0 && this.carry === "cup" && pose !== "coffee") { spot(0.13, y - 0.24, 0.27, [-0.35, 0, 0.93], [-1, 0, -0.35], 0.75); continue; }
      if (this.handUp && s > 0 && !walk && !this.talking) { to(a.upper, "x", -2.75); to(a.upper, "y", 0); to(a.upper, "z", 0.1); to(a.lower, "x", -0.2); to(a.lower, "z", 0); this.relax(a, ease, 0); continue; }
      if (this.joy > 0 && !walk && !this.talking) { spot(0.045, y - 0.09, s > 0 ? 0.165 : 0.14, [-s * 0.8, 0.55, 0.05], [0, 0, -1], 0.15); continue; } // hands to the heart
      if (walk) { to(a.upper, "x", -stride * s * 0.42); to(a.upper, "y", 0); to(a.upper, "z", s * 0.07); to(a.lower, "x", -0.35); to(a.lower, "z", 0); this.relax(a, ease, 0.45); continue; }
      if (pose === "type") { // each hand hops between keys and presses them with different fingers
        const w = this.typing(), desk = this.top ?? 0.765;
        if (w.what === "mouse" && s < 0) { spot(0.3 + Math.sin(t * 1.7) * 0.016, desk + 0.05, 0.43 + Math.sin(t * 2.3) * 0.014, [0.05, -0.1, 0.99], [0, -1, 0], [0.3, 0.3 + (Math.sin(t * 5) > 0.93 ? 0.3 : 0)]); continue; }
        const beat = t * 7.5 + (s > 0 ? 0.5 : 0), key = Math.floor(beat), dice = (n) => { const v = Math.sin(key * 12.99 + s * 4.1 + n * 78.2) * 43758.5; return v - Math.floor(v); };
        const on = w.what === "type" ? 1 : 0, press = on * Math.max(0, Math.sin((beat - key) * Math.PI)), first = dice(1) < 0.5;
        spot(0.085 + on * (dice(2) - 0.5) * 0.05, desk + 0.052 - press * 0.013, 0.415 + on * (dice(3) - 0.5) * 0.035, [-s * 0.12, -0.14, 0.98], [0, -1, 0], [0.38 + (first ? press * 0.42 : 0), 0.38 + (first ? 0 : press * 0.42)], 2.2); continue;
      }
      if (pose === "coffee" && s > 0) { // hold the cup, and take a sip now and then
        const k = this.talking ? 0 : Math.max(0, Math.min(1, (Math.sin(t * 0.45) - 0.72) * 6));
        spot(0.17 - k * 0.105, 0.86 + k * 0.295, 0.25 - k * 0.05, [-0.4, k * 0.4, 0.9], [-1, k * 0.1, -0.4], 0.8); continue;
      }
      if (this.talking) {
        const h = (v) => Math.max(low, y + v + beat);
        if (gesture === 0) spot(0.2, h(-0.27), 0.29, [s * 0.25, 0.2, 0.93], [-s * 0.4, 0.85, 0.2], 0.2);
        else if (gesture === 2) spot(0.13, h(-0.2), 0.3, [-s * 0.1, 0.35, 0.92], [-s, 0, 0.05], 0.2);
        else if (s === lead) { if (gesture === 1) spot(0.17, h(-0.1), 0.27, [-s * 0.1, 0.8, 0.55], [-s * 0.85, 0, 0.45], 0.25); else spot(0.03, y - 0.1, 0.155, [-s * 0.95, 0.25, 0.1], [0, 0, -1], 0.12); }
        else if (sit) rest(); else spot(0.13, y - 0.33, 0.17, [-s * 0.6, 0, 0.75], [-s * 0.7, -0.5, -0.3], 0.35);
        continue;
      }
      if (s > 0 && (this.mood === "thinking" || (pose === "sit" && Math.sin(t * 0.17) > 0.75))) { spot(0.035, y + 0.075, 0.145, [-0.45, 0.85, -0.05], [-0.1, 0.1, -1], 0.9); continue; } // hand to the chin
      if (sit) { rest(); continue; }
      to(a.upper, "x", Math.sin(t * 1.5) * 0.02); to(a.upper, "y", 0); to(a.upper, "z", s * 0.08); to(a.lower, "x", -0.15); to(a.lower, "z", 0); this.relax(a, ease, 0.4);
    }
  }
  /** Hand in line with the arm, fingers softly bent. */
  relax(a, ease, curl) { a.hand.quaternion.slerp(new THREE.Quaternion(), ease); this.curl(a, curl, curl, ease); }
  /** Put a palm on a point in front of the body: fingers point along f, the palm looks along n. */
  place(a, p, f, n, curl, ease) {
    f.normalize(); n.addScaledVector(f, -n.dot(f)).normalize();
    this.bend(a, p.addScaledVector(f, -0.034).sub(this.hips.position).sub(this.torso.position).applyQuaternion(this.torso.quaternion.clone().invert()), 0.2, ease);
    const x = n.multiplyScalar(-a.s), y = f.multiplyScalar(-1), want = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
    a.hand.quaternion.slerp(this.torso.quaternion.clone().multiply(a.upper.quaternion).multiply(a.lower.quaternion).invert().multiply(want), ease);
    const [one, two] = Array.isArray(curl) ? curl : [curl, curl]; this.curl(a, one, two, ease);
  }
  curl(a, one, two, ease) { a.fingers.rotation.z += (-a.s * one - a.fingers.rotation.z) * ease; a.others.rotation.z += (-a.s * two - a.others.rotation.z) * ease; }
  /** Put the right hand on a point in the room. */
  reachTo(a, ease) { this.torso.updateWorldMatrix(true, false); this.bend(a, this.torso.worldToLocal(this.reach.clone()), 0.245, ease); this.relax(a, ease, 0.25); }
  /** Bend shoulder and elbow so the arm ends at this point of the upper body. B is the length below the elbow. */
  bend(a, point, B, ease) {
    const v = point.sub(a.upper.position), A = 0.255, d = Math.max(0.12, Math.min(A + B - 0.004, v.length()));
    const bend = Math.PI - Math.acos((A * A + B * B - d * d) / (2 * A * B)), hand = new THREE.Vector3(0, -A - B * Math.cos(bend), B * Math.sin(bend)).normalize();
    a.lower.rotation.x += (-bend - a.lower.rotation.x) * ease; a.lower.rotation.y *= 1 - ease; a.lower.rotation.z *= 1 - ease;
    a.upper.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(hand, v.normalize()), ease);
  }
  /** The book: closed under the hands, or open with a page that turns now and then. */
  openBook(dt, sit) {
    const has = this.carry === "book"; this.book.visible = has;
    this.opened += ((has && this.reading ? 1 : 0) - this.opened) * Math.min(1, dt * 3.5);
    if (!has) return;
    const k = this.opened, y = this.hips.position.y + 0.453;
    this.book.position.set(0, sit ? Math.max(y - 0.2, (this.top ?? 0) + 0.14) : y - 0.13, 0.27); this.book.rotation.x = -0.75;
    for (const [i, c] of this.covers.entries()) { const s = i ? 1 : -1; c.rotation.y = -s * (Math.PI / 2 - k * (Math.PI / 2 - 0.16)); }
    const flip = (this.t % 6) / 0.9; this.page.visible = k > 0.95 && flip < 1; this.page.rotation.y = -0.16 - Math.min(1, flip) * (Math.PI - 0.32);
  }
  dispose() { this.root.removeFromParent(); this.root.traverse((o) => { o.geometry?.dispose(); }); this.tag.material.map?.dispose(); }
}
