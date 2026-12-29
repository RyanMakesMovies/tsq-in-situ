import * as T from './vendor/three.min.js';
// Same ?v= as this file, so a cached older copy is never used.
const { buildCity, solids } = await import(`./city.js${new URL(import.meta.url).search}`);

// ---- Things you may want to adjust (feet) ----------------------------------
const SCREEN = { bottom: 30, height: 30, left: 62, right: 43 };
const LEFT_SHARE = 1176 / 1992;       // left panel's share of the combined clip
const EYE = 5.5;
// at: [x, z] standing position, look: [x, y, z] target. fov and tall are the
// least degrees to show across and up, so a view fits any window shape.
const VIEWS = [
  { name: 'Sweet spot', at: [47.7, 41.6], look: [-1, 22.4, 1.2], fov: 60, tall: 58 },
  { name: 'Across 45th', at: [-31, 62], look: [-27, 38, 0], fov: 86 },
  { name: 'Across Broadway', at: [100, -21.5], look: [0, 37, -21.5], fov: 62 },
  { name: 'Under the corner', at: [22, 14], look: [-3, 38, -3], fov: 100 },
  { name: 'Down the block', at: [120, 170], look: [-8, 38, 0], fov: 48 },
];
const AREA = { x: [-190, 300], z: [-245, 300] };
const WALK_SPEED = 16, LOOK_SPEED = 1.1;
// -----------------------------------------------------------------------------

const $ = id => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const rad = Math.PI / 180, clamp = T.MathUtils.clamp;

function makeScreens(video) {
  const tex = new T.VideoTexture(video);
  tex.colorSpace = T.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = T.LinearMipmapLinearFilter; tex.magFilter = T.LinearFilter;
  tex.anisotropy = 8;
  const mat = new T.MeshBasicMaterial({ map: tex, fog: false, toneMapped: false });
  const y = SCREEN.bottom + SCREEN.height / 2, g = new T.Group();
  const panel = (w, u0, u1) => {
    const geo = new T.PlaneGeometry(w, SCREEN.height), uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, u0 + uv.getX(i) * (u1 - u0));
    return new T.Mesh(geo, mat);
  };
  // Both panels sample one video frame, so they cannot drift apart.
  const L = panel(SCREEN.left, 0, LEFT_SHARE - .0003);
  L.position.set(-SCREEN.left / 2, y, 0);
  const R = panel(SCREEN.right, LEFT_SHARE + .0003, 1);
  R.rotation.y = Math.PI / 2; R.position.set(0, y, -SCREEN.right / 2);
  g.add(L, R);
  return g;
}

function collide(p) {
  const r = 2.5;
  p.x = clamp(p.x, ...AREA.x); p.z = clamp(p.z, ...AREA.z);
  for (const poly of solids) {
    let inside = false, best = Infinity, bx = 0, bz = 0;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [ax, az] = poly[j], [cx, cz] = poly[i];
      if ((az > p.z) !== (cz > p.z) && p.x < (cx - ax) * (p.z - az) / (cz - az) + ax) inside = !inside;
      const dx = cx - ax, dz = cz - az;
      const t = clamp(((p.x - ax) * dx + (p.z - az) * dz) / (dx * dx + dz * dz), 0, 1);
      const qx = ax + dx * t, qz = az + dz * t, d = Math.hypot(p.x - qx, p.z - qz);
      if (d < best) { best = d; bx = qx; bz = qz; }
    }
    if (inside || best < r) {
      let nx = p.x - bx, nz = p.z - bz; const n = Math.hypot(nx, nz) || 1, k = (inside ? -1 : 1) * r / n;
      p.x = bx + nx * k; p.z = bz + nz * k;
    }
  }
}
const pathClear = (a, b) => {
  for (let i = 1; i < 60; i++) {
    const p = { x: a.x + (b.x - a.x) * i / 60, z: a.z + (b.z - a.z) * i / 60 }, q = { ...p };
    collide(q); if (Math.hypot(p.x - q.x, p.z - q.z) > .01) return false;
  }
  return true;
};

