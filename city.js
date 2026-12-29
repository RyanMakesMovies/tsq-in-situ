// Wireframe surroundings. Units are feet. The origin is the building corner at
// street level: +x runs east along W 45th St, +z runs south. Footprints near the
// corner were scaled from the reference map; the rest is approximate massing.
import * as T from './vendor/three.min.js';

const BG = 0x070b14;
const buildings = [
  // [footprint, base, top, solid to walkers, brighter]
  [[[-205, -200], [-.5, -200], [-.5, -.5], [-205, -.5]], 0, 128, 1, 1],   // corner building podium
  [[[-190, -190], [-40, -190], [-40, -12], [-190, -12]], 128, 560, 0, 1], // its tower
  [[[-200, 70], [-13, 70], [20, 95], [14, 182], [14, 270], [-200, 270]], 0, 95, 1],
  [[[-160, 100], [-14, 100], [-14, 255], [-160, 255]], 95, 700],
  [[[112, 9], [320, 9], [320, -190], [112, -190]], 0, 170, 1],
  [[[150, -10], [300, -10], [300, -170], [150, -170]], 170, 330],
  [[[124, 77], [131, 69], [330, 69], [330, 262], [170, 262]], 0, 150, 1],
  [[[200, 90], [320, 90], [320, 240], [225, 240]], 150, 420],
  [[[-200, -262], [-22, -262], [-68, -455], [-200, -455]], 0, 210, 1],
  [[[112, -250], [320, -250], [320, -455], [112, -455]], 0, 300, 1],
  [[[-420, -515], [-85, -515], [-130, -700], [-420, -700]], 0, 330],
  [[[112, -515], [330, -515], [330, -700], [112, -700]], 0, 480],
  [[[-60, -590], [30, -590], [30, -700], [-80, -700]], 0, 260],
  [[[-200, 330], [14, 330], [14, 525], [-200, 525]], 0, 170],
  [[[-170, 350], [-10, 350], [-10, 500], [-170, 500]], 170, 390],
  [[[186, 330], [340, 330], [340, 525], [232, 525]], 0, 230],
  [[[104, 590], [170, 590], [192, 720], [104, 720]], 0, 360],
  [[[-220, 590], [14, 590], [14, 760], [-220, 760]], 0, 440],
  [[[250, 590], [420, 590], [420, 760], [280, 760]], 0, 520],
  [[[-420, -190], [-215, -190], [-215, -.5], [-420, -.5]], 0, 110, 1],
  [[[-640, -190], [-430, -190], [-430, -.5], [-640, -.5]], 0, 190],
  [[[-420, 70], [-210, 70], [-210, 270], [-420, 270]], 0, 130, 1],
  [[[-640, 70], [-430, 70], [-430, 270], [-640, 270]], 0, 260],
  [[[330, 9], [560, 9], [560, -190], [330, -190]], 0, 390],
  [[[340, 69], [560, 69], [560, 262], [340, 262]], 0, 300],
];

export const solids = buildings.filter(b => b[3]).map(b => b[0]);

