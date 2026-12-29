// Runs the 3D office: camera, walking, clicking, and moving the employees around.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { buildOffice } from "./rooms.js";
import { Person, YOU } from "./people.js";

const REST_AFTER = 45; // seconds without work before someone takes a break

/** A small picture of each look, made once from the real 3D people. */
let pictures;
export function portraits() {
  if (pictures) return pictures;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(220, 220); r.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, 0.1, 10), light = new THREE.DirectionalLight("#fff4e2", 1.6);
  light.position.set(2, 3, 4); scene.add(light, new THREE.HemisphereLight("#ffffff", "#b5a898", 2.2)); camera.position.set(0.14, 1.68, 1.12); camera.lookAt(0, 1.6, 0);
  pictures = [0, 1, 2, 3, 4].map((look) => {
    const p = new Person(look, ""); p.tag.visible = false; p.mood = "happy"; p.update(0.01); p.nextBlink = 99; p.update(0.4); scene.add(p.root); r.render(scene, camera);
    const url = r.domElement.toDataURL("image/png"); p.dispose(); return url;
  });
  r.dispose(); r.forceContextLoss();
  return pictures;
}

export function createOffice(canvas, { onPerson, onScreen, onNear, onPraise }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(); scene.background = new THREE.Color("#dfe7e8");
  const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.42; pmrem.dispose();
  scene.add(new THREE.HemisphereLight("#ffffff", "#b5a898", 1.15));
  const sun = new THREE.DirectionalLight("#fff4e2", 1.1); sun.position.set(6, 10, 4); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 60); camera.rotation.order = "YXZ"; camera.position.set(0, 1.62, 12.6);
  const office = buildOffice(scene);

  // ---- You ----
  let yaw = 0, pitch = -0.02;
  const you = new THREE.Vector3(0, 1.62, 12.6); // your eyes
  const me = new Person(YOU, "You"); me.tag.visible = false; me.root.position.set(0, 0, 12.6); me.root.rotation.y = me.face = Math.PI; scene.add(me.root);
  let behind = true, seat = null, onStage = false, talkUntil = 0, listening = false;
  /** Sit on the nearest free chair, or stand up again. Returns what happened. */
  function sit() {
    if (onStage) return "stage";
    if (seat) { stand(); return "stood"; }
    const taken = new Set([...people.values()].map((s) => s.place.join(" ")));
    const all = [...Object.entries(office.seats).flatMap(([room, list]) => list.map((c, i) => ({ c, room, key: `${room} ${i}` }))), ...office.extraSeats.map((c) => ({ c, room: "rest", key: "" }))];
    const owned = new Set([...people.values()].map((s) => `desk ${s.desk}`));
    const free = all.filter((x) => !taken.has(x.key) && !owned.has(x.key)).map((x) => ({ ...x, d: Math.hypot(x.c.x - you.x, x.c.z - you.z) })).sort((a, b) => a.d - b.d)[0];
    if (!free || free.d > (data.meeting && free.room === "meeting" ? 6 : 2.6)) return "far";
    goal = null; seat = { ...free, back: [you.x, you.z] }; you.x = free.c.x; you.z = free.c.z;
    // Turn the camera to where it can see you best: from the front, or from the side at a desk.
    const front = free.c.ry, ways = behind ? (free.room === "desk" ? [2, -2, 2.6, -2.6] : [0.45, -0.45, 1, -1, 1.7, -1.7]) : [Math.PI];
    const best = ways.map((w) => ({ w: front + w, far: roomBehind(front + w, -0.12) })).reduce((a, b) => (b.far > a.far + 0.3 ? b : a)).w;
    yaw = view.yaw + Math.atan2(Math.sin(best - view.yaw), Math.cos(best - view.yaw)); pitch = -0.12;
    return "sat";
  }
  function stand() { if (!seat) return; [you.x, you.z] = seat.back; seat = null; }
  /** How far the camera can move back in this direction before it meets a wall. */
  function roomBehind(way, tilt) {
    const fx = -Math.sin(way) * Math.cos(tilt), fz = -Math.cos(way) * Math.cos(tilt);
    let far = 0;
    while (far < 2.5) {
      const x = you.x - fx * (far + 0.3), z = you.z - fz * (far + 0.3);
      if (office.colliders.some((c) => c.tall && x > c.x1 - 0.12 && x < c.x2 + 0.12 && z > c.z1 - 0.12 && z < c.z2 + 0.12)) break;
      far += 0.1;
    }
    return far < 0.8 ? 0 : far;
  }
  /** Your body, and the camera: through your eyes, behind you, or in front of the stage. */
  function moveYou(dt, dx, dz) {
    const walking = Math.hypot(dx, dz) > 0.0005;
    you.y += ((seat ? 1.24 : 1.62) - you.y) * Math.min(1, dt * 7);
    me.root.position.set(you.x, 0, you.z);
    me.pose = onStage ? "stand" : seat ? { desk: "type", meeting: "sit", rest: "coffee" }[seat.room] : walking ? "walk" : "stand";
    if (onStage) me.face = office.stage.ry; else if (seat) me.face = seat.c.ry; else if (walking) me.face = Math.atan2(dx, dz); else if (selected !== null) me.face = view.yaw + Math.PI;
    me.talking = listening || clock < talkUntil; me.mood = "happy"; me.update(dt);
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
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY;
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
    const to = floorPoint(), hit = hitAt(e);
    clearTimeout(waiting);
    if (hit?.head) return onPraise(hit.person.agent.id);
    if (!to || hit) return;
    // A turned arrow walks you 3 meters that way from where you stand, also sideways or back.
    if (onStage) return;
    stand();
    const p = you;
    goal = turn ? { x: p.x - Math.sin(to.yaw) * 3, z: p.z - Math.cos(to.yaw) * 3, left: 12 } : { ...to, left: 12 };
    turn = 0;
    yaw = view.yaw + Math.atan2(Math.sin(to.yaw - view.yaw), Math.cos(to.yaw - view.yaw)); pitch = -0.06;
    mouse = new THREE.Vector2(0, -0.35); // the view turns, so the arrow now points straight ahead
  });
  function hitAt(e) {
    ray.setFromCamera(aim(e), camera);
    const staff = [...people.values()], hit = ray.intersectObjects([...staff.map((s) => s.body.target), ...office.desks.map((d) => d.screen)])[0];
    if (!hit || hit.distance > 9) return null;
    const person = staff.find((s) => s.body.target === hit.object), desk = office.desks.findIndex((d) => d.screen === hit.object);
    return { person, head: Boolean(person && hit.point.y > person.body.head.getWorldPosition(new THREE.Vector3()).y - 0.06), owner: staff.find((s) => s.desk === desk) };
  }
  let waiting; // a click on a person waits a moment, because a double-click on the head means "well done"
  function pick(e) {
    const hit = hitAt(e);
    if (!hit) return;
    const { person, owner } = hit;
    clearTimeout(waiting);
    if (person) waiting = setTimeout(() => onPerson(person.agent.id), hit.head ? 300 : 0); else if (owner) onScreen(owner.agent.id);
  }
  const free = (x, z) => !office.colliders.some((c) => { const nx = Math.max(c.x1, Math.min(x, c.x2)), nz = Math.max(c.z1, Math.min(z, c.z2)); return (x - nx) ** 2 + (z - nz) ** 2 < 0.27 ** 2; });

  // ---- Employees ----
  const people = new Map();
  let data = { agents: [], jobs: [], meeting: false }, selected = null, clock = 0, boardKey = null, pondering = null;
  const seatFor = (s) => {
    if (data.meeting) return ["meeting", s.order];
    if (s.busy || clock - s.lastWork < REST_AFTER) return ["desk", s.desk];
    return ["rest", s.order];
  };
  const settle = (s) => { const seat = office.seats[s.place[0]][s.place[1]]; s.body.root.position.set(seat.x, 0, seat.z); s.body.face = seat.ry; s.body.pose = "sit"; };
  function send(s) {
    if (s.body.walking || selected === s.agent.id || s.body.talking) return;
    const next = seatFor(s);
    if (next[0] === s.place[0] && next[1] === s.place[1]) return;
    const from = office.seats[s.place[0]][s.place[1]], to = office.seats[next[0]][next[1]];
    s.place = next; s.body.speed = next[0] === "meeting" ? 2.6 : 1.45; // nobody is late for a meeting
    s.body.walk([...from.out, from.hall, to.hall, ...[...to.out].reverse(), [to.x, to.z]], () => settle(s));
  }
  /** Called with fresh data from the server. */
  function update(state, screenFor) {
    data = state;
    for (const [id, s] of people) if (!state.agents.some((a) => a.id === id && a.look === s.agent.look)) { s.body.dispose(); people.delete(id); }
    state.agents.forEach((agent, order) => {
      let s = people.get(agent.id);
      if (!s) {
        const used = new Set([...people.values()].map((p) => p.desk)), desk = office.desks.findIndex((_, i) => !used.has(i));
        s = { agent, desk, order, place: ["desk", desk], lastWork: clock, body: new Person(agent.look ?? order, agent.name) };
        people.set(agent.id, s); scene.add(s.body.root); settle(s); s.body.root.rotation.y = s.body.face;
      }
      s.agent = agent; s.order = order;
      const info = screenFor(agent.id);
      s.worried = info.worried; s.busy = info.live; if (info.live) s.lastWork = clock;
      s.body.setTag(agent.name, info.live ? "Working" : data.meeting ? "In the meeting" : s.place[0] === "rest" ? "On a break" : agent.role[0].toUpperCase() + agent.role.slice(1));
      const key = JSON.stringify([agent.name, info]);
      if (s.screenKey !== key) { s.screenKey = key; paint(office.desks[s.desk], agent, info); }
    });
    const board = state.jobs.slice(0, 4).map((j) => `${j.title.slice(0, 36)}: ${j.running ? "in progress" : j.steps.some((x) => x.status === "failed") ? "needs help" : "ready"}`);
    if (boardKey !== board.join()) { boardKey = board.join(); office.writeBoard(board.length ? board : ["No work yet"]); }
    const taken = new Set([...people.values()].map((p) => p.desk));
    office.desks.forEach((d, i) => { if (!taken.has(i) && d.shown !== "off") { const g = d.canvas.getContext("2d"); g.fillStyle = "#0c1013"; g.fillRect(0, 0, 512, 300); d.texture.needsUpdate = true; d.shown = "off"; } });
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
  let quality = Math.min(devicePixelRatio, 1.5), slow = 0, fast = 0, last = performance.now(), near = null, frames = 0, since = last, fps = 0;
  const resize = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; renderer.setPixelRatio(quality); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 75 : 62; camera.updateProjectionMatrix(); };
  new ResizeObserver(resize).observe(canvas); resize();
  function frame(now) {
    const raw = (now - last) / 1000, dt = Math.min(raw, 0.05); last = now; clock += dt;
    if (raw < 0.5) { slow = raw > 0.03 ? slow + 1 : Math.max(0, slow - 1); fast = raw < 0.018 ? fast + 1 : 0; }
    if (slow > 40 && quality > 0.6) { quality = Math.max(0.6, quality - 0.2); slow = 0; resize(); }
    frames++; if (now - since > 1000) { fps = Math.round((frames * 1000) / (now - since)); frames = 0; since = now; }

    if (keys.has("al")) turn += dt * 1.9; if (keys.has("ar")) turn -= dt * 1.9;
    if (keys.has("tl")) yaw += dt * 1.9; if (keys.has("tr")) yaw -= dt * 1.9;
    const k = 1 - Math.exp(-dt * 18); view.yaw += (yaw - view.yaw) * k; view.pitch += (pitch - view.pitch) * k;
    const f = (keys.has("f") ? 1 : 0) - (keys.has("b") ? 1 : 0), r = (keys.has("r") ? 1 : 0) - (keys.has("l") ? 1 : 0), p = you;
    const sx = p.x, sz = p.z;
    if ((f || r) && !onStage) { goal = null; stand(); }
    if (goal) {
      const dx = goal.x - p.x, dz = goal.z - p.z, d = Math.hypot(dx, dz), step = Math.min(d, 2.6 * dt), x = p.x + (dx / d) * step, z = p.z + (dz / d) * step, before = p.x + p.z * 1000;
      if (d > 0.05 && free(x, p.z)) p.x = x; if (d > 0.05 && free(p.x, z)) p.z = z;
      goal.left -= dt; if (d <= 0.05 || goal.left < 0 || before === p.x + p.z * 1000) goal = null; // arrived, or stopped by a wall or furniture
    }
    const spot = goal || drag || onStage ? null : floorPoint(); arrow.visible = Boolean(spot);
    if (spot) { arrow.position.x = spot.x; arrow.position.z = spot.z; arrow.rotation.y = spot.yaw; }
    if ((f || r) && !onStage) {
      const v = (2.9 * dt) / Math.hypot(f, r), x = p.x + (-Math.sin(yaw) * f + Math.cos(yaw) * r) * v, z = p.z + (-Math.cos(yaw) * f - Math.sin(yaw) * r) * v;
      if (free(x, p.z)) p.x = x; if (free(p.x, z)) p.z = z;
    }
    moveYou(dt, p.x - sx, p.z - sz);

    let best = null, bestD = 2.6;
    for (const s of people.values()) {
      send(s);
      const d = s.body.root.position.distanceTo(new THREE.Vector3(p.x, 0, p.z));
      if (d < bestD) { best = s.agent.id; bestD = d; }
      s.body.lookAt = selected === s.agent.id || (data.meeting && s.place[0] === "meeting") || (d < 1.9 && !s.busy) ? p : null;
      if (!s.body.walking) s.body.pose = s.place[0] === "desk" && s.busy && selected !== s.agent.id ? "type" : s.place[0] === "rest" && selected !== s.agent.id ? "coffee" : "sit";
      s.body.mood = s.body.talking ? (s.worried ? "worried" : "happy") : pondering === s.agent.id || pondering === "all" ? "thinking" : s.worried ? "worried" : "neutral";
      if (!s.body.walking) { // turn the shoulders toward you while talking, as far as the chair allows
        const home = office.seats[s.place[0]][s.place[1]].ry, t = s.body.root.position, turn = Math.atan2(p.x - t.x, p.z - t.z) - home;
        s.body.face = selected === s.agent.id ? home + Math.max(-0.95, Math.min(0.95, Math.atan2(Math.sin(turn), Math.cos(turn)))) : home;
      }
      s.body.tag.visible = d < 9;
      s.body.update(dt);
    }
    if (best !== near) { near = best; onNear(near); }
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(frame);

  return {
    update,
    goTo(name) { goal = null; seat = null; const [x, z, a] = office.spots[name]; you.set(x, 1.62, z); me.root.rotation.y = me.face = a + Math.PI; yaw = view.yaw = a; pitch = view.pitch = -0.04; },
    /** Go and stand next to someone, wherever they are. */
    visit(id) {
      const s = people.get(id); if (!s) return;
      seat = null;
      const chair = office.seats[s.place[0]][s.place[1]], sides = s.place[0] === "desk" ? [1.7, -1.7, 2.3, -2.3, 3.1] : [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, 3.1];
      for (const r of [1.35, 1.7, 1.1]) for (const a of sides) {
        const x = chair.x + Math.sin(chair.ry + a) * r, z = chair.z + Math.cos(chair.ry + a) * r;
        if (!free(x, z)) continue;
        goal = null; you.set(x, 1.62, z); yaw = view.yaw = Math.atan2(x - chair.x, z - chair.z); pitch = view.pitch = -0.2;
        return;
      }
    },
    select(id) { selected = id; },
    thinking(id) { pondering = id; },
    sit, get sitting() { return Boolean(seat); },
    /** Switch between seeing yourself and looking through your own eyes. */
    toggleView() { behind = !behind; if (onStage) { yaw = view.yaw = office.stage.ry + Math.PI; pitch = view.pitch = -0.08; } return behind; },
    /** Your character talks while the microphone is on, or for a moment after you type. */
    youTalk(on, seconds = 0) { listening = on; if (seconds) talkUntil = clock + seconds; },
    /** Present a slide on the meeting room screen. Null ends the presentation. */
    present(slide) {
      office.showSlide(slide);
      if (slide && !onStage) { onStage = true; seat = goal = null; behind = true; you.set(office.stage.x, 1.62, office.stage.z); }
      else if (!slide && onStage) { onStage = false; this.goTo("meeting"); }
    },
    hands(ids) { for (const [id, s] of people) s.body.handUp = ids.has(id); },
    cheer(id) { const s = people.get(id); if (s) s.body.joy = 6; },
    talking(id, on) { const s = people.get(id); if (s) s.body.talking = on; },
    isFemale: (id) => people.get(id)?.body.look.female ?? true,
    look(id) { const s = people.get(id); if (!s) return; const t = s.body.root.position; yaw = Math.atan2(you.x - t.x, you.z - t.z); yaw = view.yaw + Math.atan2(Math.sin(yaw - view.yaw), Math.cos(yaw - view.yaw)); pitch = -0.12; },
    stats: () => ({ fps, quality, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, places: Object.fromEntries([...people.values()].map((s) => [s.agent.name, [s.place.join(" "), s.body.walking]])), at: you.toArray().map((n) => +n.toFixed(2)) }),
  };
}
