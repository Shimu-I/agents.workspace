// Runs the 3D office: camera, walking, clicking, and moving the employees around.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { buildOffice } from "./rooms.js";
import { LOOKS, Person, YOU, plain } from "./people.js";
import { bookColor, shelfLook } from "./books.js";
import { createPaths, sitDown, standUp, beside } from "./paths.js";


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

export function createOffice(canvas, { onPerson, onScreen, onNear, onPraise, onPresent, onLaptop, onNote, onArrive, onRoom, onHover, onLibrary, onBoard, onBook, onAddBook, onMove }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(); scene.background = new THREE.Color("#dfe7e8");
  const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.42; pmrem.dispose();
  scene.add(new THREE.HemisphereLight("#ffffff", "#b5a898", 1.15));
  const sun = new THREE.DirectionalLight("#fff4e2", 1.1); sun.position.set(6, 10, 4); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 60); camera.rotation.order = "YXZ"; camera.position.set(0, 1.62, 12.6);
  const office = buildOffice(scene), route = createPaths(office);
  for (const c of office.seats.read) if (c.book) [c.x, c.z] = route.settle([c.x, c.z]); // stand on free floor at the shelves

  // ---- You ----
  let yaw = 0, pitch = -0.02;
  const you = new THREE.Vector3(0, 1.62, 12.6); // your eyes
  const me = new Person(YOU, "You"); me.tag.visible = false; me.root.position.set(0, 0, 12.6); me.root.rotation.y = me.face = Math.PI; scene.add(me.root);
  let behind = true, seat = null, onStage = false, talkUntil = 0, listening = false, watching = false, presenter = null, act = null, speaker = null;
  const free = (x, z) => !office.colliders.some((c) => { const nx = Math.max(c.x1, Math.min(x, c.x2)), nz = Math.max(c.z1, Math.min(z, c.z2)); return (x - nx) ** 2 + (z - nz) ** 2 < 0.24 ** 2; });
  /** Push a point out of walls and furniture. You slide along them and around corners, so you can never get stuck. */
  const slide = (p) => {
    for (let n = 0; n < 6; n++) {
      let moved = false;
      for (const c of office.colliders) {
        const nx = Math.max(c.x1, Math.min(p.x, c.x2)), nz = Math.max(c.z1, Math.min(p.z, c.z2)), dx = p.x - nx, dz = p.z - nz, d = Math.hypot(dx, dz), R = 0.245;
        if (d >= R) continue;
        moved = true;
        if (d > 0.0001) { p.x = nx + (dx / d) * R; p.z = nz + (dz / d) * R; continue; }
        const [, x, z] = [[p.x - c.x1, c.x1 - R, p.z], [c.x2 - p.x, c.x2 + R, p.z], [p.z - c.z1, p.x, c.z1 - R], [c.z2 - p.z, p.x, c.z2 + R]].sort((a, b) => a[0] - b[0])[0]; p.x = x; p.z = z;
      }
      for (const s of people.values()) { if (!upright(s) || act?.id === s.agent.id) continue; const q = s.body.root.position, dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz) || 0.001; if (d < 0.44) { p.x = q.x + (dx / d) * 0.445; p.z = q.z + (dz / d) * 0.445; moved = true; } }
      if (!moved) return true;
    }
    return free(p.x, p.z);
  };
  /** One step. If no place is left to stand, you stay where you were. */
  const step = (p, dx, dz) => { const was = [p.x, p.z], ok = free(p.x, p.z); p.x += dx; p.z += dz; if (!slide(p) && ok) { [p.x, p.z] = was; if (free(p.x + dx, p.z)) p.x += dx; else if (free(p.x, p.z + dz)) p.z += dz; } };
  /** True when no wall stands between two points. */
  const clear = (x1, z1, x2, z2) => { const n = Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 0.1); for (let i = 0; i <= n; i++) { const x = x1 + ((x2 - x1) * i) / n, z = z1 + ((z2 - z1) * i) / n; if (office.colliders.some((c) => c.tall && x > c.x1 && x < c.x2 && z > c.z1 && z < c.z2)) return false; } return true; };

  // Every place to sit. "side" is where you stand before sitting down, so nobody ever stands inside a chair.
  const chairs = [...Object.entries(office.seats).filter(([room]) => !["stage", "pa", "read", "brew", "view"].includes(room)).flatMap(([room, list]) => list.map((c, i) => ({ c, room, key: `${room} ${i}` }))), ...office.extraSeats.map((c, i) => ({ c, room: c.room ?? "rest", key: `extra ${i}` }))];
  const readyChair = (x) => {
    const free2 = (side) => free(...beside(x.c, 0.62 * side, 0.42));
    if (x.c.chair) { x.c.kind = x.c.chair.kind; x.c.hand = free2(1) ? 1 : free2(-1) ? -1 : 1; x.c.side = beside(x.c, 0.62 * x.c.hand, 0.42); }
    else { const spots = (x.c.front ? [0] : [Math.PI / 2, -Math.PI / 2, 0]).map((a) => [x.c.x + Math.sin(x.c.ry + a) * 0.64, x.c.z + Math.cos(x.c.ry + a) * 0.64]); x.c.side = route.settle(spots.find(([sx, sz]) => free(sx, sz)) ?? spots[0]); } // from free floor, never from inside a table
    x.target ??= new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.95, 0.78), new THREE.MeshBasicMaterial({ visible: false })); x.target.position.set(x.c.x, 0.48 + (x.c.up ?? 0), x.c.z); x.target.rotation.y = x.c.ry; if (x.c.off) x.target.position.y = -90; x.target.updateMatrixWorld(); scene.add(x.target);
  };
  chairs.forEach(readyChair);
  { const c = office.assistant; c.kind = "mesh"; c.hand = 1; c.side = beside(c, 0.62, 0.42); }
  const takenBy = (key) => [...people.values()].find((s) => s.place.join(" ") === key);
  const ownerOf = (key) => [...people.values()].find((s) => `desk ${s.desk}` === key);
  /** Sit on the nearest free chair, or stand up again. Returns what happened. */
  function sit() {
    if (onStage) return "stage";
    if (act) return "busy";
    if (me.walking) return "busy";
    if (seat) { const c = seat.c; seat = null; watching = false; me.speed = 2; me.walk(standUp(c)); return "stood"; }
    const best = chairs.filter((x) => !x.c.off && !takenBy(x.key) && !ownerOf(x.key)).map((x) => ({ x, d: Math.hypot(x.c.x - you.x, x.c.z - you.z) })).filter(({ x }) => clear(you.x, you.z, x.c.x, x.c.z)).sort((a, b) => a.d - b.d)[0];
    if (!best || best.d > (data.meeting && best.x.room === "meeting" ? 6 : 4)) return "far";
    take(best.x);
    return "sat";
  }
  /** Walk to the side of this chair, then sit down on it. */
  let satAt = -9000, heading = null; // the chair you are walking to
  function take(x, then, quick = true) {
    stand();
    heading = x; goal = null; me.speed = 3;
    const way = sitDown(x.c, quick);
    me.walk([...route([you.x, you.z], Array.isArray(way[0]) ? way[0] : [way[0].x, way[0].z]), ...way], () => {
      heading = null;
      if (takenBy(x.key)) { [you.x, you.z] = x.c.side; return onNote("Someone just sat down there."); }
      seat = x; satAt = performance.now(); if (then) return then();
      face(x);
    });
  }
  /** Turn the camera to where it can see you best: from the front, or from the side at a desk. Through your own eyes, look ahead. */
  function face(x) {
    const front = x.c.ry, ways = behind ? (x.c.chair ? [2, -2, 2.6, -2.6] : [0.45, -0.45, 1, -1, 1.7, -1.7]) : [Math.PI];
    const best = ways.map((w) => ({ w: front + w, far: roomBehind(front + w, -0.12, x.c) })).reduce((a, b) => (b.far > a.far + 0.3 ? b : a)).w;
    if (selected === null) { yaw = view.yaw + Math.atan2(Math.sin(best - view.yaw), Math.cos(best - view.yaw)); pitch = -0.12; }
  }
  function stand() { watching = false; heading = null; if (me.walking) { me.path = []; me.reach = null; if (!free(you.x, you.z) && !slide(you)) { const c = chairs.map((x) => x.c).sort((a, b) => Math.hypot(a.x - you.x, a.z - you.z) - Math.hypot(b.x - you.x, b.z - you.z))[0]; [you.x, you.z] = c.side; } } me.carry = null; if (!seat) return; [you.x, you.z] = seat.c.side; seat = null; }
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
      if (act && !walking) me.face = act.face; else if (lens && !seat) me.face = lens.face; else if (onStage) me.face = office.stage.ry; else if (seat) me.face = seat.c.ry; else if (walking) me.face = Math.atan2(dx, dz); else if (selected !== null) me.face = view.yaw + Math.PI; else if (me.carry === "book") me.face = me.shelf + Math.PI * 0.8;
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
    lensK += ((lens ? 1 : 0) - lensK) * Math.min(1, dt * 5); if (lensK > 0.004) { const k = lensK * lensK * (3 - 2 * lensK); camera.position.lerp(lensAt, k); camera.quaternion.slerp(lensTurn, k); } else lensK = 0;
    me.root.visible = far > 0 && !(lens && seat);
  }
  let fastWalk = false; addEventListener("keydown", (e) => { if (e.key === "Shift") fastWalk = true; }); addEventListener("keyup", (e) => { if (e.key === "Shift") fastWalk = false; }); addEventListener("blur", () => { fastWalk = false; });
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
  /** The floor exactly under the mouse. The arrow lies there and points away from you, or where you turned it. Null when there is no free floor. */
  function floorPoint() {
    if (!mouse) return null;
    ray.setFromCamera(mouse, camera);
    const d = ray.ray.direction, from = camera.position; if (d.y > -0.03) return null;
    const t = from.y / -d.y, x = from.x + d.x * t, z = from.z + d.z * t; if (t > 16 || !clear(from.x, from.z, x, z)) return null;
    const to = free(x, z) ? [x, z] : route.settle([x, z]); if (Math.hypot(to[0] - x, to[1] - z) > 0.6) return null; // on a table, for example
    const dx = x - you.x, dz = z - you.z; return { x, z, to, yaw: (Math.hypot(dx, dz) < 0.35 ? view.yaw : Math.atan2(-dx, -dz)) + turn };
  }
  canvas.addEventListener("pointermove", (e) => { mouse = aim(e); });
  canvas.addEventListener("pointerleave", () => { mouse = null; });
  canvas.addEventListener("dblclick", (e) => { mouse = aim(e); toArrow(); });
  /** Walk to the arrow on the floor. */
  function toArrow() {
    if (performance.now() - used < 600 || me.walking) return; // the first click already did something
    mouse ??= new THREE.Vector2(0, -0.35);
    const to = floorPoint(), hit = hitAt(mouse);
    clearTimeout(waiting);
    if (hit?.head) return onPraise(hit.person.agent.id);
    if (!to || hit || onStage) return;
    stand(); goal = null; onMove(); me.speed = 2.6; turn = 0;
    const look = (a) => { yaw = view.yaw + Math.atan2(Math.sin(a - view.yaw), Math.cos(a - view.yaw)); pitch = -0.1; };
    // Around furniture if needed. At the end you look where the arrow pointed.
    const way = route([you.x, you.z], to.to); if (way.length === 1) look(Math.atan2(you.x - to.to[0], you.z - to.to[1])); me.walk(way, () => look(to.yaw));
  }
  const SEE = 16; // you can click a seat anywhere in the room, in metres
  /** What is under the mouse: a person, a screen, a chair, the presentation screen or your laptop. */
  function hitAt(point) {
    ray.setFromCamera(point, camera);
    const staff = [...people.values()], seats = chairs.filter((x) => x !== seat && !takenBy(x.key));
    const hit = ray.intersectObjects([...staff.map((s) => s.body.target), ...office.desks.map((d) => d.screen), ...seats.map((x) => x.target), ...office.screens, office.laptop, office.shelves, ...Object.values(office.boards).map((b) => b.mesh)], false)[0];
    // A sign is always a door. The doorway itself counts only when nobody stands in it.
    const gate = ray.intersectObjects(office.doors.flatMap((d) => d.targets), false)[0], person0 = hit && staff.some((s) => s.body.target === hit.object);
    // Through an open door you can point at the floor behind it, and the arrow shows. Only the glass door, the sign and the space above count as the door.
    const floorAt = ray.ray.direction.y < -0.02 ? camera.position.y / -ray.ray.direction.y : 99;
    if (gate && !(gate.object.isOpening && (floorAt < 14 || hit)) && gate.distance < (gate.object.isSign ? 45 : 9) && !(hit && hit.distance < gate.distance) && !(person0 && !gate.object.isSign && hit.distance < 11)) {
      const d = ray.ray.direction, from = camera.position, back = Math.max(0, gate.distance - 0.6);
      if (clear(from.x, from.z, from.x + d.x * back, from.z + d.z * back)) { const door = office.doors.find((x) => x.targets.includes(gate.object)); return { door, leave: roomNow === door.room && door.side * camera.position.x > 2.3 }; }
    }
    const spine = ray.intersectObjects(office.myShelves.map((m) => m.mesh), false)[0];
    if (spine && spine.distance < 11 && (!hit || hit.object === office.shelves || spine.distance < hit.distance)) {
      const m = office.myShelves.find((x) => x.mesh === spine.object), from = camera.position, d = ray.ray.direction, back = Math.max(0, spine.distance - 1);
      const slot = (spine.uv.y > 0.5 ? 0 : SPINES) + Math.min(SPINES - 1, Math.floor(spine.uv.x * SPINES));
      if (clear(from.x, from.z, from.x + d.x * back, from.z + d.z * back)) return m.slots[slot] ? { shelf: m, book: m.slots[slot] } : { shelf: m };
    }
    // A click anywhere on a sofa or chair counts, also between two seats. Nothing behind it is clicked by accident.
    const at = (h) => { const q = ray.ray.direction.y < -0.02 ? (camera.position.y - h) / -ray.ray.direction.y : 99; return { q, x: camera.position.x + ray.ray.direction.x * q, z: camera.position.z + ray.ray.direction.z * q }; };
    const spot = at(0.5), pc = ray.intersectObject(office.laptop, false)[0], soft = !pc && spot.q < SEE && spot.q < (hit?.distance ?? 99) ? seats.map((x) => ({ x, d: Math.hypot(x.c.x - spot.x, x.c.z - spot.z) })).filter((s) => s.d < 0.62).sort((a, b) => a.d - b.d)[0]?.x : null;
    // While you sit, your own chair and your own body mean: stand up.
    if (seat && !onStage && !pc && !(hit && hit.object !== seat.target && hit.distance < camera.position.distanceTo(me.root.position) - 0.4)) {
      const q = new THREE.Vector3(seat.c.x, 0.62, seat.c.z); if ((me.root.visible && ray.ray.distanceToPoint(q) < 0.42) || Math.hypot(spot.x - q.x, spot.z - q.z) < 0.4) return { own: true };
    }
    if (soft && (clear(camera.position.x, camera.position.z, spot.x, spot.z) || clear(you.x, you.z, spot.x, spot.z))) return { chair: soft };
    if (pc && pc.distance < 11 && clear(camera.position.x, camera.position.z, pc.point.x, pc.point.z)) return { laptop: true };
    if (!hit || hit.distance > (seats.some((x) => x.target === hit.object) ? SEE : 11)) return null;
    const o = hit.object, back = Math.max(0, hit.distance - 0.5), d = ray.ray.direction, from = camera.position;
    const person = staff.find((s) => s.body.target === o), desk = office.desks.findIndex((x) => x.screen === o), owner = desk < 0 ? undefined : staff.find((s) => s.desk === desk);
    if (desk >= 0 && !owner) return null;
    if (!person && !clear(from.x, from.z, from.x + d.x * back, from.z + d.z * back)) return null; // behind a wall
    return { person, head: Boolean(person && hit.point.y > person.body.head.getWorldPosition(new THREE.Vector3()).y - 0.06), owner, chair: seats.find((x) => x.target === o), board: office.screens.includes(o), laptop: o === office.laptop, library: o === office.shelves, team: Object.keys(office.boards).find((k) => office.boards[k].mesh === o) };
  }
  let clicked = -9000, waiting, used = -1000; // a click on a person waits a moment, because a double-click on the head means "well done"
  function pick(e) {
    // Many people click again while they walk to a chair. These extra clicks do not start again, open something else, or make you stand up.
    const now = performance.now(), again = now - clicked < 2000; clicked = now;
    if ((heading && me.walking) || (seat && now - satAt < 2000) || now - used < 450 || act) return;
    const hit = hitAt(aim(e));
    if (seat && again && (hit?.own || hit?.chair)) return;
    if (!hit) return;
    if (hit.shelf) { used = performance.now(); return hit.book ? takeBook(hit.book, office.myShelves.indexOf(hit.shelf)) : onAddBook(hit.shelf.section); }
    if (hit.door) { used = performance.now(); return useDoor(hit.door, hit.leave); }
    if (hit.own) { used = performance.now(); sit(); return; } // your own chair: stand up
    const { person, owner, chair } = hit;
    clearTimeout(waiting);
    if (person) { waiting = setTimeout(() => onPerson(person.agent.id, hit.head), hit.head ? 300 : 0); return; }
    used = performance.now();
    if (owner) toScreen(owner);
    else if (hit.laptop) toLaptop();
    else if (hit.team) onBoard(hit.team);
    else if (hit.library) onLibrary();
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
    hover = mouse && !drag && !act && !goal && !lens && !me.walking ? hitAt(mouse) : null;
    const key = !hover ? "" : hover.own ? "up" : hover.door ? (hover.leave ? "leave" : `enter:${hover.door.name}`) : hover.shelf ? (hover.book ? `book:${hover.book.title}` : "addbook") : hover.head ? "head" : hover.person ? "talk" : hover.owner ? "computer" : hover.laptop ? "laptop" : hover.library ? "library" : hover.team ? "team" : hover.board ? (onStage || watching ? "" : "present") : onStage ? "" : "sit";
    const goalSeat = heading && me.walking ? heading : key === "sit" ? hover.chair : null; ring.visible = Boolean(goalSeat); if (goalSeat) ring.position.set(goalSeat.c.x, 0.035, goalSeat.c.z);
    if (key !== hoverKey) { hoverKey = key; canvas.style.cursor = key ? "pointer" : ""; onHover(key); }
  }

  // ---- Things people do with their hands: take a book, make coffee ----
  /** Reach to a shelf or a machine in front of you. */
  const reachOut = (c, height, seconds, start) => ({ act: "reach", seconds, ry: c.ry, start, reach: new THREE.Vector3(c.x + Math.sin(c.ry) * 0.42 - Math.cos(c.ry) * 0.12, height, c.z + Math.cos(c.ry) * 0.42 + Math.sin(c.ry) * 0.12) });
  const bookIn = (body, c) => [reachOut(c, 1.45, 1.2), { act: "take", seconds: 0.7, ry: c.ry, start() { body.carry = "book"; body.reading = false; body.shelf = c.ry; } }];
  const bookBack = (body, c) => [{ act: "close", seconds: 0.6, ry: c.ry, start() { body.reading = false; } }, reachOut(c, 1.45, 0.9, () => { body.carry = null; })];
  /** You take a book from the nearest shelf, open it and read. */
  function takeBook(book, shelf) {
    if (me.walking || act || onStage) return;
    const c = book ? office.seats.read[shelf] : [...office.seats.read].sort((a, b) => Math.hypot(a.x - you.x, a.z - you.z) - Math.hypot(b.x - you.x, b.z - you.z)).find((c) => !takenBy(`read ${office.seats.read.indexOf(c)}`));
    if (!c || !clear(you.x, you.z, c.x, c.z)) return;
    if (book) { const s = people.get([...people.values()].find((x) => x.place.join(" ") === `read ${shelf}`)?.agent.id); if (s && !s.body.walking) s.until = 0; }
    stand(); goal = null; me.speed = 2.2;
    me.walk([...route([you.x, you.z], [c.x, c.z]), ...bookIn(me, c)], () => { me.reading = true; if (book) { yaw = view.yaw + Math.atan2(Math.sin(c.ry - 0.6 - view.yaw), Math.cos(c.ry - 0.6 - view.yaw)); setTimeout(() => { if (me.carry === "book") onBook(book.id); }, 650); } });
    if (book) me.shelfPlace = c;
  }
  /** Close the book and put it back in its place. */
  function closeBook() { const c = me.shelfPlace; if (!c || me.carry !== "book" || me.walking || Math.hypot(you.x - c.x, you.z - c.z) > 0.6) { me.carry = null; return; } me.shelfPlace = null; me.walk(bookBack(me, c), () => {}); }
  /** Your books on the shelf: one spine for every file, with its title. */
  const SPINES = 9;
  function paintShelves({ sections, books }) {
    sections.forEach((sec, i) => {
      const m = office.myShelves[i], mine = books.filter((b) => b.section === sec.id).slice(0, SPINES * 2), key = JSON.stringify([sec.name, mine.map((b) => [b.id, b.title, b.state])]);
      if (m.key === key) return; m.key = key; m.section = sec.id; m.slots = mine;
      const g = m.canvas.getContext("2d"), W = m.canvas.width, H = m.canvas.height, w = W / SPINES, row = H / 2, [accent] = shelfLook[sec.id];
      const dark = g.createLinearGradient(0, 0, 0, row); dark.addColorStop(0, "#5b4731"); dark.addColorStop(1, "#8a6c4b"); g.setTransform(1, 0, 0, 1, 0, 0);
      for (let r = 0; r < 2; r++) { g.setTransform(1, 0, 0, 1, 0, r * row); g.fillStyle = dark; g.fillRect(0, 0, W, row); }
      for (let n = 0; n < SPINES * 2; n++) {
        const b = mine[n], x = (n % SPINES) * w, y = Math.floor(n / SPINES) * row; g.setTransform(1, 0, 0, 1, x, y);
        if (!b) { if (n === mine.length) { g.strokeStyle = "#ffe9c4"; g.setLineDash([9, 8]); g.lineWidth = 4; g.strokeRect(14, 52, w - 28, row - 62); g.setLineDash([]); g.beginPath(); g.moveTo(w / 2, 130); g.lineTo(w / 2, 186); g.moveTo(w / 2 - 28, 158); g.lineTo(w / 2 + 28, 158); g.stroke(); } continue; }
        const tall = 26 + (parseInt(b.id.slice(6, 8), 16) % 34), h = row - tall - 6, c = bookColor(b.id), shine = g.createLinearGradient(4, 0, w - 4, 0); shine.addColorStop(0, "#0006"); shine.addColorStop(0.22, "#fff3"); shine.addColorStop(0.6, "#0000"); shine.addColorStop(1, "#0007");
        g.fillStyle = c; g.beginPath(); g.roundRect(4, tall, w - 8, h, 7); g.fill(); g.fillStyle = shine; g.fill();
        g.fillStyle = "#f2d38a"; g.fillRect(4, tall + 14, w - 8, 4); g.fillRect(4, tall + h - 40, w - 8, 4);
        g.fillStyle = "#fff"; g.textAlign = "center"; g.font = "600 17px 'Noto Sans', sans-serif"; g.fillText(b.state === "ready" ? b.type : b.state === "error" ? "!" : "new", w / 2, tall + h - 14);
        g.translate(w / 2, tall + 20 + (h - 62) / 2); g.rotate(Math.PI / 2); g.font = "600 25px 'Noto Sans', sans-serif"; // the title runs down the spine, in two lines when it is long
        const lines = [""], most = h - 76; for (const word of b.title.split(/\s+/)) { if (g.measureText(`${lines.at(-1)} ${word}`).width > most && lines.at(-1)) { if (lines.length === 2) { lines[1] += "…"; break; } lines.push(word); } else lines[lines.length - 1] = `${lines.at(-1)} ${word}`.trim(); }
        lines.forEach((l, k) => g.fillText(l, 0, 9 + (k - (lines.length - 1) / 2) * 31, most + 10)); g.textAlign = "left";
      }
      m.texture.needsUpdate = true;
      const t = m.head.getContext("2d"); t.fillStyle = accent; t.fillRect(0, 0, 700, 124); t.fillStyle = "#ffe2b0"; t.fillRect(0, 114, 700, 10); t.fillStyle = "#fff"; t.font = "600 66px 'Noto Sans', sans-serif"; t.textAlign = "center"; t.fillText(sec.name, 350, 80); m.headTexture.needsUpdate = true;
    });
  }

  // ---- Going to a computer: you walk to the desk, and the camera moves in on the screen ----
  let lens = null, lensK = 0; const lensAt = new THREE.Vector3(), lensTurn = new THREE.Quaternion(), lensEye = new THREE.Object3D();
  function lookInto(x, y, z, ry, side, then) {
    lensEye.position.set(x + Math.sin(ry) * 0.95 + Math.cos(ry) * side, y + 0.27, z + Math.cos(ry) * 0.95 - Math.sin(ry) * side); lensEye.rotation.set(0, 0, 0);
    camera.getWorldQuaternion(lensTurn); const m = new THREE.Matrix4().lookAt(lensEye.position, new THREE.Vector3(x, y, z), camera.up); lensTurn.setFromRotationMatrix(m); lensAt.copy(lensEye.position);
    lens = { face: ry + Math.PI }; setTimeout(() => { if (lens) then(); }, 650);
  }
  function toScreen(s) {
    if (act || onStage) return;
    const d = office.desks[s.desk], o = d.screen, spots = [0.78, -0.78].map((w) => ({ w, p: beside(d, w, 0.12) })).filter((q) => free(...q.p)).sort((a, b) => Math.hypot(a.p[0] - you.x, a.p[1] - you.z) - Math.hypot(b.p[0] - you.x, b.p[1] - you.z)), go = spots[0] ?? { w: 0.78, p: beside(d, 0, 0.8) };
    onMove(); goal = null; lens = null; if (seat) { [you.x, you.z] = seat.c.side; seat = null; } stand(); behind = true; me.speed = 2.9;
    // "side" is seen from the chair, which faces the screen, so the camera takes the other shoulder.
    me.walk(route([you.x, you.z], go.p), () => lookInto(o.position.x, o.position.y, o.position.z, o.rotation.y, go.w * 0.5, () => onScreen(s.agent.id)));
  }
  function toLaptop() {
    const mine = chairs.find((x) => x.key === "extra 0"), p = office.laptop.position, open = () => lookInto(p.x, p.y + 0.02, p.z, 0, 0.42, onLaptop);
    onMove(); lens = null; if (seat === mine) open(); else take(mine, open, true);
  }

  /** Walk through a door: into the room from the hallway, or out to the hallway from inside. */
  function useDoor(door, leave = door.side * you.x > 2.9 && roomNow === door.room) {
    if (act || onStage) return;
    const inside = leave, [sx, sz, a] = office.spots[door.room], to = inside ? door.out : [sx, sz], look = inside ? 0 : a;
    const go = () => { selected = null; behind = true; me.speed = 2.9; me.walk(route([you.x, you.z], to), () => { [you.x, you.z] = to; yaw = view.yaw + Math.atan2(Math.sin(look - view.yaw), Math.cos(look - view.yaw)); pitch = -0.04; }); };
    goal = null; watching = false;
    if (seat) { const c = seat.c; seat = null; me.speed = 2; me.walk(standUp(c, true), () => { const p = me.root.position; you.x = p.x; you.z = p.z; go(); }); return; }
    stand(); go();
  }

  /** How deep a person at this spot would stand in a table, a wall or someone else, in metres. The person's own chair does not count. */
  const depth = (x, z, c, id) => {
    let most = 0;
    for (const b of office.colliders) {
      if (c.x > b.x1 && c.x < b.x2 && c.z > b.z1 && c.z < b.z2) continue;
      most = Math.max(most, 0.24 - Math.hypot(x - Math.max(b.x1, Math.min(x, b.x2)), z - Math.max(b.z1, Math.min(z, b.z2))));
    }
    for (const k of office.moving) if (!k.off && Math.hypot(k.x - c.x, k.z - c.z) > 0.1) most = Math.max(most, 0.46 - Math.hypot(x - k.x, z - k.z));
    for (const [other, s] of people) if (other !== id) most = Math.max(most, 0.42 - Math.hypot(x - s.body.root.position.x, z - s.body.root.position.z));
    return most;
  };
  /** True when you can stand here: not in furniture, not in a chair, and not in another person. */
  const roomy = (x, z) => free(x, z) && !chairs.some((k) => !k.c.off && Math.hypot(k.c.x - x, k.c.z - z) < 0.56) && !office.moving.some((k) => !k.off && Math.hypot(k.x - Math.sin(k.ry) * k.o - x, k.z - Math.cos(k.ry) * k.o - z) < 0.56) && ![...people.values()].some((o) => Math.hypot(o.body.root.position.x - x, o.body.root.position.z - z) < 0.56);
  /** Shake hands with someone, or pat them on the head. Returns false when they are walking. */
  function greet(id, kind) {
    const s = people.get(id);
    if (!s || act || onStage || s.body.walking || s.place[0] === "line") return false;
    if (me.walking) stand();
    const c = seatOf(s.place), up = kind === "shake" && c.side;
    goal = null; watching = false;
    if (seat || Math.hypot(you.x - c.x, you.z - c.z) > 2.2 || !clear(you.x, you.z, c.x, c.z)) api.visit(id);
    const [ax, az] = up ? c.side : [c.x, c.z];
    const rising = up ? [beside(c, 0, 0.74), beside(c, 0.64 * (c.hand ?? 1), 0.33), beside(c, 0.64 * (c.hand ?? 1), 0.6)] : []; // where they walk while they stand up
    const spots = (kind === "shake" ? [0.74, 0.66, 0.6] : [0.52, 0.6]).flatMap((r) => Array.from({ length: 36 }, (_, i) => [r, (i / 36) * Math.PI * 2])).map(([r, a]) => {
      const x = ax + Math.sin(a) * r, z = az + Math.cos(a) * r, turned = Math.abs(Math.atan2(Math.sin(a - c.ry), Math.cos(a - c.ry)));
      const bad = kind === "shake" ? Math.hypot(x - c.x, z - c.z) < (up ? 0.75 : 0) : c.side && (turned < 0.7 || turned > 2.2);
      // From here you step in, and back to here again. It is on the same side, so you never cross the person or the chair.
      const out = [1, 1.2, 0.86, 1.45].flatMap((q) => [0, 0.35, -0.35, 0.7, -0.7].map((t) => [ax + Math.sin(a + t) * q, az + Math.cos(a + t) * q])).find(([ox, oz]) => roomy(ox, oz) && Math.hypot(ox - c.x, oz - c.z) > 0.8 && !rising.some(([px, pz]) => Math.hypot(px - ox, pz - oz) < 0.66) && clear(ox, oz, ax, az));
      return { x, z, r, out, score: Math.hypot(x - you.x, z - you.z) + (bad ? 5 : 0) + (out ? 0 : 4) + depth(x, z, c, id) * 60 };
    }).sort((p, q) => p.score - q.score);
    const to = spots[0], r = to.r, mx = (ax + to.x) / 2, mz = (az + to.z) / 2, nx = (to.z - az) / r, nz = -(to.x - ax) / r;
    // The camera looks from the side. It turns a little when a wall or another person is in the way.
    const others = [...people].filter(([other]) => other !== id).map(([, o]) => o.body.root.position), side = Math.atan2(nx, nz);
    const lookFrom = [0, 0.35, -0.35, 0.7, -0.7].flatMap((t) => [side + t, side + Math.PI + t]).map((a) => {
      const vx = Math.sin(a), vz = Math.cos(a);
      const near = Math.min(9, ...others.map((o) => { const along = Math.max(0, Math.min(1.9, (o.x - mx) * vx + (o.z - mz) * vz)); return Math.hypot(o.x - mx - vx * along, o.z - mz - vz * along); }));
      return { vx, vz, score: (clear(mx, mz, mx + vx * 2, mz + vz * 2) ? 0 : 20) + Math.max(0, 0.75 - near) * 10 };
    }).reduce((p, q) => (q.score < p.score - 0.01 ? q : p));
    const start = to.out ?? [you.x, you.z];
    const begin = () => { act = { id, kind, t: 0, from: start, to, up, mid: [mx, mz], face: Math.atan2(ax - to.x, az - to.z), camera: [mx + lookFrom.vx * 1.75, 1.6, mz + lookFrom.vz * 1.75], look: [mx, 1.2, mz] };
      [you.x, you.z] = start; if (up) s.body.walk(standUp(c, true));
      yaw = view.yaw = act.face + Math.PI; pitch = view.pitch = -0.15; };
    if (Math.hypot(you.x - start[0], you.z - start[1]) < 0.12) begin(); else { me.speed = 2.9; me.walk(route([you.x, you.z], start), begin); }
    return true;
  }
  function playAct(dt) {
    const s = people.get(act.id);
    if (!(s?.body.walking && act.t < 0.65)) act.t += dt; // wait until they stand, then step in
    const k = Math.min(1, act.t / 0.6), t = act.t, on = t > 0.7 && t < 3.1;
    if (!s || t > 3.5) { [you.x, you.z] = act.from; me.reach = null; if (s) { s.body.reach = null; const c = seatOf(s.place); if (act.up) s.body.walk(sitDown(c, true), () => settle(s, true)); } act = null; return; }
    const back = Math.max(0, Math.min(1, (t - 3.1) / 0.4)), in01 = k * (1 - back); // step in, and step back again
    you.x = act.from[0] + (act.to.x - act.from[0]) * in01; you.z = act.from[1] + (act.to.z - act.from[1]) * in01;
    if (!on) { me.reach = s.body.reach = null; return; }
    if (act.kind === "shake") me.reach = s.body.reach = new THREE.Vector3(act.mid[0], 1.06 + Math.sin(t * 10) * 0.035 * (t > 1.2 ? 1 : 0), act.mid[1]);
    else { const h = s.body.head.getWorldPosition(new THREE.Vector3()); me.reach = h.clone().add(new THREE.Vector3((you.x - h.x) * 0.12, 0.29 + Math.abs(Math.sin(t * 5.5)) * 0.05, (you.z - h.z) * 0.12)); }
  }

  // ---- Employees ----
  const upright = (s) => s.body.walking || ["stand", "walk"].includes(s.body.pose);
  /** Walking manners. You always go first. Two people never walk through each other: one waits, and the other walks around. */
  function manners(dt, going) {
    const mine = { body: me, rank: -1, at: me.walking ? me.root.position : you, me: true, go: going }, all = [mine, ...[...people.values()].filter((s) => upright(s) && s.agent.id !== act?.id).map((s) => ({ s, body: s.body, rank: s.order, at: s.body.root.position }))], pulled = office.moving.filter((c) => c.o > 0.12).map((c) => ({ body: {}, rank: 99, at: { x: c.x - Math.sin(c.ry) * c.o, z: c.z - Math.cos(c.ry) * c.o } }));
    for (const w of all) { const q = w.body.path[0]; w.walks = Boolean(q && plain(q)); if (w.walks) { const dx = q.x - w.at.x, dz = q.z - w.at.z, d = Math.hypot(dx, dz) || 1; w.go = [dx / d, dz / d]; } }
    for (const w of all) {
      if (!w.walks) { w.body.hold = false; w.body.waited = 0; continue; }
      let hold = false, around = false, from = null;
      for (const o of [...all, ...pulled]) {
        if (o === w) continue;
        const dx = o.at.x - w.at.x, dz = o.at.z - w.at.z, d = Math.hypot(dx, dz), near = o.me ? 1.5 : 1.25; if (d > near) continue;
        const ahead = dx * w.go[0] + dz * w.go[1], aside = Math.abs(dx * w.go[1] - dz * w.go[0]), towards = o.go ? -(dx * o.go[0] + dz * o.go[1]) : 0;
        if (o.me && o.go && towards > 0.2 && Math.abs(dx * o.go[1] - dz * o.go[0]) < 0.6) { hold = true; from = o; continue; } // you are coming this way
        if (ahead <= 0.05 || aside > 0.52) continue;
        const moves = o.go && !o.body.hold && (o.me || o.walks), same = moves && o.go[0] * w.go[0] + o.go[1] * w.go[1] > 0.4;
        if (same) { if (d < 0.85) { hold = true; from = o; } } else if (moves && o.rank < w.rank) { hold = true; from = o; } else if (!moves) { around = true; from ??= o; if (d < 0.62) hold = true; } else if (d < 0.55) { hold = true; from = o; }
      }
      const b = w.body; b.waited = hold ? (b.waited ?? 0) + dt : Math.max(0, (b.waited ?? 0) - dt * 2); b.hold = hold;
      if (from && clock > (b.thought ?? 0) && (around || b.waited > 0.9)) {
        b.thought = clock + 0.45; const still = [...all, ...pulled].filter((o) => o !== w && Math.hypot(o.at.x - w.at.x, o.at.z - w.at.z) < 5 && !(o.go && !o.body.hold && (o.me || o.walks)));
        if (around && replan(b, w.at, still)) b.hold = false; else if (!w.me && b.waited > 0.9 && (from.me || from.body.hold || from.rank < w.rank)) stepAside(b, w.at, from);
        return; // one new route per frame keeps everything smooth
      }
    }
  }
  /** A new way to the same place, around people who stand in the way. */
  function replan(b, at, still) {
    let n = 0; while (n < b.path.length && plain(b.path[n])) n++;
    const end = b.path[n - 1]; if (!end) return false;
    const way = route([at.x, at.z], [end.x, end.z], still.filter((o) => Math.hypot(o.at.x - end.x, o.at.z - end.z) > 0.55).map((o) => o.at)); if (!way) return false;
    b.path.splice(0, n, ...way.map(([x, z]) => ({ x, z }))); return true;
  }
  /** Make room in a narrow place, wait a moment, and go on. */
  function stepAside(b, at, from) {
    const fx = from.go?.[0] ?? 0, fz = from.go?.[1] ?? 0; let best = null, score = 0.35;
    for (const r of [0.8, 1.3, 1.9]) for (let i = 0; i < 16; i++) {
      const x = at.x + Math.sin(i * 0.3927) * r, z = at.z + Math.cos(i * 0.3927) * r; if (!free(x, z) || !clear(at.x, at.z, x, z)) continue;
      const dx = x - from.at.x, dz = z - from.at.z, d = Math.hypot(dx, dz); if (d < 0.7 || [...people.values()].some((s) => s.body !== b && Math.hypot(s.body.root.position.x - x, s.body.root.position.z - z) < 0.6)) continue;
      const v = Math.min(1.1, Math.abs(dx * fz - dz * fx)) + d * 0.12 - r * 0.25; if (v > score) { score = v; best = { x, z }; }
    }
    if (!best) return;
    b.hold = false; b.waited = 0; b.thought = clock + 2.2;
    b.path.unshift({ ...best, speed: 1.7, pose: "walk" }, { act: "wait", seconds: 1.3, start() { const own = b.path.shift(); replan(b, best, []); b.path.unshift(own); } });
  }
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
  let intro = false, routed = false, guest = null; // guest: the person you talk to alone in the meeting room
  /** What people do in the break that you set. They leave one after another, and change now and then. */
  const breakTime = (s) => {
    const now = s.place[0];
    if (["desk", "mine", "meeting", "stage", "line", "way"].includes(now)) { if (clock < (s.leave ??= clock + 1 + Math.random() * 14)) return ["desk", s.desk]; s.until = 0; }
    if (clock < (s.until ?? 0)) return s.place;
    const next = now === "brew" ? "rest" : now === "read" ? (Math.random() < 0.5 ? "study" : "brew") : ["brew", "read", "view", "brew", "read"][Math.floor(Math.random() * 5)];
    s.until = clock + (next === "brew" ? 7 : next === "view" ? 14 : 30 + Math.random() * 35);
    const place = pickSeat(s, next, Math.floor(Math.random() * office.seats[next].length));
    return place[1] < 0 ? pickSeat(s, "rest", s.order) : place;
  };
  const pickSeat = (s, room, want) => {
    if (s.place[0] === room) return s.place;
    const open = (i) => office.seats[room][i] && !office.seats[room][i].off && !takenBy(`${room} ${i}`) && seat?.key !== `${room} ${i}`;
    return [room, open(want) ? want : office.seats[room].findIndex((_, i) => open(i))];
  };
  const seatFor = (s) => {
    if (intro) return ["line", s.order];
    if (s.agent.id === "pa") return ["pa", 0];
    if (data.meeting && (data.meetingIds?.includes(s.agent.id) || presenter === s.agent.id)) return presenter === s.agent.id ? ["stage", 0] : pickSeat(s, "meeting", Math.max(0, data.meetingIds.indexOf(s.agent.id)));
    if (guest === s.agent.id) return pickSeat(s, "meeting", 0);
    if (called.has(s.agent.id)) return pickSeat(s, "mine", 0);
    const trip = data.visits?.[s.agent.id]; // their task needs one of your books, so they fetch it first
    if (trip && s.trip !== trip.at) { s.trip = trip.at; s.tripEnd = clock + 24; s.rush = true; }
    if (clock < (s.tripEnd ?? 0) && trip && data.onBreak) { const i = data.shelf.sections.findIndex((x) => x.id === trip.section); if (s.place[0] === "read") return s.place; if (!takenBy(`read ${i}`)) return ["read", i]; }
    if (s.busy || !data.onBreak) { s.leave = undefined; return ["desk", s.desk]; } // outside the break everybody works at their desk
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
  // The meeting table fits the number of people. It grows before they arrive, and is small again when the room is empty.
  let tableFor = 6;
  const inMeetingRoom = (p) => p.x > 2.2 && p.x < 11 && p.z > -13 && p.z < -4;
  function fitTable() {
    const want = data.meeting ? data.meetingIds.length + 1 : 6; if (want === tableFor) return;
    if (want < tableFor && (seat?.room === "meeting" || (inMeetingRoom(you) && me.walking) || [...people.values()].some((s) => s.place[0] === "meeting" || inMeetingRoom(s.body.root.position)))) return;
    tableFor = want; const mine = seat?.room === "meeting"; if (mine) stand();
    if (!office.setTable(want)) return;
    route.again(2.2, 11, -13, -4); chairs.filter((x) => x.room === "meeting").forEach(readyChair);
    for (const s of people.values()) if (s.place[0] === "meeting") { const b = s.body, c = office.seats.meeting[s.place[1]]; b.path = []; b.reach = null; b.knees = null; [b.root.position.x, b.root.position.z] = c.off ? [4, -4.6] : c.side; s.place = ["way"]; }
    if (inMeetingRoom(you)) { me.path = []; goal = null; [you.x, you.z] = route.settle([you.x, you.z]); }
  }
  function update(state, screenFor) {
    data = state; fitTable();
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
      if (agent.id === "pa") { s.body.setTag(agent.name, "", { color: "#13707c", level: "Your assistant" }); const key = JSON.stringify(agent.screen); if (s.screenKey !== key) { s.screenKey = key; paintHelp(agent.screen ?? {}); } return; }
      const info = screenFor(agent.id);
      s.worried = info.worried; s.busy = info.live; if (info.live) s.lastWork = clock;
      s.body.setTag(agent.name, info.live && data.visits?.[agent.id] ? "Using your library" : info.live ? "Working" : s.place[0] === "stage" ? "Presenting" : data.meeting && data.meetingIds.includes(agent.id) ? "In the meeting" : s.place[0] === "mine" ? "In your office" : s.place[0] === "read" || s.place[0] === "study" ? "Reading" : s.place[0] === "rest" || s.place[0] === "brew" ? "Coffee break" : agent.title ?? agent.role[0].toUpperCase() + agent.role.slice(1), agent);
      const key = JSON.stringify([agent.name, info]);
      if (s.screenKey !== key) {
        s.screenKey = key;
        const old = s.live?.info; // the words that are already on the monitor stay, and the new ones are typed after them
        if (!info.live) { s.live = null; paint(office.desks[s.desk], agent, info); }
        else s.live = { info, shown: old?.title === info.title && info.text.startsWith(old.text.slice(0, 80)) ? Math.min(s.live.shown, info.text.length) : Math.max(0, info.text.length - 160), at: 0 };
      }
    });
    for (const team of Object.keys(office.boards)) if (state.boards?.[team]) paintBoard(team, state.boards[team]);
    if (state.shelf) paintShelves(state.shelf);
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
  /** Type the new words on the monitors, a few letters at a time. One monitor per frame is enough. */
  let typist = 0;
  function typeOn() {
    const busy = [...people.values()].filter((s) => s.live); if (!busy.length) return;
    const s = busy[typist++ % busy.length], l = s.live, dt = clock - l.at;
    if (dt < 0.07 || s.body.root.position.distanceTo(you) > 16) return;
    const left = l.info.text.length - l.shown, can = !s.body.walking && s.place[0] === "desk"; l.at = clock;
    if (left > 0 && can) l.shown += Math.min(left, Math.max(1, Math.ceil(Math.max(14, left / 1.6) * Math.min(dt, 0.3))));
    const caret = clock % 1 < 0.6 || left > 0, key = `${l.shown}${caret}`; if (l.key === key) return; l.key = key;
    paint(office.desks[s.desk], s.agent, { ...l.info, text: l.info.text.slice(0, l.shown), caret });
  }
  function paint(desk, agent, info) {
    const g = desk.canvas.getContext("2d"); desk.shown = "on";
    g.fillStyle = "#f7fafb"; g.fillRect(0, 0, 512, 300); g.fillStyle = info.live ? "#2d6f8f" : "#44606e"; g.fillRect(0, 0, 512, 46);
    g.fillStyle = "#fff"; g.font = "600 24px 'Noto Sans', sans-serif"; g.fillText(info.title, 16, 32, 480);
    g.fillStyle = "#22313a"; g.font = "20px 'Noto Sans', sans-serif";
    const lines = []; let line = "";
    for (const word of info.text.replace(/\s+/g, " ").split(" ")) { if (g.measureText(line + word).width > 475) { lines.push(line); line = ""; } line += word + " "; }
    lines.push(line); const shown = info.live ? lines.slice(-8) : lines.slice(0, 8); shown.forEach((l, i) => g.fillText(l, 16, 80 + i * 28, 480));
    if (info.caret) { const last = shown.at(-1).trimEnd(); g.fillStyle = "#2d6f8f"; g.fillRect(19 + Math.min(476, g.measureText(last).width), 62 + (shown.length - 1) * 28, 10, 23); }
    desk.texture.needsUpdate = true;
  }

  // ---- Frame loop. When the computer is busy, the picture gets a little simpler, but never below the real pixels of the screen. Later it gets sharp again. ----
  const sharpest = () => Math.min(2, Math.max(devicePixelRatio, 1.5)), plainest = () => Math.max(1, Math.min(2, devicePixelRatio) * 0.75);
  let patience = 300; // smooth pictures to wait for before trying a sharper one
  scene.traverse((o) => { for (const m of [o.material].flat()) if (m?.map) m.map.anisotropy = 8; }); // signs and boards stay clear when you look from the side
  let moving = false, quality = sharpest(), slow = 0, fast = 0, last = performance.now(), near = null, roomNow = "", frames = 0, since = last, fps = 0;
  const resize = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; renderer.setPixelRatio(quality); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 75 : 62; camera.updateProjectionMatrix(); };
  new ResizeObserver(resize).observe(canvas); resize();
  function frame(now) {
    const raw = (now - last) / 1000, dt = Math.min(raw, 0.05), steady = Math.min(raw, 0.2); last = now; clock += steady; routed = false;
    if (raw < 0.5) { slow = raw > 0.03 ? slow + 1 : Math.max(0, slow - 1); fast = raw < 0.018 ? fast + 1 : 0; }
    if (slow > 40 && quality > plainest()) { quality = Math.max(plainest(), quality - 0.25); slow = fast = 0; patience = Math.min(3600, patience * 2); resize(); }
    else if (fast > patience && quality < sharpest()) { quality = Math.min(sharpest(), quality + 0.25); slow = fast = 0; resize(); }
    frames++; if (now - since > 1000) { fps = Math.round((frames * 1000) / (now - since)); frames = 0; since = now; }

    if (keys.has("al")) turn += dt * 1.9; if (keys.has("ar")) turn -= dt * 1.9;
    if (keys.has("tl")) yaw += dt * 1.9; if (keys.has("tr")) yaw -= dt * 1.9;
    const k = 1 - Math.exp(-dt * 18); view.yaw += (yaw - view.yaw) * k; view.pitch += (pitch - view.pitch) * k;
    const f = (keys.has("f") ? 1 : 0) - (keys.has("b") ? 1 : 0), r = (keys.has("r") ? 1 : 0) - (keys.has("l") ? 1 : 0), p = you;
    const sx = p.x, sz = p.z;
    if (act) playAct(dt);
    if (me.walking && !me.path.some((q) => q.act || q.chair)) { const p = me.path[0], want = Math.atan2(-(p.x - you.x), -(p.z - you.z)); if (!drag) yaw += Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * Math.min(1, dt * 2.4); } // the view follows a long walk
    if ((f || r) && !onStage && !act) { goal = null; stand(); if (!moving) onMove(); }
    moving = Boolean(f || r);
    if (goal) {
      const dx = goal.x - p.x, dz = goal.z - p.z, d = Math.hypot(dx, dz), go = Math.min(d, 2.6 * dt), from = [p.x, p.z];
      if (d > 0.05) step(p, (dx / d) * go, (dz / d) * go);
      goal.left -= dt; if (d <= 0.05 || goal.left < 0 || Math.hypot(p.x - from[0], p.z - from[1]) < go * 0.12) goal = null; // arrived, or stopped by a wall or furniture
    }
    lookUnderMouse();
    const spot = goal || drag || onStage || act || watching || hover || intro || lens || me.walking ? null : floorPoint(); arrow.visible = Boolean(spot);
    if (spot) { arrow.position.x = spot.x; arrow.position.z = spot.z; arrow.rotation.y = spot.yaw; arrow.scale.setScalar(Math.max(0.55, Math.min(1.5, camera.position.distanceTo(arrow.position) / 4.5))); }
    if (seat) { const e = Math.min(1, dt * 5); p.x += (seat.c.x - p.x) * e; p.z += (seat.c.z - p.z) * e; }
    if ((f || r) && !onStage && !act) {
      const v = ((fastWalk ? 4.6 : 2.9) * dt) / Math.hypot(f, r); step(p, (-Math.sin(yaw) * f + Math.cos(yaw) * r) * v, (-Math.cos(yaw) * f - Math.sin(yaw) * r) * v);
    }
    { const mx = p.x - sx, mz = p.z - sz, far = Math.hypot(mx, mz); manners(dt, far > 0.002 ? [mx / far, mz / far] : null); }
    moveYou(dt, p.x - sx, p.z - sz);
    office.moveChairs(dt); typeOn();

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
    /** The camera leaves the screen again. */
    leaveScreen() { lens = null; },
    goTo(name) { lens = null; lensK = 0; me.path = []; me.reach = me.carry = null; goal = null; seat = null; watching = false; const [x, z, a] = office.spots[name]; you.set(x, 1.62, z); me.root.rotation.y = me.face = a + Math.PI; yaw = view.yaw = a; pitch = view.pitch = -0.04; },
    /** Go and stand next to someone, wherever they are. */
    visit(id) {
      const s = people.get(id); if (!s) return;
      seat = null; me.path = []; me.reach = me.carry = null;
      const t = s.body.root.position, chair = s.body.walking ? { x: t.x, z: t.z, ry: s.body.face ?? 0 } : seatOf(s.place), sides = ["desk", "pa"].includes(s.place[0]) ? [1.7, -1.7, 2.3, -2.3, 3.1] : [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, 3.1];
      for (const ok of [roomy, free]) for (const r of [1.35, 1.7, 1.1]) for (const a of sides) {
        const x = chair.x + Math.sin(chair.ry + a) * r, z = chair.z + Math.cos(chair.ry + a) * r;
        if (!ok(x, z)) continue;
        goal = null; you.set(x, 1.62, z); yaw = view.yaw = Math.atan2(x - chair.x, z - chair.z); pitch = view.pitch = -0.2;
        return;
      }
    },
    select(id) { selected = id; },
    thinking(id) { pondering = id; },
    toArrow, arrowAt() { const v = arrow.position.clone().project(camera), w = canvas.getBoundingClientRect(); return arrow.visible ? [w.left + ((v.x + 1) / 2) * w.width, w.top + ((1 - v.y) / 2) * w.height] : null; }, nearDoor() { const inside = office.doors.find((d) => d.room === roomNow); const d = inside ?? [...office.doors].sort((a, b) => Math.hypot(a.out[0] - you.x, a.out[1] - you.z) - Math.hypot(b.out[0] - you.x, b.out[1] - you.z))[0]; if (d) useDoor(d); },
    sit, get sitting() { return Boolean(seat || (me.walking && me.path.some((q) => q.act === "pull" && q.to))); }, greet, takeBook, closeBook, toLaptop, probe: (x, y) => { const h = hitAt(new THREE.Vector2(x, y)); return h && Object.fromEntries(Object.entries(h).map(([k, v]) => [k, v?.agent?.name ?? v?.key ?? v?.name ?? Boolean(v)])); }, useDoor: (room) => useDoor(office.doors.find((d) => d.room === room)),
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
    /** You and this person both walk to the meeting room and sit down, face to face. True when you are both there. */
    async meet(id) {
      const s = people.get(id); if (!s || act || onStage) return false;
      called.delete(id); selected = null; guest = id; lens = null; goal = null; const until = clock + 60, there = () => s.place[0] === "meeting" && !s.body.walking;
      while (s.place[0] !== "meeting" && guest === id && clock < until) await new Promise((ok) => setTimeout(ok, 150));
      if (guest !== id || s.place[0] !== "meeting") return false;
      const t = office.seats.meeting[s.place[1]], face = (c) => Math.cos(Math.atan2(t.x - c.x, t.z - c.z) - c.ry), mine = chairs.filter((x) => x.room === "meeting" && !x.c.off && x.key !== `meeting ${s.place[1]}` && !takenBy(x.key)).sort((a, b) => face(b.c) - face(a.c) || Math.hypot(a.c.x - t.x, a.c.z - t.z) - Math.hypot(b.c.x - t.x, b.c.z - t.z))[0];
      if (mine && seat?.key !== mine.key) { stand(); let sat = false; me.speed = 2; take(mine, () => { sat = true; }, true); while (!sat && guest === id && clock < until) await new Promise((ok) => setTimeout(ok, 150)); }
      while (!there() && guest === id && clock < until) { if (!seat) guest = null; await new Promise((ok) => setTimeout(ok, 150)); } // you stood up and left: they go back to work
      return guest === id;
    },
    isGuest: (id) => guest === id,
    endMeet(id) { if (guest === id) guest = null; },
    guestSeats: office.seats.mine.length,
    isCalled: (id) => called.has(id),
    isHere: (id) => people.get(id)?.place[0] === "mine" && !people.get(id).body.walking,
    /** Wait until this agent stands next to the screen. */
    async onStage(id) { for (let i = 0; i < 100 && presenter === id; i++) { const s = people.get(id); if (s?.place[0] === "stage" && !s.body.walking) return true; await new Promise((ok) => setTimeout(ok, 200)); } return presenter === id; },
    /** Switch between seeing yourself and looking through your own eyes. */
    toggleView() { behind = !behind; if (seat && !onStage) face(seat); if (onStage) { yaw = view.yaw = office.stage.ry + Math.PI; pitch = view.pitch = -0.08; } return behind; },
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
        seat = chairs.filter((x) => x.room === "meeting" && !x.c.off && !takenBy(x.key)).at(-1) ?? null;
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
    /** For tests: walk every route between the seats on paper, and list the ones that cut through something. */
    audit() {
      const bad = [], spots = Object.entries(office.seats).flatMap(([room, l]) => l.filter((c) => !c.off).map((c, i) => { const e = sitDown(c)[0]; return { n: `${room} ${i}`, p: Array.isArray(e) ? e : [e.x, e.z] }; })), hubs = [[0, 5], [0, -20], ...spots.filter((_, i) => i % 5 === 0).map((s) => s.p)];
      for (const s of spots) for (const h of hubs) for (const [a, b] of [[s.p, h], [h, s.p]]) { let from = a; for (const q of route(a, b)) { const n = Math.ceil(Math.hypot(q[0] - from[0], q[1] - from[1]) / 0.08); for (let i = 1; i < n; i++) { const x = from[0] + ((q[0] - from[0]) * i) / n, z = from[1] + ((q[1] - from[1]) * i) / n; if (office.colliders.some((c) => x > c.x1 && x < c.x2 && z > c.z1 && z < c.z2)) { bad.push(`${s.n}: ${a === s.p ? "from" : "to"} at ${x.toFixed(1)},${z.toFixed(1)}`); break; } } from = q; } }
      return [...new Set(bad)];
    },
    /** For tests: how deep the legs and feet of people who use a chair are inside its seat, arms or wheels, in cm. */
    clash() {
      const out = {}, v = new THREE.Vector3(), boxes = (tub) => tub ? [[0, 0.42, 0.02, 0.24, 0.05, 0.24], [0, 0.57, -0.25, 0.2, 0.15, 0.03]] : [[0, 0.45, 0.02, 0.25, 0.045, 0.24], [0.29, 0.6, 0.02, 0.03, 0.08, 0.13], [-0.29, 0.6, 0.02, 0.03, 0.08, 0.13], [0, 0.86, -0.27, 0.225, 0.3, 0.04]];
      for (const [n, b] of [["You", me], ...[...people.values()].map((s) => [s.agent.name, s.body])]) { if (!b.root.visible || (b.pose !== "stand" && b.pose !== "walk" && b.knees === null)) continue; b.root.updateMatrixWorld(true);
        for (const c of office.moving) { if (c.off || Math.hypot(c.x - b.root.position.x, c.z - b.root.position.z) > 1.3) continue; const cx = c.x - Math.sin(c.ry) * c.o, cz = c.z - Math.cos(c.ry) * c.o, si = Math.sin(c.ry), co = Math.cos(c.ry);
          b.hips.traverse((m) => { const g = m.geometry?.attributes?.position; if (!g || m.isSprite || m === b.tag) return; for (let i = 0; i < g.count; i += 3) { v.fromBufferAttribute(g, i).applyMatrix4(m.matrixWorld); const dx = v.x - cx, dz = v.z - cz, x = dx * co - dz * si, z = dx * si + dz * co; for (const [bx, by, bz, w, h, d] of boxes(c.kind === "tub")) { const deep = Math.min(w - Math.abs(x - bx), h - Math.abs(v.y - by), d - Math.abs(z - bz)) * 100; if (deep > (out[n]?.[0] ?? 1.5)) out[n] = [+deep.toFixed(1), c.kind, +c.o.toFixed(2), b.path[0]?.act ?? (b.path[0]?.keep ? "step" : b.knees !== null || b.path[0]?.chair ? "sit" : b.walking ? "walk" : "still"), +by]; } } }); } }
      return out;
    },
    /** For tests: the closest two people who are on their feet, and anyone inside a wall or table. */
    crowd() { const up = [{ n: "You", p: me.root.position, on: !seat && !me.walking }, ...[...people.values()].filter((s) => upright(s) && (!s.body.path[0] || plain(s.body.path[0]))).map((s) => ({ n: s.agent.name, p: s.body.root.position, on: s.body.walking }))]; let min = [9]; up.forEach((a, i) => up.slice(i + 1).forEach((b) => { const d = Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z); if (d < min[0]) min = [+d.toFixed(2), a.n, b.n]; })); return { min, inside: up.filter((a) => a.on && office.colliders.some((c) => a.p.x > c.x1 && a.p.x < c.x2 && a.p.z > c.z1 && a.p.z < c.z2)).map((a) => a.n), held: [...people.values()].filter((s) => s.body.hold).map((s) => s.agent.name) }; },
    depthAt: (x, z, id) => +depth(x, z, seatOf(people.get(id).place), id).toFixed(3),
    stats: () => ({ fps, quality, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, places: Object.fromEntries([...people.values()].map((s) => [s.agent.name, [s.place.join(" "), s.body.walking, ...s.body.root.position.toArray().map((n) => +n.toFixed(1)), s.body.path.length]])), me: [seat?.key ?? "", me.pose, onStage, watching, act?.kind ?? ""], at: you.toArray().map((n) => +n.toFixed(2)) }),
  };
  return api;
}