function stick(el) {
  const knob = el.firstElementChild, v = { x: 0, y: 0 };
  let id = null;
  const set = e => {
    const b = el.getBoundingClientRect(), R = b.width * .36;
    let x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2;
    const d = Math.hypot(x, y), m = Math.min(d, R);
    if (d) { x *= m / d; y *= m / d; }
    knob.style.transform = `translate(${x}px,${y}px)`;
    const f = Math.max(0, m / R - .1) / .9;       // small dead zone
    v.x = d ? x / m * f : 0; v.y = d ? y / m * f : 0;
  };
  const end = () => { id = null; v.x = v.y = 0; knob.style.transform = ''; el.classList.remove('on'); };
  el.addEventListener('pointerdown', e => {
    if (id !== null) return;
    e.preventDefault(); id = e.pointerId; el.setPointerCapture(id); el.classList.add('on'); set(e);
  });
  el.addEventListener('pointermove', e => { if (e.pointerId === id) set(e); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, e => { if (e.pointerId === id) end(); });
  addEventListener('blur', end);
  return v;
}

const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function player(video) {
  const play = $('play'), scrub = $('scrub'), time = $('time');
  let dragging = false, resume = false, shown = '';
  const go = () => video.play().catch(() => {});
  const sync = () => {
    const p = video.paused && !(dragging && resume);
    play.classList.toggle('paused', p); play.setAttribute('aria-label', p ? 'Play' : 'Pause');
  };
  video.addEventListener('play', sync); video.addEventListener('pause', sync);
  play.onclick = () => video.paused ? go() : video.pause();
  $('restart').onclick = () => { video.currentTime = 0; go(); };
  const length = () => video.duration || 0;
  const measure = () => { scrub.max = length(); };
  video.addEventListener('durationchange', measure); measure();
  const begin = () => { if (!dragging) { dragging = true; resume = !video.paused; video.pause(); } };
  const finish = () => { if (dragging) { dragging = false; if (resume) go(); sync(); } };
  scrub.addEventListener('pointerdown', begin);
  scrub.addEventListener('input', () => { video.currentTime = Math.min(+scrub.value, length() - .02); });
  for (const n of ['pointerup', 'pointercancel', 'change']) scrub.addEventListener(n, finish);
  go().then(sync);
  return () => {
    if (!dragging) scrub.value = video.currentTime;
    const t = `${clock(video.currentTime)} / ${clock(length())}`;
    if (t !== shown) time.textContent = shown = t;
  };
}

function loadVideo(url) {
  const v = document.createElement('video');
  Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'auto', className: 'vid' });
  v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
  document.body.append(v);
  return new Promise((ok, no) => {
    v.onloadeddata = () => { v.onloadeddata = v.onerror = null; ok(v); };
    v.onerror = () => { v.remove(); no(new Error('This browser could not play the video.')); };
    v.src = url; v.load();
  });
}

