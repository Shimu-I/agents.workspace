// Runs the 3D office: camera, walking, clicking, and moving the employees around.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { buildOffice } from "./rooms.js";
import { LOOKS, Person, YOU } from "./people.js";
import { createPaths, sitDown, standUp, beside } from "./paths.js";

const REST_AFTER = 45; // seconds without work before someone takes a break

/** A small picture of each look, made once from the real 3D people. */
let pictures;
export function portraits() {
  if (pictures) return pictures;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(220, 220); r.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, 0.1, 10), light = new THREE.DirectionalLight("#fff4e2", 1.6);
  light.position.set(2, 3, 4); scene.add(light, new THREE.HemisphereLight("#ffffff", "#b5a898", 2.2)); camera.position.set(0.14, 1.68, 1.12); camera.lookAt(0, 1.6, 0);
  pictures = Array.from({ length: LOOKS }, (_, look) => {
    const p = new Person(look, ""); p.tag.visible = false; p.mood = "happy"; p.update(0.01); p.nextBlink = 99; p.update(0.4); scene.add(p.root); r.render(scene, camera);
    const url = r.domElement.toDataURL("image/png"); p.dispose(); return url;
  });
  r.dispose(); r.forceContextLoss();
  return pictures;
}

export function createOffice(canvas, { onPerson, onScreen, onNear, onPraise, onPresent, onLaptop, onNote, onArrive, onRoom, onHover, onLibrary, onBoard }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(); scene.background = new THREE.Color("#dfe7e8");
  const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.42; pmrem.dispose();
  scene.add(new THREE.HemisphereLight("#ffffff", "#b5a898", 1.15));
  const sun = new THREE.DirectionalLight("#fff4e2", 1.1); sun.position.set(6, 10, 4); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 60); camera.rotation.order = "YXZ"; camera.position.set(0, 1.62, 12.6);
  const office = buildOffice(scene), route = createPaths(office);

  // ---- You ----
  let yaw = 0, pitch = -0.02;
  const you = new THREE.Vector3(0, 1.62, 12.6); // your eyes
  const me = new Person(YOU, "You"); me.tag.visible = false; me.root.position.set(0, 0, 12.6); me.root.rotation.y = me.face = Math.PI; scene.add(me.root);
  let behind = true, seat = null, onStage = false, talkUntil = 0, listening = false, watching = false, presenter = null, act = null, speaker = null;
  const free = (x, z) => !office.colliders.some((c) => { const nx = Math.max(c.x1, Math.min(x, c.x2)), nz = Math.max(c.z1, Math.min(z, c.z2)); return (x - nx) ** 2 + (z - nz) ** 2 < 0.27 ** 2; });
  /** True when no wall stands between two points. */
  const clear = (x1, z1, x2, z2) => { const n = Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 0.1); for (let i = 0; i <= n; i++) { const x = x1 + ((x2 - x1) * i) / n, z = z1 + ((z2 - z1) * i) / n; if (office.colliders.some((c) => c.tall && x > c.x1 && x < c.x2 && z > c.z1 && z < c.z2)) return false; } return true; };

  // Every place to sit. "side" is where you stand before sitting down, so nobody ever stands inside a chair.
  const chairs = [...Object.entries(office.seats).filter(([room]) => !["stage", "pa", "read", "brew", "view"].includes(room)).flatMap(([room, list]) => list.map((c, i) => ({ c, room, key: `${room} ${i}` }))), ...office.extraSeats.map((c, i) => ({ c, room: c.room ?? "rest", key: `extra ${i}` }))];
  for (const x of chairs) {
    const free2 = (side) => free(...beside(x.c, 0.62 * side, 0.42));
    if (x.c.chair) { x.c.kind = x.c.chair.kind; x.c.hand = free2(1) ? 1 : free2(-1) ? -1 : 1; x.c.side = beside(x.c, 0.62 * x.c.hand, 0.42); }
    else { const spots = (x.c.front ? [0] : [Math.PI / 2, -Math.PI / 2, 0]).map((a) => [x.c.x + Math.sin(x.c.ry + a) * 0.64, x.c.z + Math.cos(x.c.ry + a) * 0.64]); x.c.side = spots.find(([sx, sz]) => free(sx, sz)) ?? spots[0]; }
    x.target = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.95, 0.78), new THREE.MeshBasicMaterial({ visible: false })); x.target.position.set(x.c.x, 0.48 + (x.c.up ?? 0), x.c.z); x.target.rotation.y = x.c.ry; scene.add(x.target);
  }
  { const c = office.assistant; c.kind = "mesh"; c.hand = 1; c.side = beside(c, 0.62, 0.42); }
  const takenBy = (key) => [...people.values()].find((s) => s.place.join(" ") === key);
  const ownerOf = (key) => [...people.values()].find((s) => `desk ${s.desk}` === key);
  /** Sit on the nearest free chair, or stand up again. Returns what happened. */
  function sit() {
    if (onStage) return "stage";
    if (act) return "busy";
    if (me.walking) return "busy";
    if (seat) { const c = seat.c; seat = null; watching = false; me.speed = 2; me.walk(standUp(c)); return "stood"; }
    const best = chairs.filter((x) => !takenBy(x.key) && !ownerOf(x.key)).map((x) => ({ x, d: Math.hypot(x.c.x - you.x, x.c.z - you.z) })).filter(({ x }) => clear(you.x, you.z, x.c.x, x.c.z)).sort((a, b) => a.d - b.d)[0];
    if (!best || best.d > (data.meeting && best.x.room === "meeting" ? 6 : 4)) return "far";
    take(best.x);
    return "sat";
  }
  /** Walk to the side of this chair, then sit down on it. */
  function take(x) {
    stand();
    goal = null; me.speed = 2.6;
    const way = sitDown(x.c);
    me.walk([...route([you.x, you.z], Array.isArray(way[0]) ? way[0] : [way[0].x, way[0].z]), ...way], () => {
      if (takenBy(x.key)) { [you.x, you.z] = x.c.side; return onNote("Someone just sat down there."); }
      seat = x;
      // Turn the camera to where it can see you best: from the front, or from the side at a desk.
      const front = x.c.ry, ways = behind ? (x.c.chair ? [2, -2, 2.6, -2.6] : [0.45, -0.45, 1, -1, 1.7, -1.7]) : [Math.PI];
      const best = ways.map((w) => ({ w: front + w, far: roomBehind(front + w, -0.12, x.c) })).reduce((a, b) => (b.far > a.far + 0.3 ? b : a)).w;
      if (selected === null) { yaw = view.yaw + Math.atan2(Math.sin(best - view.yaw), Math.cos(best - view.yaw)); pitch = -0.12; }
    });
  }
  function stand() { watching = false; if (me.walking) { me.path = []; me.reach = null; if (!free(you.x, you.z)) { const c = chairs.map((x) => x.c).sort((a, b) => Math.hypot(a.x - you.x, a.z - you.z) - Math.hypot(b.x - you.x, b.z - you.z))[0]; [you.x, you.z] = c.side; } } me.carry = null; if (!seat) return; [you.x, you.z] = seat.c.side; seat = null; }
  /** How far the camera can move back in this direction before it meets a wall. */
  function roomBehind(way, tilt, from = you) {
    const fx = -Math.sin(way) * Math.cos(tilt), fz = -Math.cos(way) * Math.cos(tilt);
    let far = 0;
    while (far < 2.5) {
      const x = from.x - fx * (far + 0.3), z = from.z - fz * (far + 0.3);
      if (office.colliders.some((c) => c.tall && x > c.x1 - 0.12 && x < c.x2 + 0.12 && z > c.z1 - 0.12 && z < c.z2 + 0.12)) break;
      far += 0.1;
    }
    return far < 0.8 ? 0 : far;
  }
  const eye = new THREE.Vector3(), eyeTo = new THREE.Vector3(), aimAt = new THREE.Vector3();
  /** Your body, and the camera: through your eyes, behind you, or in front of the stage. */
  function moveYou(dt, dx, dz) {
    const walking = !seat && Math.hypot(dx, dz) > 0.0005;
    you.y += ((seat || me.pose === "sit" ? 1.24 + (seat?.c.up ?? 0) : 1.62) - you.y) * Math.min(1, dt * 7);
    const alone = me.walking; // walking to a chair by herself
    if (!alone) {
      me.root.position.set(you.x, seat?.c.up ?? 0, you.z); me.top = seat?.c.top === undefined ? undefined : seat.c.top - (seat.c.up ?? 0);
      me.pose = onStage ? "stand" : seat ? { desk: "type", rest: "coffee" }[seat.room] ?? "sit" : walking ? "walk" : "stand";
      if (seat === chairs.find((x) => x.key === "extra 0")) me.pose = "type";
      if (act && !walking) me.face = act.face; else if (onStage) me.face = office.stage.ry; else if (seat) me.face = seat.c.ry; else if (walking) me.face = Math.atan2(dx, dz); else if (selected !== null) me.face = view.yaw + Math.PI; else if (me.carry === "book") me.face = me.shelf + Math.PI * 0.8;
    }
    me.talking = listening || clock < talkUntil; me.mood = "happy"; me.update(dt);
    if (alone) { you.x = me.root.position.x; you.z = me.root.position.z; }
    if (intro) { // during the introductions the camera turns softly to whoever is speaking
      const s = people.get(speaker)?.body.root.position, k = 1 - Math.exp(-dt * 2.2);
      eye.lerp(s ? aimAt.set(s.x * 0.5 + 0.9, 1.75, s.z + 3.3) : aimAt.set(1.7, 2, 15), k); eyeTo.lerp(s ? aimAt.set(s.x, 1.32, s.z) : aimAt.set(-0.3, 1.2, 10), k);
      camera.position.copy(eye); camera.lookAt(eyeTo); me.root.visible = true; return;
    }
    if (act) { camera.position.set(...act.camera); camera.lookAt(...act.look); me.root.visible = true; return; }
    if (watching) { camera.position.set(...office.stage.audience); camera.lookAt(...office.stage.watch); me.root.visible = true; return; }
    if (onStage && behind) { camera.position.set(...office.stage.camera); camera.lookAt(...office.stage.look); me.root.visible = true; return; }
    const cos = Math.cos(view.pitch), fx = -Math.sin(view.yaw) * cos, fz = -Math.cos(view.yaw) * cos, fy = Math.sin(view.pitch), bob = walking ? Math.sin(clock * 9) * 0.012 : 0;
    const far = behind && selected === null ? roomBehind(view.yaw, view.pitch) : 0;
    const side = far ? 0.38 : 0;
    camera.position.set(you.x - fx * far + Math.cos(view.yaw) * side, Math.max(0.4, Math.min(3.1, you.y - fy * far + (far ? 0.22 : bob))), you.z - fz * far - Math.sin(view.yaw) * side);
    camera.rotation.set(view.pitch - (far ? 0.06 : 0), view.yaw, 0);
    me.root.visible = far > 0;
  }
  const keys = new Set(), view = { yaw: 0, pitch: -0.02 };
  const moves = { KeyW: "f", ArrowUp: "f", KeyS: "b", ArrowDown: "b", KeyA: "l", KeyD: "r", ArrowLeft: "tl", ArrowRight: "tr", KeyQ: "al", KeyR: "ar" };
  const typing = () => /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.querySelector("dialog[open]");
  addEventListener("keydown", (e) => { if (!moves[e.code] || typing() || e.ctrlKey || e.metaKey || e.altKey) return; keys.add(moves[e.code]); e.preventDefault(); });
  addEventListener("keyup", (e) => keys.delete(moves[e.code])); addEventListener("blur", () => keys.clear());
  let drag = null;
  canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, moved: 0 }; canvas.setPointerCapture(e.pointerId); document.activeElement?.blur(); });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY; if (drag.moved > 12) watching = false;
    yaw += dx * 0.0042; pitch = Math.max(-1.2, Math.min(1.2, pitch + dy * 0.0036));
  });
  canvas.addEventListener("pointerup", (e) => { const click = drag && drag.moved < 6; drag = null; if (click) pick(e); });
  canvas.addEventListener("pointercancel", () => { drag = null; });

  // A see-through arrow on the floor shows where a double-click will take you.
  const ray = new THREE.Raycaster();
  const shape = new THREE.Shape([[0, 0.5], [0.34, 0.08], [0.14, 0.08], [0.14, -0.45], [-0.14, -0.45], [-0.14, 0.08], [-0.34, 0.08]].map(([x, y]) => new THREE.Vector2(x, y)));
  const arrow = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#1f7fae", transparent: true, opacity: 0.45, depthWrite: false }));
  arrow.position.y = 0.03; arrow.renderOrder = 3; arrow.visible = false; scene.add(arrow);
  let mouse = null, goal = null, turn = 0; // turn: how far you turned the arrow, with the mouse wheel or Q and R
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); turn -= Math.max(-120, Math.min(120, e.deltaY)) * 0.0045; }, { passive: false });
  const aim = (e) => { const r = canvas.getBoundingClientRect(); return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
  /** The floor point under the mouse, between 1 and 7 meters away. Null when pointing up. A turned arrow stays close to you. */
  function floorPoint() {
    if (!mouse) return null;
    ray.setFromCamera(mouse, camera);
    const d = ray.ray.direction, from = camera.position;
    if (d.y > 0.12) return null;
    const t = d.y < -0.01 ? Math.min(40, from.y / -d.y) : 40, dx = from.x + d.x * t - you.x, dz = from.z + d.z * t - you.z, far = Math.hypot(dx, dz) || 1;
    const way = Math.atan2(-dx, -dz) + turn, seen = me.root.visible;
    // Seen from behind, a turned arrow circles around you. Through your eyes, it stays in front so you can see it.
    const spin = turn && !seen ? way - turn : way, reach = turn ? (seen ? 1.4 : 3) : Math.max(1, Math.min(7, far));
    return { x: you.x - Math.sin(spin) * reach, z: you.z - Math.cos(spin) * reach, yaw: way };
  }
  canvas.addEventListener("pointermove", (e) => { mouse = aim(e); });
  canvas.addEventListener("pointerleave", () => { mouse = null; });
  canvas.addEventListener("dblclick", (e) => {
    mouse = aim(e);
    if (performance.now() - used < 600) return; // the first click already did something
    const to = floorPoint(), hit = hitAt(mouse);
    clearTimeout(waiting);
    if (hit?.head) return onPraise(hit.person.agent.id);
    if (!to || hit) return;
    // A turned arrow walks you 3 meters that way from where you stand, also sideways or back.
    if (onStage) return;
    stand(); me.speed = 2.6;
    const p = you;
    goal = turn ? { x: p.x - Math.sin(to.yaw) * 3, z: p.z - Math.cos(to.yaw) * 3, left: 12 } : { ...to, left: 12 };
    turn = 0;
    yaw = view.yaw + Math.atan2(Math.sin(to.yaw - view.yaw), Math.cos(to.yaw - view.yaw)); pitch = -0.06;
    mouse = new THREE.Vector2(0, -0.35); // the view turns, so the arrow now points straight ahead
  });
  /** What is under the mouse: a person, a screen, a chair, the presentation screen or your laptop. */
  function hitAt(point) {
    ray.setFromCamera(point, camera);
    const staff = [...people.values()], seats = chairs.filter((x) => x !== seat && !takenBy(x.key));
    const hit = ray.intersectObjects([...staff.map((s) => s.body.target), ...office.desks.map((d) => d.screen), ...seats.map((x) => x.target), ...office.screens, office.laptop, office.shelves, ...Object.values(office.boards).map((b) => b.mesh)], false)[0];
    if (!hit || hit.distance > 11) return null;
    const o = hit.object, back = Math.max(0, hit.distance - 0.5), d = ray.ray.direction, from = camera.position;
    const person = staff.find((s) => s.body.target === o), desk = office.desks.findIndex((x) => x.screen === o), owner = staff.find((s) => s.desk === desk);
    if (desk >= 0 && !owner) return null;
    if (!person && desk < 0 && !clear(from.x, from.z, from.x + d.x * back, from.z + d.z * back)) return null; // behind a wall
    return { person, head: Boolean(person && hit.point.y > person.body.head.getWorldPosition(new THREE.Vector3()).y - 0.06), owner, chair: seats.find((x) => x.target === o), board: office.screens.includes(o), laptop: o === office.laptop, library: o === office.shelves, team: Object.keys(office.boards).find((k) => office.boards[k].mesh === o) };
  }
  let waiting, used = -1000; // a click on a person waits a moment, because a double-click on the head means "well done"
  function pick(e) {
    if (performance.now() - used < 450 || act) return;
    const hit = hitAt(aim(e));
    if (!hit) return;
    const { person, owner, chair } = hit;
    clearTimeout(waiting);
    if (person) { waiting = setTimeout(() => onPerson(person.agent.id), hit.head ? 300 : 0); return; }
    used = performance.now();
    if (owner) onScreen(owner.agent.id);
    else if (hit.laptop) onLaptop();
    else if (hit.team) onBoard(hit.team);
    else if (hit.library) { takeBook(); onLibrary(); }
    else if (onStage) return;
    else if (hit.board) onPresent();
    else if (chair && ownerOf(chair.key)) onNote(`This is ${ownerOf(chair.key).agent.name}'s chair. Please choose another one.`);
    else if (chair && !clear(you.x, you.z, chair.c.side[0], chair.c.side[1])) onNote("Walk into that room first, then click the chair.");
    else if (chair) take(chair);
  }
  // A ring on the floor shows the chair you are pointing at.
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#1f7fae", transparent: true, opacity: 0.7, depthWrite: false }));
  ring.position.y = 0.035; ring.renderOrder = 3; ring.visible = false; scene.add(ring);
  let hover = null, hoverKey = "", tick = 0;
  function lookUnderMouse() {
    if (++tick % 5) return;
    hover = mouse && !drag && !act && !goal && !me.walking ? hitAt(mouse) : null;
    const key = !hover ? "" : hover.head ? "head" : hover.person ? "talk" : hover.owner ? "computer" : hover.laptop ? "laptop" : hover.library ? "library" : hover.team ? "team" : hover.board ? (onStage || watching ? "" : "present") : onStage ? "" : "sit";
    ring.visible = key === "sit"; if (ring.visible) ring.position.set(hover.chair.c.x, 0.035, hover.chair.c.z);
    if (key !== hoverKey) { hoverKey = key; canvas.style.cursor = key ? "pointer" : ""; onHover(key); }
  }

  // ---- Things people do with their hands: take a book, make coffee ----
  /** Reach to a shelf or a machine in front of you. */
  const reachOut = (c, height, seconds, start) => ({ act: "reach", seconds, ry: c.ry, start, reach: new THREE.Vector3(c.x + Math.sin(c.ry) * 0.42 - Math.cos(c.ry) * 0.12, height, c.z + Math.cos(c.ry) * 0.42 + Math.sin(c.ry) * 0.12) });
  const bookIn = (body, c) => [reachOut(c, 1.45, 1.2), { act: "take", seconds: 0.7, ry: c.ry, start() { body.carry = "book"; body.reading = false; body.shelf = c.ry; } }];
  const bookBack = (body, c) => [{ act: "close", seconds: 0.6, ry: c.ry, start() { body.reading = false; } }, reachOut(c, 1.45, 0.9, () => { body.carry = null; })];
  /** You take a book from the nearest shelf, open it and read. */
  function takeBook() {
    if (me.walking || act || onStage) return;
    const c = [...office.seats.read].sort((a, b) => Math.hypot(a.x - you.x, a.z - you.z) - Math.hypot(b.x - you.x, b.z - you.z)).find((c) => !takenBy(`read ${office.seats.read.indexOf(c)}`));
    if (!c || !clear(you.x, you.z, c.x, c.z)) return;
    stand(); goal = null; me.speed = 2.2;
    me.walk([...route([you.x, you.z], [c.x, c.z]), ...bookIn(me, c)], () => { me.reading = true; });
  }

  /** Shake hands with someone, or pat them on the head. Returns false when they are walking. */
  function greet(id, kind) {
    const s = people.get(id);
    if (!s || act || onStage || s.body.walking || s.place[0] === "line") return false;
    if (me.walking) stand();
    const c = seatOf(s.place), up = kind === "shake" && c.side;
    goal = null; watching = false;
    if (seat || Math.hypot(you.x - c.x, you.z - c.z) > 2.2 || !clear(you.x, you.z, c.x, c.z)) api.visit(id);
    const [ax, az] = up ? c.side : [c.x, c.z], r = kind === "shake" ? 0.74 : 0.52;
    const spots = Array.from({ length: 24 }, (_, i) => (i / 24) * Math.PI * 2).map((a) => {
      const x = ax + Math.sin(a) * r, z = az + Math.cos(a) * r, turned = Math.abs(Math.atan2(Math.sin(a - c.ry), Math.cos(a - c.ry)));
      const bad = kind === "shake" ? Math.hypot(x - c.x, z - c.z) < 0.75 : c.side && (turned < 0.7 || turned > 2.2);
      return { x, z, score: Math.hypot(x - you.x, z - you.z) + (bad ? 20 : 0) + (free(x, z) ? 0 : 5) };
    }).sort((p, q) => p.score - q.score);
    const to = spots[0], mx = (ax + to.x) / 2, mz = (az + to.z) / 2, nx = (to.z - az) / r, nz = -(to.x - ax) / r;
    const way = [1, -1].find((w) => clear(mx, mz, mx + nx * w * 2, mz + nz * w * 2)) ?? 1;
    act = { id, kind, t: 0, from: [you.x, you.z], to, up, mid: [mx, mz], face: Math.atan2(ax - to.x, az - to.z), camera: [mx + nx * way * 1.75, 1.6, mz + nz * way * 1.75], look: [mx, 1.2, mz] };
    if (up) s.body.walk(standUp(c, true));
    yaw = view.yaw = act.face + Math.PI; pitch = view.pitch = -0.15;
    return true;
  }
  function playAct(dt) {
    const s = people.get(act.id);
    if (s?.body.walking && act.t < 0.65) act.t = Math.min(0.62, act.t + dt); else act.t += dt; // wait until they stand
    const k = Math.min(1, act.t / 0.6), t = act.t, on = t > 0.7 && t < 3.1;
    if (!s || t > 3.5) { [you.x, you.z] = act.from; me.reach = null; if (s) { s.body.reach = null; const c = seatOf(s.place); if (act.up) s.body.walk(sitDown(c, true), () => settle(s, true)); } act = null; return; }
    you.x = act.from[0] + (act.to.x - act.from[0]) * k; you.z = act.from[1] + (act.to.z - act.from[1]) * k;
    if (!on) { me.reach = s.body.reach = null; return; }
    if (act.kind === "shake") me.reach = s.body.reach = new THREE.Vector3(act.mid[0], 1.06 + Math.sin(t * 10) * 0.035 * (t > 1.2 ? 1 : 0), act.mid[1]);
    else { const h = s.body.head.getWorldPosition(new THREE.Vector3()); me.reach = h.clone().add(new THREE.Vector3((you.x - h.x) * 0.12, 0.29 + Math.abs(Math.sin(t * 5.5)) * 0.05, (you.z - h.z) * 0.12)); }
  }

  // ---- Employees ----
  const people = new Map();
  let data = { agents: [], jobs: [], meeting: false }, selected = null, clock = 0, boardKey = null, pondering = null;
  const called = new Set(); // agents you asked to come to your office
  /** Keep the seat they have in this room. Otherwise take the wanted one, or the first one that is free. */
  const seatOf = ([room, i]) => {
    if (room === "line") return lines(i);
    if (room !== "way") return office.seats[room][i];
    const b = [...people.values()].find((s) => s.order === i)?.body; return { x: b?.root.position.x ?? 0, z: b?.root.position.z ?? 0, ry: b?.face ?? 0 }; // on the way somewhere
  };
  /** Two half circles in the entrance hall, facing you, for the introductions. */
  const lines = (i) => { const back = i % 2, n = Math.floor(i / 2), side = n % 2 ? 1 : -1, a = side * Math.ceil(n / 2) * 0.36 + (back ? 0.18 : 0), R = back ? 4.3 : 3.3; return { x: Math.sin(a) * R, z: 13.4 - Math.cos(a) * R, ry: -a }; };
  let intro = false, routed = false;
  /** What people do on a break. They change now and then, and only a few leave their desks at the same time. */
  const breakTime = (s) => {
    const away = [...people.values()].filter((p) => ["rest", "read", "brew", "view", "study"].includes(p.place[0]) && p !== s).length, now = s.place[0];
    if (["desk", "mine", "meeting", "stage", "line", "way"].includes(now)) { if (away >= 6) return ["desk", s.desk]; s.until = 0; }
    if (clock < (s.until ?? 0)) return s.place;
    const next = now === "brew" ? "rest" : now === "read" ? (Math.random() < 0.5 ? "study" : "brew") : ["brew", "read", "view", "brew", "read"][Math.floor(Math.random() * 5)];
    s.until = clock + (next === "brew" ? 7 : next === "view" ? 14 : 30 + Math.random() * 35);
    if (now === "rest" && Math.random() < 0.45) { s.lastWork = clock - REST_AFTER + 40 + Math.random() * 60; return ["desk", s.desk]; }
    const place = pickSeat(s, next, Math.floor(Math.random() * office.seats[next].length));
    return place[1] < 0 ? pickSeat(s, "rest", s.order) : place;
  };
  const pickSeat = (s, room, want) => {
    if (s.place[0] === room) return s.place;
    const open = (i) => office.seats[room][i] && !takenBy(`${room} ${i}`) && seat?.key !== `${room} ${i}`;
    return [room, open(want) ? want : office.seats[room].findIndex((_, i) => open(i))];
  };
  const seatFor = (s) => {
    if (intro) return ["line", s.order];
    if (s.agent.id === "pa") return ["pa", 0];
    if (data.meeting && (!s.agent.room || presenter === s.agent.id)) return presenter === s.agent.id ? ["stage", 0] : pickSeat(s, "meeting", s.order);
    if (called.has(s.agent.id)) return pickSeat(s, "mine", 0);
    if (s.busy || clock - s.lastWork < REST_AFTER) return ["desk", s.desk];
    return breakTime(s);
  };
  const standing = { stage: "stand", line: "stand", read: "stand", brew: "stand", view: "stand" };
  const settle = (s, quiet) => {
    const seat = seatOf(s.place), room = s.place[0]; s.body.root.position.set(seat.x, 0, seat.z); s.body.face = seat.ry; s.body.pose = standing[room] ?? "sit"; s.body.top = standing[room] ? undefined : seat.top;
    if (room === "read" || room === "study") s.body.reading = true;
    if (room === "read") s.body.face = seat.ry + 2.5;
    if (room === "mine" && !quiet) onArrive(s.agent.id);
  };
  function send(s) {
    if (s.body.walking || selected === s.agent.id || s.body.talking || act?.id === s.agent.id || routed) return;
    const next = seatFor(s);
    if ((next[0] === s.place[0] && next[1] === s.place[1]) || next[1] < 0) return;
    const here = s.place[0] === "way" ? { x: s.body.root.position.x, z: s.body.root.position.z } : seatOf(s.place), to = seatOf(next), was = s.place[0], b = s.body;
    routed = true; // one route per frame keeps everything smooth
    const hurry = ["meeting", "stage", "mine", "line"].includes(next[0]) || s.rush; s.rush = false;
    s.place = next; b.speed = hurry ? 2.6 : 1.45; b.top = undefined; // nobody is late for a meeting
    const keep = was === "read" && next[0] === "study" && b.carry === "book";
    const out = was === "read" && b.carry && !keep ? bookBack(b, here) : was === "study" && b.carry ? [] : standUp(here, hurry);
    if (keep) out.push({ act: "close", seconds: 0.5, start() { b.reading = false; } });
    if (was === "study" || (was === "rest" && b.carry) || (was === "way" && b.carry === "book")) { b.carry = null; if (was === "study") out.push(...standUp(here, hurry)); }
    const start = out.filter((q) => !q.act).at(-1), a = Array.isArray(start) ? start : start ? [start.x, start.z] : [b.root.position.x, b.root.position.z];
    const enter = sitDown(to, hurry), first = Array.isArray(enter[0]) ? enter[0] : [enter[0].x, enter[0].z];
    const does = next[0] === "read" ? bookIn(b, to) : next[0] === "brew" ? [reachOut(to, 1.18, 1.3), { act: "wait", seconds: 2.6, ry: to.ry }, reachOut(to, 1.08, 0.9), { act: "take", seconds: 0.8, ry: to.ry, start() { b.carry = "cup"; } }] : [];
    b.walk([...out, ...route(a, first), ...enter, ...does], () => { if (next[0] === "rest") b.carry = null; settle(s); });
  }
  /** Called with fresh data from the server. */
  function update(state, screenFor) {
    data = state;
    for (const [id, s] of people) if (!(id === "pa" ? state.assistant : state.agents.some((a) => a.id === id && a.look === s.agent.look))) { s.body.dispose(); people.delete(id); }
    const everyone = [...state.agents, ...(state.assistant ? [{ ...state.assistant, id: "pa" }] : [])];
    everyone.forEach((agent, order) => {
      let s = people.get(agent.id);
      if (!s) {
        const used = new Set([...people.values()].map((p) => p.desk)), desk = agent.id === "pa" ? -1 : office.desks.findIndex((d, i) => !used.has(i) && d.team === (agent.room ?? "office"));
        s = { agent, desk, order, place: agent.id === "pa" ? ["pa", 0] : ["desk", desk], lastWork: clock + (agent.room ? Math.random() * 90 - 30 : 0), body: new Person(agent.look ?? order, agent.name) };
        people.set(agent.id, s); scene.add(s.body.root); settle(s); s.body.root.rotation.y = s.body.face;
      }
      s.agent = agent; s.order = order;
      if (agent.id === "pa") { s.body.setTag(agent.name, "Your assistant"); const key = JSON.stringify(agent.screen); if (s.screenKey !== key) { s.screenKey = key; paintHelp(agent.screen ?? {}); } return; }
      const info = screenFor(agent.id);
      s.worried = info.worried; s.busy = info.live; if (info.live) s.lastWork = clock;
      s.body.setTag(agent.name, info.live ? "Working" : s.place[0] === "stage" ? "Presenting" : data.meeting ? "In the meeting" : s.place[0] === "mine" ? "In your office" : s.place[0] === "read" || s.place[0] === "study" ? "Reading" : s.place[0] === "rest" || s.place[0] === "brew" ? "Coffee break" : agent.title ?? agent.role[0].toUpperCase() + agent.role.slice(1));
      const key = JSON.stringify([agent.name, info]);
      if (s.screenKey !== key) { s.screenKey = key; paint(office.desks[s.desk], agent, info); }
    });
    for (const team of Object.keys(office.boards)) if (state.boards?.[team]) paintBoard(team, state.boards[team]);
    const board = state.jobs.slice(0, 4).map((j) => `${j.title.slice(0, 36)}: ${j.running ? "in progress" : j.steps.some((x) => x.status === "failed") ? "needs help" : "ready"}`);
    if (boardKey !== board.join()) { boardKey = board.join(); office.writeBoard(board.length ? board : ["No work yet"]); }
    const taken = new Set([...people.values()].map((p) => p.desk));
    office.desks.forEach((d, i) => { if (!taken.has(i) && d.shown !== "off") { const g = d.canvas.getContext("2d"); g.fillStyle = "#0c1013"; g.fillRect(0, 0, 512, 300); d.texture.needsUpdate = true; d.shown = "off"; } });
  }
  /** Your assistant's laptop: green when everything works, or the number of problems. */
  function paintHelp({ problems = 0 }) {
    const { canvas, texture } = office.assistant, g = canvas.getContext("2d"), w = canvas.width, h = canvas.height;
    g.fillStyle = "#f4f7f8"; g.fillRect(0, 0, w, h); g.fillStyle = "#1f3346"; g.fillRect(0, 0, w, 30); g.fillStyle = problems ? "#c4473a" : "#2f8a57"; g.beginPath(); g.arc(w / 2, 118, 62, 0, 7); g.fill();
    g.fillStyle = "#fff"; g.textAlign = "center"; g.font = "700 74px 'Noto Sans', sans-serif"; g.fillText(problems || "✓", w / 2, 145); g.textAlign = "left"; texture.needsUpdate = true;
  }
  /** The big board in each department room: who has the work now, and what is finished. */
  function paintBoard(team, info) {
    const b = office.boards[team], key = JSON.stringify(info);
    if (!b || b.key === key) return; b.key = key;
    const g = b.canvas.getContext("2d"), w = b.canvas.width, h = b.canvas.height, font = (px, weight = 400) => { g.font = `${weight} ${px}px "Noto Sans", sans-serif`; };
    g.fillStyle = "#101b26"; g.fillRect(0, 0, w, h); g.fillStyle = b.color; g.fillRect(0, 0, w, 78); g.fillStyle = "#fff"; font(40, 600); g.fillText(info.title, 36, 53, w - 72);
    info.steps.forEach((step, i) => {
      const n = info.steps.length, x = (w / n) * (i + 0.5), y = 212, on = step.state === "working", ok = ["done", "approved"].includes(step.state), bad = step.state === "failed";
      if (i) { g.strokeStyle = ok || on ? "#7cc3de" : "#38506a"; g.lineWidth = 8; g.beginPath(); g.moveTo(x - w / n + 82, y); g.lineTo(x - 82, y); g.stroke(); }
      g.fillStyle = ok ? "#2f8a57" : bad ? "#c4473a" : on ? "#2f7fa8" : "#2a3b4e"; g.beginPath(); g.arc(x, y, 62, 0, 7); g.fill();
      if (on) { g.strokeStyle = "#ffd58f"; g.lineWidth = 9; g.beginPath(); g.arc(x, y, 74, -1.57, -1.57 + Math.max(0.35, (step.done / 100) * 6.283)); g.stroke(); }
      g.textAlign = "center"; g.fillStyle = "#fff"; font(54, 700); g.fillText(ok ? "✓" : bad ? "!" : i + 1, x, y + 19); font(32, 600); g.fillText(step.name, x, 336, w / n - 24); g.fillStyle = "#b9cbd8"; font(26); g.fillText(step.text, x, 376, w / n - 24); g.textAlign = "left";
    });
    g.fillStyle = "#dfe9ef"; font(28); g.fillText(info.note, 36, h - 32, w - 72); b.texture.needsUpdate = true;
  }
  function paint(desk, agent, info) {
    const g = desk.canvas.getContext("2d"); desk.shown = "on";
    g.fillStyle = "#f7fafb"; g.fillRect(0, 0, 512, 300); g.fillStyle = info.live ? "#2d6f8f" : "#44606e"; g.fillRect(0, 0, 512, 46);
    g.fillStyle = "#fff"; g.font = "600 24px 'Noto Sans', sans-serif"; g.fillText(info.title, 16, 32, 480);
    g.fillStyle = "#22313a"; g.font = "20px 'Noto Sans', sans-serif";
    const lines = []; let line = "";
    for (const word of info.text.replace(/\s+/g, " ").split(" ")) { if (g.measureText(line + word).width > 475) { lines.push(line); line = ""; } line += word + " "; }
    lines.push(line); (info.live ? lines.slice(-8) : lines.slice(0, 8)).forEach((l, i) => g.fillText(l, 16, 80 + i * 28, 480));
    desk.texture.needsUpdate = true;
  }

  // ---- Frame loop. Lowers the sharpness by itself if the computer struggles. ----
  let quality = Math.min(devicePixelRatio, 1.5), slow = 0, fast = 0, last = performance.now(), near = null, roomNow = "", frames = 0, since = last, fps = 0;
  const resize = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; renderer.setPixelRatio(quality); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 75 : 62; camera.updateProjectionMatrix(); };
  new ResizeObserver(resize).observe(canvas); resize();
  function frame(now) {
    const raw = (now - last) / 1000, dt = Math.min(raw, 0.05), steady = Math.min(raw, 0.2); last = now; clock += steady; routed = false;
    if (raw < 0.5) { slow = raw > 0.03 ? slow + 1 : Math.max(0, slow - 1); fast = raw < 0.018 ? fast + 1 : 0; }
    if (slow > 40 && quality > 0.6) { quality = Math.max(0.6, quality - 0.2); slow = 0; resize(); }
    frames++; if (now - since > 1000) { fps = Math.round((frames * 1000) / (now - since)); frames = 0; since = now; }

    if (keys.has("al")) turn += dt * 1.9; if (keys.has("ar")) turn -= dt * 1.9;
    if (keys.has("tl")) yaw += dt * 1.9; if (keys.has("tr")) yaw -= dt * 1.9;
    const k = 1 - Math.exp(-dt * 18); view.yaw += (yaw - view.yaw) * k; view.pitch += (pitch - view.pitch) * k;
    const f = (keys.has("f") ? 1 : 0) - (keys.has("b") ? 1 : 0), r = (keys.has("r") ? 1 : 0) - (keys.has("l") ? 1 : 0), p = you;
    const sx = p.x, sz = p.z;
    if (act) playAct(dt);
    if (me.walking && !me.path.some((q) => q.act || q.chair)) { const p = me.path[0], want = Math.atan2(-(p.x - you.x), -(p.z - you.z)); if (!drag) yaw += Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * Math.min(1, dt * 1.6); } // the view follows a long walk
    if ((f || r) && !onStage && !act) { goal = null; stand(); }
    if (goal) {
      const dx = goal.x - p.x, dz = goal.z - p.z, d = Math.hypot(dx, dz), step = Math.min(d, 2.6 * dt), x = p.x + (dx / d) * step, z = p.z + (dz / d) * step, before = p.x + p.z * 1000;
      if (d > 0.05 && free(x, p.z)) p.x = x; if (d > 0.05 && free(p.x, z)) p.z = z;
      goal.left -= dt; if (d <= 0.05 || goal.left < 0 || before === p.x + p.z * 1000) { const then = goal.then; goal = null; then?.(); } // arrived, or stopped by a wall or furniture
    }
    lookUnderMouse();
    const spot = goal || drag || onStage || act || watching || hover || intro || me.walking ? null : floorPoint(); arrow.visible = Boolean(spot);
    if (spot) { arrow.position.x = spot.x; arrow.position.z = spot.z; arrow.rotation.y = spot.yaw; }
    if (seat) { const e = Math.min(1, dt * 5); p.x += (seat.c.x - p.x) * e; p.z += (seat.c.z - p.z) * e; }
    if ((f || r) && !onStage && !act) {
      const v = (2.9 * dt) / Math.hypot(f, r), x = p.x + (-Math.sin(yaw) * f + Math.cos(yaw) * r) * v, z = p.z + (-Math.cos(yaw) * f - Math.sin(yaw) * r) * v;
      if (free(x, p.z)) p.x = x; if (free(p.x, z)) p.z = z;
    }
    moveYou(dt, p.x - sx, p.z - sz);
    office.moveChairs(dt);

    let best = null, bestD = 2.6;
    for (const s of people.values()) {
      send(s);
      const d = s.body.root.position.distanceTo(new THREE.Vector3(p.x, 0, p.z));
      if (d < bestD) { best = s.agent.id; bestD = d; }
      s.body.lookAt = selected === s.agent.id || (data.meeting && ["meeting", "stage"].includes(s.place[0])) || s.place[0] === "mine" || s.place[0] === "line" || (d < 1.9 && !s.busy && s.body.carry !== "book") ? (speaker && speaker !== s.agent.id && people.get(speaker)?.body.root.position) || (presenter && presenter !== s.agent.id && people.get(presenter)?.body.root.position) || p : null;
      const met = act?.id === s.agent.id && act.up;
      if (!s.body.walking) s.body.pose = met || standing[s.place[0]] ? "stand" : s.place[0] === "pa" ? (selected === "pa" || s.body.talking ? "sit" : "type") : s.place[0] === "desk" && s.busy && selected !== s.agent.id ? "type" : s.place[0] === "rest" && selected !== s.agent.id ? "coffee" : "sit";
      s.body.mood = s.body.talking ? (s.worried ? "worried" : "happy") : pondering === s.agent.id || pondering === "all" ? "thinking" : s.worried ? "worried" : "neutral";
      if (!s.body.walking) { // turn the shoulders toward you while talking, as far as the chair allows
        const home = seatOf(s.place).ry + (s.place[0] === "read" ? 2.5 : 0), t = s.body.root.position, turn = Math.atan2(p.x - t.x, p.z - t.z) - home;
        if (s.place[0] !== "way") s.body.face = met ? Math.atan2(p.x - t.x, p.z - t.z) : selected === s.agent.id ? home + Math.max(-0.95, Math.min(0.95, Math.atan2(Math.sin(turn), Math.cos(turn)))) : home;
      }
      s.body.tag.visible = d < 9;
      s.body.update(steady);
      if (s.body.heart.visible) s.body.heart.lookAt(camera.position);
    }
    const place = p.z > 8 ? "entrance" : p.z < -14 && Math.abs(p.x) > 2.2 ? (p.x < 0 ? (p.z > -23.5 ? "library" : "document") : p.z > -23.5 ? "research" : "news") : p.x < -2.2 ? (p.z < -3 ? "office" : "mine") : p.x > 2.2 ? (p.z < -4 ? "meeting" : "rest") : "hall";
    if (place !== roomNow) { roomNow = place; onRoom(place); }
    if (best !== near) { near = best; onNear(near); }
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(frame);

  const api = {
    update,
    goTo(name) { me.path = []; me.reach = me.carry = null; goal = null; seat = null; watching = false; const [x, z, a] = office.spots[name]; you.set(x, 1.62, z); me.root.rotation.y = me.face = a + Math.PI; yaw = view.yaw = a; pitch = view.pitch = -0.04; },
    /** Go and stand next to someone, wherever they are. */
    visit(id) {
      const s = people.get(id); if (!s) return;
      seat = null; me.path = []; me.reach = me.carry = null;
      const t = s.body.root.position, chair = s.body.walking ? { x: t.x, z: t.z, ry: s.body.face ?? 0 } : seatOf(s.place), sides = ["desk", "pa"].includes(s.place[0]) ? [1.7, -1.7, 2.3, -2.3, 3.1] : [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, 3.1];
      for (const r of [1.35, 1.7, 1.1]) for (const a of sides) {
        const x = chair.x + Math.sin(chair.ry + a) * r, z = chair.z + Math.cos(chair.ry + a) * r;
        if (!free(x, z)) continue;
        goal = null; you.set(x, 1.62, z); yaw = view.yaw = Math.atan2(x - chair.x, z - chair.z); pitch = view.pitch = -0.2;
        return;
      }
    },
    select(id) { selected = id; },
    thinking(id) { pondering = id; },
    sit, get sitting() { return Boolean(seat || (me.walking && me.path.some((q) => q.act === "pull" && q.to))); }, greet, takeBook,
    /** Everyone stands in the entrance hall, facing you. */
    gather() { intro = true; called.clear(); for (const s of people.values()) { s.body.path = []; s.body.carry = s.body.reach = null; s.place = ["line", s.order]; settle(s); s.body.root.rotation.y = s.body.face; } this.goTo("entrance"); you.set(-0.5, 1.62, 13.5); eye.set(1.7, 2, 15); eyeTo.set(-0.3, 1.2, 10); },
    get gathered() { return intro; },
    /** Who is speaking now, so the others look at them. */
    speaker(id) { speaker = id; },
    /** Everyone stops what they do and walks to their own desk. With "along", you walk to the team office too. */
    toWork(along) {
      intro = false; called.clear(); speaker = null;
      for (const s of people.values()) { s.lastWork = clock + 30 + Math.random() * 60; s.until = 0; s.rush = true; if (s.place[0] === "desk" && !s.body.walking) continue; if (s.place[0] === "line" || s.body.walking) { const mid = s.body.walking && s.body.path.some((q) => q.chair); if (!mid) { s.body.path = []; s.body.reach = null; s.place = ["way", s.order]; } } }
      if (along && !act && !onStage) { stand(); goal = null; behind = true; yaw = 0; me.speed = 1.9; const last = [-5.6, -4.9]; me.walk(route([you.x, you.z], last), () => { yaw = view.yaw + Math.atan2(Math.sin(0.95 - view.yaw), Math.cos(0.95 - view.yaw)); }); }
    },
    /** Ask someone to come to your office, or let them go again. */
    call(id, on) { if (on) called.add(id); else called.delete(id); },
    guestSeats: office.seats.mine.length,
    isCalled: (id) => called.has(id),
    isHere: (id) => people.get(id)?.place[0] === "mine" && !people.get(id).body.walking,
    /** Wait until this agent stands next to the screen. */
    async onStage(id) { for (let i = 0; i < 100 && presenter === id; i++) { const s = people.get(id); if (s?.place[0] === "stage" && !s.body.walking) return true; await new Promise((ok) => setTimeout(ok, 200)); } return presenter === id; },
    /** Switch between seeing yourself and looking through your own eyes. */
    toggleView() { behind = !behind; if (onStage) { yaw = view.yaw = office.stage.ry + Math.PI; pitch = view.pitch = -0.08; } return behind; },
    /** Your character talks while the microphone is on, or for a moment after you type. */
    youTalk(on, seconds = 0) { listening = on; if (seconds) talkUntil = clock + seconds; },
    /** Present a slide on the meeting room screen. Null ends the presentation. */
    present(slide, by = null) {
      office.showSlide(slide);
      if (slide && by) {
        if (presenter === by) return;
        if (onStage) onStage = false;
        presenter = by; goal = null; behind = true; selected = null;
        // You sit at the table and watch.
        seat = chairs.filter((x) => x.room === "meeting" && !takenBy(x.key)).at(-1) ?? null;
        const c = seat?.c ?? { x: 5, z: -6.5 }; you.set(c.x, 1.24, c.z); watching = true;
      }
      else if (slide && !onStage) { onStage = true; seat = goal = null; watching = false; behind = true; you.set(office.stage.x, 1.62, office.stage.z); }
      else if (!slide && onStage) { onStage = false; this.goTo("meeting"); }
      else if (!slide && presenter) { presenter = null; watching = false; yaw = view.yaw = 0; pitch = view.pitch = -0.1; }
    },
    hands(ids) { for (const [id, s] of people) s.body.handUp = ids.has(id); },
    cheer(id) { const s = people.get(id); if (s) s.body.joy = 6; },
    talking(id, on) { const s = people.get(id); if (s) s.body.talking = on; },
    isFemale: (id) => people.get(id)?.body.look.female ?? true,
    look(id) { const s = people.get(id); if (!s) return; const t = s.body.root.position; yaw = Math.atan2(you.x - t.x, you.z - t.z); yaw = view.yaw + Math.atan2(Math.sin(yaw - view.yaw), Math.cos(yaw - view.yaw)); pitch = -0.12; },
    stats: () => ({ fps, quality, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, places: Object.fromEntries([...people.values()].map((s) => [s.agent.name, [s.place.join(" "), s.body.walking, ...s.body.root.position.toArray().map((n) => +n.toFixed(1)), s.body.path.length]])), me: [seat?.key ?? "", me.pose, onStage, watching, act?.kind ?? ""], at: you.toArray().map((n) => +n.toFixed(2)) }),
  };
  return api;
}