export function buildCity() {
  const group = new T.Group();
  const sets = {};
  const seg = (set, ...p) => (sets[set] ??= []).push(...p);
  const path = (set, pts, close) => {
    for (let i = 0; i < pts.length - (close ? 0 : 1); i++) seg(set, ...pts[i], ...pts[(i + 1) % pts.length]);
  };

  // Buildings: dark faces hide what is behind them, lines go on top.
  const faces = [];
  for (const [fp, y0, y1, , bright] of buildings) {
    const ring = y => fp.map(([x, z]) => [x, y, z]);
    const main = bright ? 'edge' : 'mid';
    path(main, ring(y1), 1); if (y0) path(main, ring(y0), 1);
    for (let y = y0 + 26; y < y1 - 8; y += 26) path('faint', ring(y), 1);
    fp.forEach(([x, z], i) => {
      const [X, Z] = fp[(i + 1) % fp.length];
      seg(main, x, y0, z, x, y1, z);
      faces.push(x, y0, z, X, y0, Z, X, y1, Z, x, y0, z, X, y1, Z, x, y1, z);
      const n = Math.round(Math.hypot(X - x, Z - z) / 26);
      for (let k = 1; k < n; k++) {
        const a = x + (X - x) * k / n, b = z + (Z - z) * k / n;
        seg('faint', a, y0, b, a, y1, b);
      }
    });
    for (const t of T.ShapeUtils.triangulateShape(fp.map(p => new T.Vector2(...p)), []))
      for (const i of t) faces.push(fp[i][0], y1, fp[i][1]);
  }
  const fg = new T.BufferGeometry();
  fg.setAttribute('position', new T.Float32BufferAttribute(faces, 3));
  group.add(new T.Mesh(fg, new T.MeshBasicMaterial({ color: 0x0a101d, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 })));

  // Neighbouring signs, as empty frames.
  const south = (x0, x1, y0, y1, z = .3) => path('sign', [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], 1);
  const east = (z0, z1, y0, y1, x = .3) => path('sign', [[x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]], 1);
  const west = (z0, z1, y0, y1) => east(z0, z1, y0, y1, 111.7);
  south(-62, 0, 67, 124); east(0, -198, 67, 124);
  east(-45, -96, 30, 60); east(-98, -146, 30, 60); east(-148, -198, 30, 60);
  west(-4, -60, 24, 80); west(-66, -120, 24, 110); west(-126, -186, 30, 90);
  path('sign', [[110, 40, 589.7], [164, 40, 589.7], [164, 340, 589.7], [110, 340, 589.7]], 1);
  for (let y = 90; y < 340; y += 50) seg('sign', 110, y, 589.7, 164, y, 589.7);
  seg('mid', 137, 360, 650, 137, 490, 650);
  path('sign', [[-55, 40, -589.7], [25, 40, -589.7], [25, 230, -589.7], [-55, 230, -589.7]], 1);
  // Blade sign on W 45th St.
  for (const z of [1, 9]) path('sign', [[-100, 24, z], [-100, 24, z], [-100, 78, z], [-100, 78, z]], 1);
  for (const y of [24, 78]) seg('sign', -100, y, 1, -100, y, 9);

  // Storefront bays below the screens.
  for (let x = -62; x <= 0; x += 62 / 6) seg('mid', x, 0, 0, x, 27, 0);
  for (let z = 0; z >= -198; z -= 11) seg('mid', 0, 0, z, 0, 27, z);
  for (const y of [13, 27]) { seg('mid', -62, y, 0, 0, y, 0); seg('mid', 0, y, 0, 0, y, -198); }

  // Red steps to the north.
  for (let i = 0; i < 12; i++) {
    const z = -480 - i * 5, y = i * 1.4;
    path('mid', [[-34, y, z], [34, y, z], [34, y + 1.4, z], [-34, y + 1.4, z]], 1);
  }

  // Kerbs. 7th Ave runs north-south (x 40..90), W 45th St east-west (z 19..52).
  const G = .05, R = 14;
  const curb = (cx, cz, sx, sz, ex, ez) => {
    const p = [[cx, G, ez]];
    for (let i = 0; i <= 8; i++) {
      const a = i / 8 * Math.PI / 2;
      p.push([cx + sx * R * (1 - Math.cos(a)), G, cz + sz * R * (1 - Math.sin(a))]);
    }
    p.push([ex, G, cz]); path('edge', p);
  };
  curb(40, 19, -1, -1, -640, -700); curb(90, 19, 1, -1, 600, -700);
  curb(40, 52, -1, 1, -640, 760); curb(90, 52, 1, 1, 600, 760);
  for (const x of [56.7, 73.3]) for (let z = -700; z < 760; z += 30) if (z < -30 || z > 85) seg('mid', x, G, z, x, G, z + 12);
  for (let x = -640; x < 600; x += 30) if (x < 0 || x > 130) seg('mid', x, G, 35.5, x + 12, G, 35.5);
  const stripe = (x0, x1, z0, z1) => path('mid', [[x0, G, z0], [x1, G, z0], [x1, G, z1], [x0, G, z1]], 1);
  for (let x = 42; x < 88; x += 5) { stripe(x, x + 2.5, -8, 12); stripe(x, x + 2.5, 59, 79); }
  for (let z = 21; z < 51; z += 5) { stripe(97, 117, z, z + 2.5); stripe(12, 32, z, z + 2.5); }

  // Street lamps.
  for (const [x, z, dx, dz] of [[34, -20, 1, 0], [34, -110, 1, 0], [34, -190, 1, 0], [96, -60, -1, 0], [96, -150, -1, 0], [-45, 15, 0, 1], [-140, 15, 0, 1], [34, 110, 1, 0], [34, 210, 1, 0], [96, 125, -1, 0], [96, 225, -1, 0], [170, 56, 0, -1]]) {
    path('mid', [[x, 0, z], [x, 27, z], [x + dx * 4, 30, z + dz * 4], [x + dx * 11, 31, z + dz * 11]]);
  }

  // Kept clear so nobody stands on a viewpoint.
  const clear = [[111, 74], [-31, 62], [100, -22], [22, 14], [120, 170]];
  let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  const zones = [[2, 36, -190, 12], [93, 109, -180, 8], [-130, 10, 3, 16], [-120, -20, 55, 67], [22, 37, 100, 260], [95, 118, 95, 260], [100, 118, 56, 66]];
  for (let n = 0; n < 84; n++) {
    const [x0, x1, z0, z1] = zones[n % zones.length];
    const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0), h = 5.1 + rnd() * 1.1, a = rnd() * 3.14;
    if (clear.some(c => Math.hypot(c[0] - x, c[1] - z) < 14)) continue;
    const c = Math.cos(a), d = Math.sin(a);
    for (const [u, v] of [[c, d], [-d * .55, c * .55]]) {
      const P = (o, y) => [x + u * o, y * h, z + v * o];
      path('mid', [P(-.45, 0), P(-.8, .8), P(-.25, .84), P(-.33, .92), P(0, 1), P(.33, .92), P(.25, .84), P(.8, .8), P(.45, 0)]);
    }
  }
  // Two taxis.
  for (const [x, z] of [[48, -70], [65, 120]]) {
    const box = (x0, x1, y0, y1, z0, z1, i = 0) => {
      const lo = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], hi = [[x0 + i, y1, z0 + i * 3], [x1 - i, y1, z0 + i * 3], [x1 - i, y1, z1 - i * 3], [x0 + i, y1, z1 - i * 3]];
      path('edge', lo, 1); path('edge', hi, 1); lo.forEach((p, k) => seg('edge', ...p, ...hi[k]));
    };
    box(x - 3, x + 3, 1, 3.1, z - 8, z + 8); box(x - 2.7, x + 2.7, 3.1, 5, z - 5, z + 5, .5);
  }

  const colors = { faint: 0x17223a, mid: 0x34486d, edge: 0x6a86ba, sign: 0x4d6796 };
  for (const [k, pts] of Object.entries(sets)) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
    group.add(new T.LineSegments(g, new T.LineBasicMaterial({ color: colors[k] })));
  }

  const ground = new T.Mesh(new T.PlaneGeometry(4000, 4000), new T.MeshBasicMaterial({ color: BG }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -.3; group.add(ground);

  const label = (text, x, z, rot, w = 60) => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 128;
    const g = c.getContext('2d');
    g.font = '600 84px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#7e97c6'; g.fillText(text, 512, 68);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
    const m = new T.Mesh(new T.PlaneGeometry(w, w / 8), new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
    m.rotation.set(-Math.PI / 2, 0, rot); m.position.set(x, .06, z); group.add(m);
  };
  label('W 45TH ST', -40, 28, 0); label('W 45TH ST', 165, 28, 0);
  label('7TH AVE', 65, -45, Math.PI / 2); label('7TH AVE', 65, 175, Math.PI / 2);
  label('BROADWAY', 20, -80, Math.PI / 2); label('BROADWAY', 112, 128, Math.PI / 2);
  return group;
}