// clips: [{ id, name }], first: index to open with, load(i): promise of a video URL
export async function start({ clips, first, url, load }) {
  let renderer;
  try { renderer = new T.WebGLRenderer({ antialias: true }); }
  catch { throw new Error('This preview needs WebGL, which is turned off or unavailable in this browser.'); }
  let video;
  try { video = await loadVideo(url); } catch (e) { renderer.dispose(); throw e; }

  const scene = new T.Scene();
  scene.background = new T.Color(0x070b14); scene.fog = new T.Fog(0x070b14, 120, 1100);
  const camera = new T.PerspectiveCamera(50, 1, .5, 3000);
  camera.rotation.order = 'YXZ';
  scene.add(buildCity(), makeScreens(video));
  $('stage').append(renderer.domElement);

  const pose = { x: 0, z: 0, yaw: 0, pitch: 0, fov: 60 };
  const fovOf = v => {
    const across = 2 * Math.atan(Math.tan((v.tall ?? 0) * rad / 2) * innerWidth / Math.max(innerHeight, 1)) / rad;
    return clamp(Math.max(v.fov, across), 25, 105);
  };
  const poseOf = v => {
    const dx = v.look[0] - v.at[0], dz = v.look[2] - v.at[1];
    return { x: v.at[0], z: v.at[1], yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(v.look[1] - EYE, Math.hypot(dx, dz)), fov: fovOf(v) };
  };
  Object.assign(pose, poseOf(VIEWS[0]));

  // Viewpoint buttons, plus matching rings on the ground.
  const markers = [], hits = [];
  let current = 0, lastView = 0, slow = 1, trip = null, onScreen = true, held = false;
  const select = i => {
    current = i; if (i >= 0) lastView = i;
    [...$('views').children].forEach((b, k) => b.setAttribute('aria-pressed', k === i));
  };
  const goTo = i => {
    const to = poseOf(VIEWS[i]), from = { ...pose };
    to.yaw = from.yaw + Math.atan2(Math.sin(to.yaw - from.yaw), Math.cos(to.yaw - from.yaw));
    select(i);
    if (reduced.matches || !pathClear(from, to)) {
      trip = null; $('fade').classList.add('on');
      const mine = trip = { cut: true };
      setTimeout(() => { if (trip === mine) { Object.assign(pose, to); trip = null; } $('fade').classList.remove('on'); }, 220);
    } else trip = { from, to, t: 0, len: clamp(Math.hypot(to.x - from.x, to.z - from.z) / 70, .6, 2.2) };
  };
  // Popout menus: one open at a time, closed by choosing, clicking away or Esc.
  const menus = [...document.querySelectorAll('.menu')].map(btn => ({ btn, pop: $(btn.getAttribute('aria-controls')) }));
  const openMenu = which => menus.forEach(({ btn, pop }) => {
    if (btn !== which && pop.contains(document.activeElement)) btn.focus();
    pop.hidden = btn !== which; btn.setAttribute('aria-expanded', btn === which);
  });
  menus.forEach(({ btn, pop }) => { btn.onclick = () => openMenu(pop.hidden ? btn : null); });
  addEventListener('keydown', e => { if (e.key === 'Escape') openMenu(null); });
  addEventListener('pointerdown', e => { if (!menus.some(m => m.btn.contains(e.target) || m.pop.contains(e.target))) openMenu(null); });
  addEventListener('blur', () => openMenu(null));
  VIEWS.forEach((v, i) => {
    const b = document.createElement('button'); b.textContent = v.name; b.onclick = () => { openMenu(null); goTo(i); }; $('views').append(b);
    const m = new T.Group(), mat = new T.MeshBasicMaterial({ color: 0xffb020, side: T.DoubleSide, fog: false });
    const ring = new T.Mesh(new T.RingGeometry(2.6, 3.2, 40), mat); ring.rotation.x = -Math.PI / 2; ring.position.y = .1;
    const post = new T.Mesh(new T.CylinderGeometry(.08, .08, 3, 6), mat); post.position.y = 1.5;
    const hit = new T.Mesh(new T.CylinderGeometry(4, 4, 7, 10), new T.MeshBasicMaterial()); hit.material.visible = false; hit.position.y = 3; hit.userData.i = i;
    m.add(ring, post, hit); m.position.set(v.at[0], 0, v.at[1]); scene.add(m); markers.push(m); hits.push(hit);
  });
  select(0);

  const ray = new T.Raycaster(), canvas = renderer.domElement;
  const pick = e => {
    const b = canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), camera);
    return ray.intersectObjects(hits.filter((_, i) => markers[i].visible))[0]?.object.userData.i;
  };
  canvas.addEventListener('click', e => { const i = pick(e); if (i !== undefined) goTo(i); });
  canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') canvas.style.cursor = pick(e) === undefined ? '' : 'pointer'; });

  const walk = stick($('walk')), look = stick($('look'));
  const keys = new Set();
  const used = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  for (const n of ['keydown', 'keyup']) addEventListener(n, e => { slow = e.shiftKey ? .15 : 1; });
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === $('scrub') || !used.includes(e.code)) return;
    e.preventDefault(); keys.add(e.code);
  });
  addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); slow = 1; });
  const axis = (a, b) => keys.has(b) - keys.has(a);

  let zoomTo = null;
  const zoom = f => { zoomTo = clamp((zoomTo ?? pose.fov) * f, 25, 105); if (trip?.to) trip.to.fov = zoomTo; };
  $('zoomIn').onclick = () => zoom(1 / 1.2); $('zoomOut').onclick = () => zoom(1.2);
  $('full').onclick = () => video.pause();
  if (self === top) $('full').hidden = true;

  const resize = () => {
    const w = innerWidth, h = innerHeight; if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false); camera.aspect = w / h;
    if (current >= 0 && !trip) { pose.fov = fovOf(VIEWS[current]); zoomTo = null; }
  };
  addEventListener('resize', resize); resize();

  const updateBar = player(video);

  // Content menu. The old clip keeps playing until the new one has arrived.
  const note = $('note');
  let playing = first, wanted = first;
  const showClip = () => {
    [...$('content').children].forEach((b, k) => b.setAttribute('aria-pressed', k === playing));
    const u = new URL(location.href); u.searchParams.set('clip', clips[playing].id); $('full').href = u.href;
  };
  const swap = async i => {
    openMenu(null); wanted = i; note.textContent = '';
    if (i === playing) return;
    const wait = setTimeout(() => { if (wanted === i) note.textContent = `Loading ${clips[i].name}`; }, 150);
    try {
      const next = await load(i); clearTimeout(wait);
      if (wanted !== i) return;
      video.src = next; playing = i; showClip(); note.textContent = '';
      if (onScreen) await video.play().catch(() => {}); else held = true;
    } catch (e) {
      if (wanted === i) { wanted = playing; note.textContent = e.message; setTimeout(() => { if (wanted === playing) note.textContent = ''; }, 6000); }
    } finally { clearTimeout(wait); }
  };
  clips.forEach((c, i) => {
    const b = document.createElement('button'); b.textContent = c.name; b.onclick = () => swap(i); $('content').append(b);
  });
  showClip();

  // Debug panel: add ?dev to the URL, or press the ` key. Shows the current view
  // as a line that can be pasted over an entry in VIEWS.
  const dev = $('dev'), devText = dev.firstElementChild, devCopy = dev.lastElementChild;
  dev.hidden = !new URLSearchParams(location.search).has('dev');
  addEventListener('keydown', e => { if (e.code === 'Backquote' && !e.repeat) dev.hidden = !dev.hidden; });
  const r1 = n => +n.toFixed(1);
  const viewLine = () => {
    const d = Math.max(20, Math.hypot(pose.x, pose.z));   // aim point, about as far away as the corner
    const look = [pose.x - Math.sin(pose.yaw) * d, EYE + Math.tan(pose.pitch) * d, pose.z - Math.cos(pose.yaw) * d];
    return `{ name: '${VIEWS[lastView].name}', at: [${r1(pose.x)}, ${r1(pose.z)}], look: [${look.map(r1).join(', ')}], fov: ${r1(pose.fov)}, tall: ${r1(camera.fov)} },`;
  };
  const updateDev = () => {
    const t = `x ${r1(pose.x)} ft   z ${r1(pose.z)} ft   ${r1(Math.hypot(pose.x, pose.z))} ft from corner\nHold Shift with the keys to move slowly\n\n${viewLine()}`;
    if (devText.textContent !== t) devText.textContent = t;
  };
  devCopy.onclick = async () => {
    const line = viewLine();
    let ok = true;
    try { await navigator.clipboard.writeText(line); } catch {
      // Embedded pages are often refused the clipboard, so fall back to a selection.
      const a = document.createElement('textarea'); a.value = line; document.body.append(a); a.select();
      ok = document.execCommand('copy'); a.remove();
    }
    devCopy.textContent = ok ? 'Copied' : 'Select the text to copy';
    setTimeout(() => { devCopy.textContent = 'Copy view'; }, 1500);
  };

  const step = dt => {
    const lx = clamp(look.x + axis('ArrowLeft', 'ArrowRight'), -1, 1), ly = clamp(look.y + axis('ArrowUp', 'ArrowDown'), -1, 1);
    const wx = clamp(walk.x + axis('KeyA', 'KeyD'), -1, 1), wy = clamp(walk.y + axis('KeyW', 'KeyS'), -1, 1);
    if (trip?.to) {
      if (lx || ly || wx || wy) trip = null;      // the visitor takes over
      else {
        trip.t = Math.min(trip.t + dt / trip.len, 1);
        const k = trip.t * trip.t * (3 - 2 * trip.t);
        for (const n in trip.to) pose[n] = trip.from[n] + (trip.to[n] - trip.from[n]) * k;
        zoomTo = null;
        if (trip.t === 1) trip = null;
      }
    }
    if (zoomTo !== null) { pose.fov += (zoomTo - pose.fov) * Math.min(1, dt * 12); if (Math.abs(zoomTo - pose.fov) < .05) zoomTo = null; }
    if (lx || ly) {
      const s = LOOK_SPEED * pose.fov / 60 * dt * slow;
      pose.yaw -= lx * Math.abs(lx) * s; pose.pitch = clamp(pose.pitch - ly * Math.abs(ly) * s, -.6, 1.35);
    }
    if (wx || wy) {
      const c = Math.cos(pose.yaw), s = Math.sin(pose.yaw), d = WALK_SPEED * dt * slow, n = Math.max(1, Math.hypot(wx, wy));
      pose.x += (wx * c + wy * s) * d / n; pose.z += (-wx * s + wy * c) * d / n;
      collide(pose);
    }
    if (current >= 0 && !trip && Math.hypot(pose.x - VIEWS[current].at[0], pose.z - VIEWS[current].at[1]) > 3) select(-1);
    camera.position.set(pose.x, EYE, pose.z); camera.rotation.set(pose.pitch, pose.yaw, 0);
    // fov is horizontal; portrait frames are capped so they do not distort.
    camera.fov = Math.min(2 * Math.atan(Math.tan(pose.fov * rad / 2) / camera.aspect) / rad, Math.max(74, pose.fov * .8));
    camera.updateProjectionMatrix();
    markers.forEach((m, i) => { m.visible = Math.hypot(pose.x - VIEWS[i].at[0], pose.z - VIEWS[i].at[1]) > 9; });
  };

  // Idle when scrolled out of view, so the host page stays smooth.
  let last = 0;
  const frame = now => {
    const dt = Math.min((now - last) / 1000, .05); last = now;
    step(dt); updateBar(); renderer.render(scene, camera);
    if (!dev.hidden) updateDev();
  };
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting === onScreen) return;
    onScreen = e.isIntersecting;
    if (!onScreen) { held = !video.paused; video.pause(); renderer.setAnimationLoop(null); }
    else { if (held) video.play().catch(() => {}); renderer.setAnimationLoop(frame); }
  }).observe($('stage'));
  step(0); renderer.render(scene, camera);
  renderer.setAnimationLoop(frame);
}
