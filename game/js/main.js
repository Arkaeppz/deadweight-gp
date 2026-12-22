"use strict";
/* DEADWEIGHT GP — kart racer where every item you hold is cargo.
   Law: 1 ITEM HELD = +8 KG = -6 KM/H top speed. Base top speed 118.
   Stack up to 3 crates (100 km/h) or dump them and run light. */
const W = 1280, H = 800;
const params = new URLSearchParams(location.search);
const SHOT = params.get("shot") || "";
const SMOKE = params.has("smoke");
const BASE_TOP = 118, KG_PER_ITEM = 8, KMH_PER_ITEM = 6, MAX_ITEMS = 3, LAPS = 3;
const topSpeedFor = (n) => BASE_TOP - KMH_PER_ITEM * n;
const kgFor = (n) => KG_PER_ITEM * n;

const ITEMS = {
  rocket: { name: "ROCKET", icon: "RKT", color: "#ff5347", blurb: "spins the kart ahead" },
  banana: { name: "BANANA", icon: "BNA", color: "#ffd23e", blurb: "slick peel behind you" },
  shield: { name: "SHIELD", icon: "SHD", color: "#4fd8e8", blurb: "6 s of immunity" },
  magnet: { name: "MAGNET", icon: "MAG", color: "#c792ff", blurb: "steals a crate ahead" },
  turbo:  { name: "TURBO",  icon: "TRB", color: "#ff9a3e", blurb: "+25 km/h for 2.5 s" },
  oil:    { name: "OIL",    icon: "OIL", color: "#9be15d", blurb: "wide slick behind you" },
};
const ITEM_KEYS = Object.keys(ITEMS);

const TRACKS = [
  { id: "forest", name: "TIMBER HOLLOW", sky: [0x03140d, 0x07251a, 0x0d3a24, 0x27502c, 0x8a5a26], fog: 0x0a2a1c,
    ground: 0x17351f, water: 0x0d3326, sun: 0xffc36b, accent: 0xffb45e,
    points: [[0,-72],[46,-64],[74,-32],[68,8],[38,22],[44,54],[12,74],[-30,68],[-60,40],[-46,4],[-72,-28],[-44,-60]] },
  { id: "volcano", name: "CINDER CALDERA", sky: [0x0d0512, 0x2c0f22, 0x5e1c2a, 0xa83c26, 0xe06a30], fog: 0x38161e,
    ground: 0x2e2226, water: 0xd94f1e, sun: 0xff8a4e, accent: 0xff7a3e,
    points: [[0,-76],[52,-58],[70,-14],[46,16],[58,52],[18,76],[-34,62],[-66,30],[-52,-16],[-74,-48],[-38,-72]] },
  { id: "neon", name: "NEON MANIFEST YARD", sky: [0x04061c, 0x120c3d, 0x2c1660, 0x5e2470, 0x9e3a7a], fog: 0x1c123d,
    ground: 0x121830, water: 0x0c2444, sun: 0x7ae0ff, accent: 0x4fd8e8,
    points: [[0,-70],[58,-66],[76,-24],[50,6],[70,44],[30,74],[-22,70],[-62,44],[-40,8],[-68,-30],[-40,-64]] },
];
let trackIdx = Math.min(2, Math.max(0, parseInt(params.get("track") || "0", 10) || 0));

/* ---------- deterministic rng ---------- */
let seed = 1234567;
function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
function rr(a, b) { return a + rnd() * (b - a); }

/* ---------- three setup ---------- */
const glCanvas = document.getElementById("gl");
const hud = document.getElementById("game");
const hx = hud.getContext("2d");
const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true });
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, W / H, 0.1, 600);

function canvasTexture(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  t.encoding = THREE.sRGBEncoding;
  return t;
}
const hexCss = (n) => "#" + n.toString(16).padStart(6, "0");
/* Painted dusk sky: five-stop gradient, stars up top, long rim-lit cloud
   bands and a hot horizon, wrapped around the world sphere. */
function skyTexture(cols) {
  return canvasTexture(1024, 512, (g, w, h) => {
    let s = 987123;
    const lr = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, hexCss(cols[0]));
    grad.addColorStop(0.34, hexCss(cols[1]));
    grad.addColorStop(0.58, hexCss(cols[2]));
    grad.addColorStop(0.8, hexCss(cols[3]));
    grad.addColorStop(1, hexCss(cols[4]));
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    // stars, denser and brighter toward the zenith
    for (let i = 0; i < 900; i++) {
      const y = Math.pow(lr(), 1.7) * h * 0.52;
      const a = (1 - y / (h * 0.55)) * (0.35 + lr() * 0.65);
      g.fillStyle = "rgba(255,244,220," + a.toFixed(2) + ")";
      const r = lr() > 0.92 ? 2.1 : 1.15;
      g.beginPath(); g.arc(lr() * w, y, r, 0, 7); g.fill();
    }
    // long dusk cloud bands: dark bellies, amber-lit undersides
    for (let band = 0; band < 26; band++) {
      const cy = h * (0.3 + lr() * 0.52);
      const len = 130 + lr() * 380, cx = lr() * w, th = 5 + lr() * 13;
      for (const ox of [-w, 0, w]) {
        const cg = g.createLinearGradient(0, cy - th, 0, cy + th);
        cg.addColorStop(0, "rgba(38,16,48,0)");
        cg.addColorStop(0.45, "rgba(44,18,54,0.66)");
        cg.addColorStop(0.82, "rgba(150,62,72,0.55)");
        cg.addColorStop(1, "rgba(255,150,80,0.5)");
        g.fillStyle = cg;
        g.beginPath(); g.ellipse(cx + ox, cy, len / 2, th, 0, 0, 7); g.fill();
        g.fillStyle = "rgba(255,170,95,0.35)";
        g.beginPath(); g.ellipse(cx + ox, cy + th * 0.78, len * 0.42, th * 0.22, 0, 0, 7); g.fill();
      }
    }
    // horizon heat
    const hz = g.createLinearGradient(0, h * 0.82, 0, h);
    hz.addColorStop(0, "rgba(255,140,70,0)");
    hz.addColorStop(1, "rgba(255,160,80,0.42)");
    g.fillStyle = hz; g.fillRect(0, h * 0.82, w, h * 0.18);
  });
}
/* Soft radial halo used for lamps, item boxes, the sun and floodlights. */
const glowTex = canvasTexture(128, 128, (g, w, h) => {
  const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.28, "rgba(255,255,255,0.5)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
});
function addGlow(parent, color, scale, x, y, z, opacity) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color, transparent: true, opacity: opacity == null ? 0.75 : opacity,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  sp.scale.set(scale, scale, 1);
  sp.position.set(x || 0, y || 0, z || 0);
  parent.add(sp);
  return sp;
}

/* ---------- track geometry ---------- */
let curve, samples = [], trackLen = 0;
const ROAD_HALF = 7.5;
function buildCurve(def) {
  curve = new THREE.CatmullRomCurve3(
    def.points.map((p) => new THREE.Vector3(p[0], 0, p[1])), true, "catmullrom", 0.6);
  trackLen = curve.getLength();
  samples = curve.getSpacedPoints(720);
}
function posAt(s, lat, y) {
  const L = trackLen;
  const u = (((s % L) + L) % L) / L;
  const f = u * 720, i = Math.floor(f) % 720, j = (i + 1) % 720, t = f - Math.floor(f);
  const p = samples[i].clone().lerp(samples[j], t);
  const tan = samples[j].clone().sub(samples[i]).normalize();
  const nor = new THREE.Vector3(-tan.z, 0, tan.x);
  p.addScaledVector(nor, lat || 0);
  p.y = y || 0;
  return { p, tan, nor, yaw: Math.atan2(tan.x, tan.z) };
}
function stripGeometry(latA, latB, y, vRepeat, colorFn) {
  const N = 360, pos = [], uv = [], col = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const s = (i / N) * trackLen;
    const a = posAt(s, latA, y), b = posAt(s, latB, y);
    pos.push(a.p.x, y, a.p.z, b.p.x, y, b.p.z);
    uv.push(0, (i / N) * vRepeat, 1, (i / N) * vRepeat);
    if (colorFn) { const c = colorFn(i); col.push(c[0], c[1], c[2], c[0], c[1], c[2]); }
    if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  if (colorFn) g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const asphaltTex = canvasTexture(512, 512, (g, w, h) => {
  const base = g.createLinearGradient(0, 0, w, 0);
  base.addColorStop(0, "#232733"); base.addColorStop(0.5, "#313644"); base.addColorStop(1, "#232733");
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.055)" : "rgba(0,0,0,0.2)";
    g.fillRect(rnd() * w, rnd() * h, 2.4, 2.4);
  }
  // polished racing lines where a thousand karts have run
  for (const x of [108, w - 142]) {
    const lg = g.createLinearGradient(x, 0, x + 34, 0);
    lg.addColorStop(0, "rgba(0,0,0,0)"); lg.addColorStop(0.5, "rgba(8,8,14,0.42)"); lg.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = lg; g.fillRect(x, 0, 34, h);
  }
  // tar seams + cracks
  g.strokeStyle = "rgba(0,0,0,0.4)"; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, h * 0.5); g.lineTo(w, h * 0.5); g.stroke();
  g.lineWidth = 1.6; g.strokeStyle = "rgba(0,0,0,0.3)";
  for (let i = 0; i < 7; i++) {
    let x = rnd() * w, y = rnd() * h;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += rr(-36, 36); y += rr(8, 42); g.lineTo(x, y); }
    g.stroke();
  }
  // painted edges: white line with an amber pinstripe inside it
  g.fillStyle = "#f2ede2"; g.fillRect(10, 0, 11, h); g.fillRect(w - 21, 0, 11, h);
  g.fillStyle = "#ffb45e"; g.fillRect(27, 0, 5, h); g.fillRect(w - 32, 0, 5, h);
  // centre dashes, worn
  g.fillStyle = "#ffd23e";
  g.fillRect(w / 2 - 7, 26, 14, 150);
  g.fillStyle = "rgba(35,39,51,0.35)";
  for (let i = 0; i < 26; i++) g.fillRect(w / 2 - 7 + rnd() * 12, 26 + rnd() * 148, 3, 5);
});
asphaltTex.wrapS = asphaltTex.wrapT = THREE.RepeatWrapping;
const curbTex = canvasTexture(128, 128, (g, w, h) => {
  g.fillStyle = "#c9332b"; g.fillRect(0, 0, w, h / 2);
  g.fillStyle = "#f2ede2"; g.fillRect(0, h / 2, w, h / 2);
  for (let i = 0; i < 700; i++) {
    g.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.16)";
    g.fillRect(rnd() * w, rnd() * h, 2, 2);
  }
  g.fillStyle = "rgba(0,0,0,0.28)"; g.fillRect(0, h / 2 - 3, w, 6);
});
curbTex.wrapS = curbTex.wrapT = THREE.RepeatWrapping;
/* Timber Hollow road: long weathered planks running with the racing line,
   cross seams, grain, knots and nail heads (reference: wooden forest track). */
const woodTex = canvasTexture(512, 512, (g, w, h) => {
  const plankCols = ["#6e4a2c", "#7d5533", "#5f3f27", "#86603a", "#684628", "#77512f", "#5a3a24", "#805a35"];
  const pw = w / plankCols.length;
  plankCols.forEach((col, i) => {
    const grad = g.createLinearGradient(i * pw, 0, (i + 1) * pw, 0);
    grad.addColorStop(0, "#3d2817"); grad.addColorStop(0.18, col);
    grad.addColorStop(0.55, col); grad.addColorStop(1, "#33200f");
    g.fillStyle = grad; g.fillRect(i * pw, 0, pw, h);
    // grain streaks along the plank
    for (let k = 0; k < 26; k++) {
      const x = i * pw + 4 + rnd() * (pw - 8);
      g.strokeStyle = rnd() > 0.45 ? "rgba(46,28,14,0.5)" : "rgba(214,164,105,0.34)";
      g.lineWidth = 1 + rnd() * 2;
      g.beginPath(); g.moveTo(x, -10);
      g.bezierCurveTo(x + rr(-5, 5), h * 0.33, x + rr(-5, 5), h * 0.66, x + rr(-4, 4), h + 10);
      g.stroke();
    }
    // knots
    for (let k = 0; k < 3; k++) {
      const x = i * pw + pw * rr(0.25, 0.75), y = rnd() * h;
      for (let r = 7; r > 1; r -= 2) {
        g.strokeStyle = "rgba(43,25,12," + (0.35 + (7 - r) * 0.08) + ")"; g.lineWidth = 2;
        g.beginPath(); g.ellipse(x, y, r * 0.75, r * 1.25, 0, 0, 7); g.stroke();
      }
    }
    g.fillStyle = "rgba(18,10,5,0.9)"; g.fillRect(i * pw - 2, 0, 4, h);
  });
  // cross seams where plank lengths butt together + nails
  for (const y of [0, h / 2]) {
    g.fillStyle = "rgba(20,11,5,0.85)"; g.fillRect(0, y - 3, w, 6);
    g.fillStyle = "rgba(226,178,116,0.35)"; g.fillRect(0, y + 3, w, 2);
    for (let i = 0; i < plankCols.length; i++) for (const dx of [10, pw - 10]) {
      g.fillStyle = "#241a12"; g.beginPath(); g.arc(i * pw + dx, y + 16, 4, 0, 7); g.fill();
      g.fillStyle = "rgba(255,220,170,0.55)"; g.beginPath(); g.arc(i * pw + dx - 1, y + 15, 1.5, 0, 7); g.fill();
    }
  }
  // worn pale racing lines + scattered fallen leaves
  for (const x of [w * 0.3, w * 0.68]) {
    const lg = g.createLinearGradient(x - 34, 0, x + 34, 0);
    lg.addColorStop(0, "rgba(0,0,0,0)"); lg.addColorStop(0.5, "rgba(238,205,150,0.14)"); lg.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = lg; g.fillRect(x - 34, 0, 68, h);
  }
  const leafCols = ["rgba(198,74,38,0.75)", "rgba(226,128,44,0.7)", "rgba(150,52,34,0.75)", "rgba(104,140,52,0.65)"];
  for (let i = 0; i < 90; i++) {
    g.fillStyle = leafCols[Math.floor(rnd() * leafCols.length)];
    g.save(); g.translate(rnd() * w, rnd() * h); g.rotate(rnd() * 6.3);
    g.beginPath(); g.ellipse(0, 0, 7 + rnd() * 7, 3 + rnd() * 3, 0, 0, 7); g.fill(); g.restore();
  }
  // pale edge lines painted on the outer planks
  g.fillStyle = "rgba(246,236,214,0.85)"; g.fillRect(7, 0, 8, h); g.fillRect(w - 15, 0, 8, h);
});
woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;
/* Leaf-litter curb: banded autumn reds instead of painted kerb. */
const leafCurbTex = canvasTexture(128, 128, (g, w, h) => {
  g.fillStyle = "#7e3423"; g.fillRect(0, 0, w, h / 2);
  g.fillStyle = "#c96a2e"; g.fillRect(0, h / 2, w, h / 2);
  const cols = ["#e08a3e", "#a83c26", "#f0b45e", "#5e6e2e", "#8e2f26"];
  for (let i = 0; i < 260; i++) {
    g.fillStyle = cols[Math.floor(rnd() * cols.length)];
    g.save(); g.translate(rnd() * w, rnd() * h); g.rotate(rnd() * 6.3);
    g.beginPath(); g.ellipse(0, 0, 6 + rnd() * 6, 2.5 + rnd() * 2.5, 0, 0, 7); g.fill(); g.restore();
  }
});
leafCurbTex.wrapS = leafCurbTex.wrapT = THREE.RepeatWrapping;
/* Corrugated container side: ribs, rails, door split, stencilled label. */
const containerTexCache = {};
function containerTexture(color, label) {
  const key = color + "|" + label;
  if (containerTexCache[key]) return containerTexCache[key];
  const tex = canvasTexture(512, 256, (g, w, h) => {
    g.fillStyle = hexCss(color); g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) {
      const rib = g.createLinearGradient(x, 0, x + 32, 0);
      rib.addColorStop(0, "rgba(0,0,0,0.42)");
      rib.addColorStop(0.38, "rgba(255,255,255,0.17)");
      rib.addColorStop(0.62, "rgba(255,255,255,0.03)");
      rib.addColorStop(1, "rgba(0,0,0,0.42)");
      g.fillStyle = rib; g.fillRect(x, 0, 32, h);
    }
    g.fillStyle = "rgba(0,0,0,0.4)"; g.fillRect(0, 0, w, 20); g.fillRect(0, h - 24, w, 24);
    g.fillStyle = "rgba(255,255,255,0.14)"; g.fillRect(0, 20, w, 4); g.fillRect(0, h - 28, w, 4);
    g.fillStyle = "rgba(0,0,0,0.5)"; g.fillRect(w / 2 - 3, 0, 6, h);
    for (const x of [w / 2 - 34, w / 2 + 24]) {
      g.fillStyle = "rgba(20,16,20,0.75)"; g.fillRect(x, 26, 10, h - 56);
      g.fillStyle = "rgba(255,255,255,0.22)"; g.fillRect(x + 2, 26, 3, h - 56);
    }
    // rust weep + grime at the foot
    for (let i = 0; i < 46; i++) {
      g.fillStyle = "rgba(70,36,18," + (0.1 + rnd() * 0.24).toFixed(2) + ")";
      g.fillRect(rnd() * w, h - 24 - rnd() * 52, 3 + rnd() * 7, 26 + rnd() * 50);
    }
    g.fillStyle = "rgba(246,240,226,0.92)";
    g.font = "900 54px Verdana, sans-serif"; g.textAlign = "left"; g.textBaseline = "middle";
    g.fillText(label, 30, 66);
    g.font = "700 27px Verdana, sans-serif";
    g.fillStyle = "rgba(246,240,226,0.78)";
    g.fillText("MAX 8 KG · DWGP", 32, 112);
    g.strokeStyle = "rgba(246,240,226,0.65)"; g.lineWidth = 4;
    g.strokeRect(w - 118, 34, 86, 62);
    g.font = "900 40px Verdana, sans-serif"; g.textAlign = "center";
    g.fillStyle = "rgba(246,240,226,0.9)";
    g.fillText("08", w - 75, 66);
  });
  containerTexCache[key] = tex;
  return tex;
}
const CONTAINER_LABELS = ["BALLAST", "MANIFEST", "DEADWEIGHT", "HARBOR LINE", "CARGO 08", "DWGP-08"];
function containerMesh(parent, w, h, d, color, label, x, y, z, ry) {
  const side = new THREE.MeshStandardMaterial({ map: containerTexture(color, label), roughness: 0.62, metalness: 0.28 });
  const top = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.72), roughness: 0.8, metalness: 0.2 });
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [side, side, top, top, side, side]);
  m.position.set(x, y, z); if (ry) m.rotation.y = ry;
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
const checkerTex = canvasTexture(256, 64, (g, w, h) => {
  for (let y = 0; y < 4; y++) for (let x = 0; x < 16; x++) {
    g.fillStyle = (x + y) % 2 ? "#111318" : "#f2ede2";
    g.fillRect(x * 16, y * 16, 16, 16);
  }
});
checkerTex.wrapS = checkerTex.wrapT = THREE.RepeatWrapping;

let worldGroup = null;
let blinkers = [];
function mat(color, rough, metal) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough == null ? 0.85 : rough, metalness: metal || 0 });
}
function box(parent, w, h, d, color, x, y, z, ry) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x, y, z); if (ry) m.rotation.y = ry;
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m); return m;
}
function distToTrack(x, z) {
  let best = 1e9;
  for (let i = 0; i < 720; i += 6) {
    const dx = samples[i].x - x, dz = samples[i].z - z, d = dx * dx + dz * dz;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}
function buildWorld(def) {
  if (worldGroup) scene.remove(worldGroup);
  worldGroup = new THREE.Group(); scene.add(worldGroup);
  blinkers = [];
  const forest = def.id === "forest";
  scene.fog = new THREE.Fog(def.fog, forest ? 46 : 78, forest ? 235 : 330);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(430, 32, 20),
    new THREE.MeshBasicMaterial({ map: skyTexture(def.sky), side: THREE.BackSide, fog: false }));
  worldGroup.add(sky);
  seed = 424242;
  if (!forest) {
  // low sun ahead of the start straight, with a hot core and wide halo
  const sunBall = new THREE.Mesh(new THREE.SphereGeometry(15, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0xffd9a0, fog: false }));
  sunBall.position.set(310, 68, -10); worldGroup.add(sunBall);
  addGlow(worldGroup, def.sun, 140, 310, 68, -10, 0.8);
  addGlow(worldGroup, 0xff8a4e, 280, 310, 68, -10, 0.3);
  // crescent moon high on the other side of the frame
  const moon = new THREE.Group();
  const moonDisc = new THREE.Mesh(new THREE.SphereGeometry(11, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0xf2ead2, fog: false }));
  moon.add(moonDisc);
  const moonShade = new THREE.Mesh(new THREE.SphereGeometry(10.2, 24, 24),
    new THREE.MeshBasicMaterial({ color: def.sky[1], fog: false }));
  moonShade.position.set(5.4, 2.6, 3.5); moon.add(moonShade);
  moon.position.set(335, 118, -150);
  worldGroup.add(moon);
  addGlow(worldGroup, 0xd8dcff, 58, 335, 118, -150, 0.3);
  const starGeo = new THREE.BufferGeometry();
  const starPos = [];
  for (let i = 0; i < 800; i++) {
    const a = rnd() * Math.PI * 2, e = 0.3 + rnd() * 1.15, r = 405;
    starPos.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r);
  }
  starGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
  worldGroup.add(new THREE.Points(starGeo,
    new THREE.PointsMaterial({ color: 0xfff2d8, size: 2.1, fog: false, transparent: true, opacity: 0.9 })));
  // billboard dusk clouds: dark violet bellies lit amber underneath
  const cloudTex = canvasTexture(512, 160, (g, w, h) => {
    let s2 = 13579;
    const lr = () => { s2 = (s2 * 1103515245 + 12345) & 0x7fffffff; return s2 / 0x7fffffff; };
    for (let i = 0; i < 46; i++) {
      const cx = 50 + lr() * (w - 100), cy = 52 + lr() * 52, r = 24 + lr() * 46;
      const cg = g.createRadialGradient(cx, cy - r * 0.4, 2, cx, cy, r);
      cg.addColorStop(0, "rgba(74,36,84,0.62)");
      cg.addColorStop(0.72, "rgba(58,26,70,0.5)");
      cg.addColorStop(1, "rgba(58,26,70,0)");
      g.fillStyle = cg;
      g.beginPath(); g.ellipse(cx, cy, r * 1.7, r * 0.52, 0, 0, 7); g.fill();
    }
    for (let i = 0; i < 30; i++) {
      const cx = 60 + lr() * (w - 120), cy = 96 + lr() * 26, r = 18 + lr() * 34;
      const cg = g.createRadialGradient(cx, cy, 2, cx, cy, r);
      cg.addColorStop(0, "rgba(255,150,85,0.34)");
      cg.addColorStop(1, "rgba(255,150,85,0)");
      g.fillStyle = cg;
      g.beginPath(); g.ellipse(cx, cy, r * 1.8, r * 0.4, 0, 0, 7); g.fill();
    }
  });
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * Math.PI * 2 + rr(-0.14, 0.14);
    const dist = rr(300, 385);
    const cloud = new THREE.Sprite(new THREE.SpriteMaterial({
      map: cloudTex, transparent: true, opacity: rr(0.75, 1), fog: false, depthWrite: false,
    }));
    cloud.scale.set(rr(175, 265), rr(48, 72), 1);
    cloud.position.set(Math.cos(a) * dist, rr(56, 112), Math.sin(a) * dist);
    worldGroup.add(cloud);
  }
  }
  worldGroup.add(new THREE.HemisphereLight(forest ? 0xbfe3c0 : 0xffd9b0, forest ? 0x14301c : 0x33203f, forest ? 0.34 : 0.46));
  const sun = new THREE.DirectionalLight(forest ? 0xffd9a0 : 0xffbe78, forest ? 0.82 : 1.28);
  sun.position.set(130, 74, 30); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -135; sun.shadow.camera.right = 135;
  sun.shadow.camera.top = 135; sun.shadow.camera.bottom = -135;
  sun.shadow.bias = -0.0006;
  worldGroup.add(sun);
  const rim = new THREE.DirectionalLight(forest ? 0x53c98a : 0x8a6ae0, forest ? 0.55 : 0.4);
  rim.position.set(-90, 46, -70); worldGroup.add(rim);
  const fill = new THREE.DirectionalLight(0x7a9cc6, 0.25);
  fill.position.set(-60, 40, 90); worldGroup.add(fill);

  const waterTex = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = hexCss(def.water); g.fillRect(0, 0, w, h);
    for (let i = 0; i < 240; i++) {
      g.fillStyle = rnd() > 0.72 ? "rgba(255,170,95,0.28)" : "rgba(160,210,255,0.13)";
      g.fillRect(rnd() * w, rnd() * h, 8 + rnd() * 30, 2);
    }
  });
  waterTex.wrapS = waterTex.wrapT = THREE.RepeatWrapping; waterTex.repeat.set(30, 30);
  if (!forest) {
  const water = new THREE.Mesh(new THREE.CircleGeometry(410, 48),
    new THREE.MeshStandardMaterial({ map: waterTex, roughness: 0.32, metalness: 0.35 }));
  water.rotation.x = -Math.PI / 2; water.position.y = -0.55; worldGroup.add(water);
  // sun glitter path on the water toward the start straight
  const glitter = new THREE.Mesh(new THREE.PlaneGeometry(190, 46),
    new THREE.MeshBasicMaterial({ map: glowTex, color: 0xff9a4e, transparent: true, opacity: 0.34,
      blending: THREE.AdditiveBlending, depthWrite: false }));
  glitter.rotation.x = -Math.PI / 2; glitter.rotation.z = 0.18;
  glitter.position.set(235, -0.4, 38); worldGroup.add(glitter);
  }
  const groundTex = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = hexCss(def.ground); g.fillRect(0, 0, w, h);
    if (forest) {
      // moss, ferns and leaf litter instead of concrete slabs
      const moss = ["#1d4527", "#265434", "#14331d", "#2e5c2e", "#3d5c26"];
      for (let i = 0; i < 130; i++) {
        g.fillStyle = moss[Math.floor(rnd() * moss.length)];
        g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 14 + rnd() * 42, 8 + rnd() * 22, rnd() * 3, 0, 7); g.fill();
      }
      const litter = ["rgba(198,84,40,0.45)", "rgba(226,140,52,0.4)", "rgba(160,58,36,0.45)", "rgba(120,150,60,0.4)"];
      for (let i = 0; i < 260; i++) {
        g.fillStyle = litter[Math.floor(rnd() * litter.length)];
        g.save(); g.translate(rnd() * w, rnd() * h); g.rotate(rnd() * 6.3);
        g.beginPath(); g.ellipse(0, 0, 5 + rnd() * 8, 2.5 + rnd() * 3, 0, 0, 7); g.fill(); g.restore();
      }
      for (let i = 0; i < 50; i++) { // fern strokes
        const x = rnd() * w, y = rnd() * h;
        g.strokeStyle = "rgba(84,160,84,0.75)"; g.lineWidth = 2.4;
        for (let k = -2; k <= 2; k++) {
          g.beginPath(); g.moveTo(x, y);
          g.quadraticCurveTo(x + k * 7, y - 12, x + k * 13, y - 20 - rnd() * 12); g.stroke();
        }
      }
    }
    for (let i = 0; i < 1800; i++) {
      g.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.17)";
      g.fillRect(rnd() * w, rnd() * h, 3, 3);
    }
    // concrete slabs with expansion joints and oil stains
    if (!forest) {
    g.strokeStyle = "rgba(0,0,0,0.45)"; g.lineWidth = 4;
    for (let i = 0; i <= 4; i++) {
      g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, h); g.stroke();
      g.beginPath(); g.moveTo(0, i * h / 4); g.lineTo(w, i * h / 4); g.stroke();
    }
    for (let i = 0; i < 12; i++) {
      const x = rnd() * w, y = rnd() * h, r = 18 + rnd() * 52;
      const og = g.createRadialGradient(x, y, 2, x, y, r);
      og.addColorStop(0, "rgba(6,6,12,0.4)"); og.addColorStop(1, "rgba(6,6,12,0)");
      g.fillStyle = og; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    g.fillStyle = "rgba(255,180,94,0.2)"; g.fillRect(0, 6, w, 7);
    }
  });
  groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping; groundTex.repeat.set(14, 14);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(152, 56),
    new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.96 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.06;
  ground.receiveShadow = true; worldGroup.add(ground);
  // wet-look puddles catching the dusk beside the road
  for (let i = 0; !forest && i < 26; i++) {
    const at = posAt(rnd() * trackLen, (rnd() > 0.5 ? 1 : -1) * rr(ROAD_HALF + 3, ROAD_HALF + 11), 0.005);
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(rr(1.6, 4.2), 22),
      new THREE.MeshStandardMaterial({ color: 0x5e3a5e, roughness: 0.08, metalness: 0.72,
        emissive: 0x903c2e, emissiveIntensity: 0.32 }));
    puddle.rotation.x = -Math.PI / 2;
    puddle.scale.set(1, rr(0.45, 0.75), 1);
    puddle.position.copy(at.p);
    worldGroup.add(puddle);
  }

  const road = new THREE.Mesh(stripGeometry(-ROAD_HALF, ROAD_HALF, 0.02, forest ? 96 : 130),
    new THREE.MeshStandardMaterial({ map: forest ? woodTex : asphaltTex, roughness: forest ? 0.82 : 0.88 }));
  road.receiveShadow = true; worldGroup.add(road);
  for (const side of [-1, 1]) {
    // gravel shoulder outside the curb
    const shoulder = new THREE.Mesh(
      stripGeometry(side * (ROAD_HALF + 1.35), side * (ROAD_HALF + 3.6), 0.03, 160),
      new THREE.MeshStandardMaterial({ color: forest ? 0x2c2416 : 0x37302c, roughness: 1 }));
    shoulder.receiveShadow = true; worldGroup.add(shoulder);
    const curb = new THREE.Mesh(
      stripGeometry(side * ROAD_HALF, side * (ROAD_HALF + 1.35), 0.07, 190),
      new THREE.MeshStandardMaterial({ map: forest ? leafCurbTex : curbTex, roughness: 0.82 }));
    curb.receiveShadow = true; worldGroup.add(curb);
  }
  // start/finish line + grid slots
  const start = posAt(0, 0, 0.06);
  const line = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, 3.2),
    new THREE.MeshBasicMaterial({ map: checkerTex }));
  line.rotation.x = -Math.PI / 2; line.rotation.z = -start.yaw;
  line.position.copy(start.p); worldGroup.add(line);
  for (let r = 0; r < 4; r++) for (const lat of [-3.4, 3.4]) {
    const g = posAt(-7 - r * 7, lat, 0.055);
    const slotTex = canvasTexture(128, 192, (gg, w, h) => {
      gg.fillStyle = forest ? "rgba(26,20,12,0.88)" : "rgba(24,26,36,0.88)"; gg.fillRect(0, 0, w, h);
      gg.strokeStyle = "#ffb45e"; gg.lineWidth = 9; gg.strokeRect(7, 7, w - 14, h - 14);
      gg.fillStyle = "rgba(255,180,94,0.9)";
      gg.font = "900 62px Verdana, sans-serif"; gg.textAlign = "center"; gg.textBaseline = "middle";
      // back row swaps: MARA (right) is P7, the player (left, -0.6 m) is P8
      const slotNo = r === 3 ? (lat > 0 ? 7 : 8) : r * 2 + (lat > 0 ? 2 : 1);
      gg.fillText("P" + slotNo, w / 2, 46);
      gg.fillStyle = "rgba(242,237,226,0.55)";
      gg.fillRect(22, h - 34, w - 44, 10);
    });
    const slot = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 5),
      new THREE.MeshBasicMaterial({ map: slotTex, transparent: true }));
    slot.rotation.x = -Math.PI / 2; slot.rotation.z = -g.yaw + Math.PI;
    slot.position.copy(g.p); worldGroup.add(slot);
  }
  // traffic cones lining the start straight and the corners
  const coneGeo = new THREE.ConeGeometry(0.42, 1.05, 14);
  const coneMat = mat(0xe85a26, 0.7);
  const bandGeo = new THREE.CylinderGeometry(0.27, 0.33, 0.26, 14);
  const bandMat = mat(0xf2ede2, 0.6);
  const coneAt = (s, lat) => {
    const at = posAt(s, lat, 0);
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.copy(at.p); cone.position.y = 0.55; cone.castShadow = true;
    worldGroup.add(cone);
    const band = new THREE.Mesh(bandGeo, bandMat);
    band.position.copy(at.p); band.position.y = 0.58;
    worldGroup.add(band);
    box(worldGroup, 0.85, 0.09, 0.85, 0xb84a22, at.p.x, 0.05, at.p.z, at.yaw);
  };
  if (!forest) {
    for (let s = -30; s <= 52; s += 9) { coneAt(s, ROAD_HALF + 2.7); coneAt(s + 4.5, -(ROAD_HALF + 2.7)); }
    for (let s = 80; s < trackLen; s += 46) coneAt(s, (Math.floor(s / 46) % 2 ? 1 : -1) * (ROAD_HALF + 2.1));
  }
  buildGantry(def);
  buildProps(def);
}
function textPlane(text, sub, w, h, bg, fg) {
  const tex = canvasTexture(1024, Math.round(1024 * h / w), (g, cw, ch) => {
    g.fillStyle = bg; g.fillRect(0, 0, cw, ch);
    g.strokeStyle = fg; g.lineWidth = 10; g.strokeRect(14, 14, cw - 28, ch - 28);
    g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = "900 " + Math.round(ch * (sub ? 0.42 : 0.58)) + "px Verdana, sans-serif";
    g.fillText(text, cw / 2, sub ? ch * 0.36 : ch * 0.52);
    if (sub) { g.font = "700 " + Math.round(ch * 0.24) + "px Verdana, sans-serif"; g.fillText(sub, cw / 2, ch * 0.74); }
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
}
function buildGantry(def) {
  const at = posAt(2, 0, 0);
  const grp = new THREE.Group();
  grp.position.copy(at.p); grp.rotation.y = at.yaw;
  const forest = def.id === "forest";
  const steel = forest ? 0x4a3220 : 0x2c3342;
  for (const side of [-1, 1]) {
    const px = side * (ROAD_HALF + 2.1);
    // twin truss legs with cross braces and a hazard-striped foot
    for (const dz of [-0.85, 0.85]) box(grp, 0.62, 13.5, 0.62, steel, px, 6.75, dz);
    for (let i = 0; i < 6; i++) {
      const brace = box(grp, 0.3, 2.6, 0.3, forest ? 0x6e4a2c : 0x454f63, px, 1.6 + i * 2.15, 0);
      brace.rotation.x = (i % 2 ? 1 : -1) * 0.62;
    }
    const footTex = canvasTexture(128, 128, (g, w, h) => {
      g.fillStyle = "#ffb45e"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#16181f";
      for (let x = -h; x < w; x += 44) {
        g.beginPath(); g.moveTo(x, h); g.lineTo(x + 22, h); g.lineTo(x + 22 + h, 0); g.lineTo(x + h, 0);
        g.closePath(); g.fill();
      }
    });
    const foot = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.7, 2.5),
      new THREE.MeshStandardMaterial({ map: footTex, roughness: 0.8 }));
    foot.position.set(px, 0.85, 0); foot.castShadow = true; grp.add(foot);
    // floodlight head on each leg, washing the grid
    const head = box(grp, 1.9, 0.9, 0.5, 0x1d2026, px, 12.6, -0.9);
    head.rotation.x = 0.5;
    for (let i = 0; i < 3; i++) {
      const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.24, 14),
        new THREE.MeshBasicMaterial({ color: 0xfff2d8 }));
      lamp.position.set(px - 0.58 + i * 0.58, 12.45, -1.18); lamp.rotation.y = Math.PI;
      grp.add(lamp);
    }
    addGlow(grp, 0xffd9a0, 6.5, px, 12.5, -1.5, 0.55);
  }
  // top truss beam
  box(grp, (ROAD_HALF + 2.1) * 2 + 1.6, 0.65, 0.65, steel, 0, 13.4, -0.85);
  box(grp, (ROAD_HALF + 2.1) * 2 + 1.6, 0.65, 0.65, steel, 0, 13.4, 0.85);
  for (let i = 0; i < 11; i++) {
    const brace = box(grp, 0.26, 2.1, 0.26, forest ? 0x6e4a2c : 0x454f63, -9.5 + i * 1.9, 13.4, 0);
    brace.rotation.x = (i % 2 ? 1 : -1) * 0.72;
  }
  // main banner: the law, big enough to read from the back of the grid
  const bannerTex = canvasTexture(1600, 320, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, forest ? "#17351f" : "#2c1836"); bg.addColorStop(1, forest ? "#0b2013" : "#180e24");
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 64) {
      g.fillStyle = (x / 64) % 2 ? "#ffb45e" : "#16181f";
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 32, 0); g.lineTo(x + 18, 26); g.lineTo(x - 14, 26);
      g.closePath(); g.fill();
    }
    g.strokeStyle = "#ffb45e"; g.lineWidth = 8; g.strokeRect(12, 40, w - 24, h - 54);
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = "#ffd9a0"; g.font = "900 118px Verdana, sans-serif";
    g.fillText("DEADWEIGHT GP", w / 2, 128);
    g.fillStyle = "#ffffff"; g.font = "900 74px Verdana, sans-serif";
    g.fillText("1 ITEM = +8 KG = -6 KM/H", w / 2, 244);
  });
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(19.5, 3.9),
    new THREE.MeshBasicMaterial({ map: bannerTex, side: THREE.DoubleSide }));
  banner.position.set(0, 10.9, -0.95); banner.rotation.y = Math.PI; grp.add(banner);
  // FINISH board with a chequered frame above the banner
  const finTex = canvasTexture(1024, 208, (g, w, h) => {
    g.fillStyle = forest ? "#e8d9b8" : "#f2ede2"; g.fillRect(0, 0, w, h);
    const sq = 34;
    for (let x = 0; x < w / sq; x++) for (const y of [0, h - sq]) {
      g.fillStyle = (x + (y ? 1 : 0)) % 2 ? "#111318" : "#f2ede2";
      g.fillRect(x * sq, y, sq, sq);
    }
    g.fillStyle = "#16181f"; g.font = "900 104px Verdana, sans-serif";
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText("F I N I S H", w / 2, h / 2 + 6);
  });
  const fin = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 2.35),
    new THREE.MeshBasicMaterial({ map: finTex, side: THREE.DoubleSide }));
  fin.position.set(0, 14.65, -0.4); fin.rotation.y = Math.PI; grp.add(fin);
  // start lights under the banner
  box(grp, 6.4, 1.15, 0.5, 0x14161c, 0, 8.35, -0.95);
  for (let i = 0; i < 5; i++) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 16),
      new THREE.MeshBasicMaterial({ color: i < 3 ? 0xff4038 : 0x53e08a }));
    lamp.position.set(-2.4 + i * 1.2, 8.35, -1.3); grp.add(lamp);
    addGlow(grp, i < 3 ? 0xff4038 : 0x53e08a, 2.4, -2.4 + i * 1.2, 8.35, -1.45, 0.6);
  }
  void def;
  worldGroup.add(grp);
}
/* Timber Hollow dressing (Apih reference): dense dark forest, autumn
   foliage, giant root arches over the plank road, mushrooms, ferns,
   log fences, hanging lanterns and fireflies. */
function buildForestProps(def) {
  seed = 246813;
  const trunkMat = mat(0x2e1e12, 0.95);
  const trunkDark = mat(0x20140c, 0.95);
  const leafCols = [0x08301a, 0x0d4a26, 0x062816, 0x12572e, 0x0a3d20];
  const autumnCols = [0x7e2c14, 0x9e4418, 0x6e2012, 0x8a3616, 0x78300f];
  const leafMats = leafCols.map((c) => mat(c, 0.92));
  const autumnMats = autumnCols.map((c) => mat(c, 0.9));
  const trunkGeo = new THREE.CylinderGeometry(0.55, 1.05, 11, 8);
  const blobGeo = new THREE.IcosahedronGeometry(3.0, 1);
  const coneGeo = new THREE.ConeGeometry(3.1, 8.5, 9);
  const tree = (x, z, scale, autumn) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z); g.rotation.y = rnd() * 6.3; g.scale.setScalar(scale);
    const trunk = new THREE.Mesh(trunkGeo, rnd() > 0.5 ? trunkMat : trunkDark);
    trunk.position.y = 5.5; trunk.rotation.z = rr(-0.06, 0.06);
    trunk.castShadow = true; g.add(trunk);
    // root flare
    for (let i = 0; i < 4; i++) {
      const root = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.6, 6), trunkDark);
      const a = i * 1.57 + rr(-0.3, 0.3);
      root.position.set(Math.cos(a) * 0.95, 0.55, Math.sin(a) * 0.95);
      root.rotation.z = Math.cos(a) * 0.85; root.rotation.x = -Math.sin(a) * 0.85;
      g.add(root);
    }
    const mats = autumn ? autumnMats : leafMats;
    if (rnd() > 0.42) { // round canopy: layered blobs
      for (let i = 0; i < 4; i++) {
        const blob = new THREE.Mesh(blobGeo, mats[Math.floor(rnd() * mats.length)]);
        blob.position.set(rr(-1.9, 1.9), 11.5 + i * 1.7 + rr(-0.6, 0.6), rr(-1.9, 1.9));
        blob.scale.set(rr(0.85, 1.35), rr(0.7, 1.05), rr(0.85, 1.35));
        blob.castShadow = true; g.add(blob);
      }
    } else { // pine tiers
      for (let i = 0; i < 3; i++) {
        const cone = new THREE.Mesh(coneGeo, mats[Math.floor(rnd() * mats.length)]);
        cone.position.y = 10 + i * 3.4;
        cone.scale.setScalar(1.15 - i * 0.26);
        cone.castShadow = true; g.add(cone);
      }
    }
    worldGroup.add(g);
  };
  // dense wall of trees hugging both sides of the plank road
  for (let s = 0; s < trackLen; s += 12) {
    for (const side of [-1, 1]) {
      if (rnd() < 0.3) continue;
      const at = posAt(s + rr(-2.5, 2.5), side * rr(ROAD_HALF + 12, ROAD_HALF + 22), 0);
      tree(at.p.x, at.p.z, rr(0.85, 1.25), rnd() > 0.7);
    }
  }
  // deeper forest filling the infield and outside
  for (let i = 0; i < 100; i++) {
    const x = rr(-145, 145), z = rr(-135, 135);
    if (distToTrack(x, z) < 16) continue;
    tree(x, z, rr(1.1, 2.3), rnd() > 0.7);
  }
  // giant root arches spanning the road (the reference tunnel moment)
  const archMat = mat(0x38240f, 0.95);
  const archAt = (s, radius, tube) => {
    const at = posAt(s, 0, 0);
    const grp = new THREE.Group();
    grp.position.copy(at.p); grp.rotation.y = at.yaw;
    const arch = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 10, 28, Math.PI), archMat);
    arch.castShadow = true; grp.add(arch);
    const arch2 = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.94, tube * 0.62, 8, 24, Math.PI), trunkDark);
    arch2.position.z = 1.7; grp.add(arch2);
    // moss + autumn leaves clinging to the arch
    for (let i = 0; i < 8; i++) {
      const a = (i / 7) * Math.PI;
      const blob = new THREE.Mesh(blobGeo,
        (rnd() > 0.45 ? autumnMats : leafMats)[Math.floor(rnd() * 5)]);
      blob.position.set(Math.cos(a) * radius, Math.sin(a) * radius, rr(-1.2, 1.2));
      blob.scale.setScalar(rr(0.32, 0.6));
      grp.add(blob);
    }
    // hanging vines with lantern tips
    for (let i = 0; i < 3; i++) {
      const a = Math.PI * rr(0.35, 0.65);
      const x = Math.cos(a) * radius, y = Math.sin(a) * radius;
      const len = rr(2.2, 4.2);
      const vine = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, len, 5), mat(0x2e5c2e, 0.95));
      vine.position.set(x, y - len / 2, rr(-0.8, 0.8)); grp.add(vine);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xffc36b }));
      lamp.position.set(x, y - len, vine.position.z); grp.add(lamp);
      addGlow(grp, 0xffb45e, 3.6, x, y - len, vine.position.z, 0.55);
    }
    worldGroup.add(grp);
  };
  archAt(34, 11.5, 1.7);
  archAt(trackLen * 0.38, 12.5, 1.9);
  archAt(trackLen * 0.68, 11, 1.6);
  archAt(trackLen * 0.9, 12, 1.8);
  // log fences along the road edge
  const postGeo = new THREE.CylinderGeometry(0.22, 0.27, 1.5, 7);
  for (let s = 4; s < trackLen; s += 17) {
    for (const side of [-1, 1]) {
      const at = posAt(s, side * (ROAD_HALF + 2.6), 0);
      const post = new THREE.Mesh(postGeo, trunkDark);
      post.position.copy(at.p); post.position.y = 0.72; post.castShadow = true;
      worldGroup.add(post);
      const next = posAt(s + 17, side * (ROAD_HALF + 2.6), 0);
      const mid = at.p.clone().add(next.p).multiplyScalar(0.5);
      const len = at.p.distanceTo(next.p);
      for (const ry of [0.95]) {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, len, 6), trunkMat);
        rail.position.set(mid.x, ry, mid.z);
        rail.rotation.z = Math.PI / 2;
        rail.rotation.y = -Math.atan2(next.p.z - at.p.z, next.p.x - at.p.x);
        worldGroup.add(rail);
      }
    }
  }
  // mushrooms, ferns, rocks and red leaf plants at the roadside
  const capMats = [mat(0xc64a2e, 0.8), mat(0xe08a3e, 0.8), mat(0xa83c26, 0.8)];
  const stemMat = mat(0xe8d9b8, 0.9);
  for (let i = 0; i < 64; i++) {
    const s = rnd() * trackLen, side = rnd() > 0.5 ? 1 : -1;
    const at = posAt(s, side * rr(ROAD_HALF + 3.4, ROAD_HALF + 8.5), 0);
    const kind = rnd();
    if (kind < 0.34) { // mushroom cluster
      const n = 2 + Math.floor(rnd() * 3);
      for (let k = 0; k < n; k++) {
        const sc = rr(0.5, 1.5);
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * sc, 0.24 * sc, 0.8 * sc, 7), stemMat);
        stem.position.set(at.p.x + rr(-0.8, 0.8), 0.4 * sc, at.p.z + rr(-0.8, 0.8));
        worldGroup.add(stem);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.62 * sc, 0.55 * sc, 10),
          capMats[Math.floor(rnd() * capMats.length)]);
        cap.position.set(stem.position.x, 0.95 * sc, stem.position.z);
        cap.castShadow = true; worldGroup.add(cap);
      }
    } else if (kind < 0.72) { // fern / leaf plant
      const plant = new THREE.Mesh(new THREE.ConeGeometry(rr(0.9, 1.7), rr(1.1, 2.1), 7),
        (rnd() > 0.5 ? autumnMats : leafMats)[Math.floor(rnd() * 5)]);
      plant.position.copy(at.p); plant.position.y = 0.75;
      plant.scale.y = 0.8; plant.castShadow = true;
      worldGroup.add(plant);
    } else { // mossy rock
      const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(rr(0.7, 1.9), 0), mat(0x4a5548, 1));
      rock.position.copy(at.p); rock.position.y = 0.45;
      rock.scale.y = 0.62; rock.rotation.y = rnd() * 6.3;
      rock.castShadow = true; worldGroup.add(rock);
    }
  }
  // wooden signs naming the world (carved boards on posts)
  const boards = [["TIMBER", "HOLLOW"], ["DUMP IT", "OR DRAG IT"], ["8 KG", "PER CRATE"], ["LIGHT", "IS FAST"]];
  boards.forEach((b, i) => {
    const at = posAt(trackLen * (0.16 + i * 0.23), (i % 2 ? -1 : 1) * (ROAD_HALF + 9.5), 0);
    const grp = new THREE.Group(); grp.position.copy(at.p); grp.rotation.y = at.yaw + Math.PI;
    for (const sx of [-4.6, 4.6]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.44, 7.6, 8), trunkDark);
      post.position.set(sx, 3.8, 0); post.castShadow = true; grp.add(post);
    }
    box(grp, 13.6, 4.9, 0.45, 0x54381f, 0, 8.4, -0.3);
    const face = textPlane(b[0], b[1], 13, 4.4, "#2c1c10", "#ffd9a0");
    face.position.set(0, 8.4, 0.02); grp.add(face);
    for (let k = 0; k < 3; k++) addGlow(grp, 0xffc36b, 3.2, -4 + k * 4, 11.2, 0.6, 0.45);
    worldGroup.add(grp);
  });
  // lantern posts instead of street lamps
  for (let s = 14; s < trackLen; s += 56) {
    const side = (Math.floor(s / 56) % 2) ? 1 : -1;
    const at = posAt(s, side * (ROAD_HALF + 3.9), 0);
    const grp = new THREE.Group();
    grp.position.copy(at.p);
    grp.rotation.y = Math.atan2(-side * at.nor.x, -side * at.nor.z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 7.4, 8), trunkDark);
    pole.position.y = 3.7; pole.castShadow = true; grp.add(pole);
    const arm = box(grp, 0.24, 0.24, 3.2, 0x54381f, 0, 7.25, 1.5);
    arm.rotation.x = 0.08;
    box(grp, 0.95, 1.15, 0.95, 0x38251a, 0, 6.55, 2.95);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xffd9a0 }));
    bulb.position.set(0, 6.55, 2.95); grp.add(bulb);
    addGlow(grp, 0xffb45e, 7, 0, 6.55, 2.95, 0.65);
    worldGroup.add(grp);
  }
  // fireflies drifting through the trees
  const ffGeo = new THREE.BufferGeometry();
  const ffPos = [];
  for (let i = 0; i < 420; i++) {
    const at = posAt(rnd() * trackLen, rr(-26, 26), rr(0.8, 7.5));
    ffPos.push(at.p.x, at.p.y, at.p.z);
  }
  ffGeo.setAttribute("position", new THREE.Float32BufferAttribute(ffPos, 3));
  worldGroup.add(new THREE.Points(ffGeo,
    new THREE.PointsMaterial({ color: 0xffd98a, size: 1.1, map: glowTex, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })));
  void def;
}

function buildProps(def) {
  if (def.id === "forest") { buildForestProps(def); return; }
  seed = 987654;
  const containerCols = [0xa83c30, 0x27617e, 0xb87824, 0x34684a, 0x5e3f7e, 0x7e3350, 0x267a68, 0x8e4a2e];
  const pickCol = () => containerCols[Math.floor(rnd() * containerCols.length)];
  const pickLabel = () => CONTAINER_LABELS[Math.floor(rnd() * CONTAINER_LABELS.length)];
  // container stacks / rocks / neon pillars away from the road
  for (let i = 0; i < 150; i++) {
    const x = rr(-140, 140), z = rr(-130, 130);
    if (distToTrack(x, z) < 15.5) continue;
    if (def.id === "volcano") {
      const rock = new THREE.Mesh(new THREE.ConeGeometry(rr(2, 6.5), rr(3, 12), 7), mat(0x38242a, 1));
      rock.position.set(x, 1.6, z); rock.castShadow = true; worldGroup.add(rock);
      if (rnd() > 0.55) {
        const crack = new THREE.Mesh(new THREE.BoxGeometry(0.3, rr(1.5, 3.5), 0.3),
          new THREE.MeshBasicMaterial({ color: 0xff6a26 }));
        crack.position.set(x + rr(-1, 1), rr(0.8, 2), z + rr(-1, 1));
        crack.rotation.z = rr(-0.5, 0.5);
        worldGroup.add(crack);
      }
    } else if (def.id === "neon") {
      const hgt = rr(4, 16);
      const pil = box(worldGroup, 1.7, hgt, 1.7, 0x1c2440, x, hgt / 2, z, rr(0, 3));
      const glowCol = rnd() > 0.5 ? 0x4fd8e8 : 0xff4fd8;
      for (const gy of [hgt + 0.2, hgt * 0.55]) {
        const glow = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.34, 1.9),
          new THREE.MeshBasicMaterial({ color: glowCol }));
        glow.position.set(x, gy, z); glow.rotation.y = pil.rotation.y; worldGroup.add(glow);
      }
      addGlow(worldGroup, glowCol, 7, x, hgt + 0.4, z, 0.4);
    } else {
      const stack = 1 + Math.floor(rnd() * 3.4);
      const ry = rr(0, Math.PI);
      for (let k = 0; k < stack; k++)
        containerMesh(worldGroup, 9.6, 2.7, 3.6, pickCol(), pickLabel(),
          x + rr(-0.25, 0.25), 1.35 + k * 2.74, z + rr(-0.25, 0.25), ry + rr(-0.03, 0.03));
    }
  }
  // distant port skyline across the water: lit towers + crane silhouettes
  const facadeTex = canvasTexture(128, 256, (g, w, h) => {
    g.fillStyle = "#140a20"; g.fillRect(0, 0, w, h);
    for (let y = 12; y < h - 12; y += 24) for (let x = 10; x < w - 10; x += 22) {
      g.fillStyle = rnd() > 0.62 ? "rgba(255,190,105,0.5)" : "rgba(110,130,180,0.1)";
      g.fillRect(x, y, 9, 12);
    }
  });
  for (let i = 0; def.id !== "volcano" && i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + rr(-0.04, 0.04);
    const dist = rr(255, 325);
    const bw = rr(17, 34), bh = rr(10, 27);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bw),
      new THREE.MeshBasicMaterial({ map: facadeTex, fog: false }));
    tower.position.set(Math.cos(a) * dist, bh / 2 - 2, Math.sin(a) * dist);
    tower.rotation.y = -a;
    worldGroup.add(tower);
    if (rnd() > 0.6) {
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xff4038, fog: false }));
      beacon.position.set(tower.position.x, bh + 0.4, tower.position.z);
      worldGroup.add(beacon);
      blinkers.push({ mesh: beacon, phase: rnd() * 6 });
    }
  }
  // harbor cranes / volcano peak / neon arch silhouettes
  const buildCrane = (cx, cz, ry, scale, hangCol) => {
    const crane = new THREE.Group();
    crane.position.set(cx, 0, cz); crane.rotation.y = ry; crane.scale.setScalar(scale);
    const rust = 0x9e5228, rustDark = 0x74391c;
    for (const sx of [-8, 8]) for (const sz of [-3.4, 3.4])
      box(crane, 1.3, 31, 1.3, rust, sx, 15.5, sz);
    for (const sz of [-3.4, 3.4]) {
      box(crane, 17.5, 1.1, 1.1, rustDark, 0, 9, sz);
      box(crane, 17.5, 1.1, 1.1, rustDark, 0, 20, sz);
      for (let i = 0; i < 4; i++) {
        const brace = box(crane, 0.42, 12.5, 0.42, rustDark, -6 + i * 4, 14.5, sz);
        brace.rotation.z = (i % 2 ? 1 : -1) * 0.34;
      }
    }
    // boom reaching out over the water, counter-jib behind, tie bars
    box(crane, 46, 1.7, 1.7, rust, 7, 32.5, 0);
    box(crane, 2.2, 9, 2.2, rustDark, -2, 36.5, 0);
    for (const [tx, ty, len, rz] of [[16, 36.6, 30, -0.24], [-11, 36.2, 15, 0.42]]) {
      const tie = box(crane, len, 0.3, 0.3, 0x2c2026, tx, ty, 0);
      tie.rotation.z = rz;
    }
    // trolley, cables and a container hanging mid-lift
    box(crane, 3.2, 1.6, 2.6, 0x2c3342, 22, 31.2, 0);
    for (const dx of [-3.6, 3.6]) box(crane, 0.16, 15, 0.16, 0x1c1c22, 22 + dx, 23.2, 0);
    containerMesh(crane, 9.6, 2.7, 3.6, hangCol, "BALLAST", 22, 14.4, 0, 0);
    // operator cab with a lit window + aviation blinker on the apex
    box(crane, 3.4, 3.2, 3.4, 0xe8e4da, 17.5, 29.4, 0);
    const cabWin = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.5),
      new THREE.MeshBasicMaterial({ color: 0xffd9a0 }));
    cabWin.position.set(17.5, 29.8, -1.73); cabWin.rotation.y = Math.PI; crane.add(cabWin);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xff4038 }));
    beacon.position.set(-2, 41.6, 0); crane.add(beacon);
    blinkers.push({ mesh: beacon, phase: rnd() * 6 });
    addGlow(crane, 0xff4038, 5, -2, 41.6, 0, 0.5);
    worldGroup.add(crane);
    return crane;
  };
  if (def.id === "harbor") {
    buildCrane(-98, -84, 0.6, 1, 0x27617e);
    buildCrane(104, -58, -0.85, 1.08, 0xa83c30);
    buildCrane(92, 84, 2.4, 0.95, 0x34684a);
    // hero crane looming over the start straight's left shoulder
    const heroCraneAt = posAt(44, -42, 0);
    buildCrane(heroCraneAt.p.x, heroCraneAt.p.z, heroCraneAt.yaw + 2.55, 1.12, 0xb87824);
    // container ship riding at anchor east of the circuit, windows lit
    const ship = new THREE.Group(); ship.position.set(228, 0, 58); ship.rotation.y = -1.12;
    const hull = box(ship, 138, 11, 23, 0x33222e, 0, 2.5, 0);
    hull.material = mat(0x402630, 0.55, 0.35);
    box(ship, 140, 2.2, 24.5, 0x8e2f26, 0, -2.2, 0);
    box(ship, 132, 1.4, 21, 0x27313d, 0, 8.6, 0);
    for (let i = 0; i < 8; i++) {
      const stackH = 2 + (i % 3);
      for (let k = 0; k < stackH; k++)
        containerMesh(ship, 12.5, 3.1, 17, containerCols[(i + k * 3) % containerCols.length],
          CONTAINER_LABELS[(i + k) % CONTAINER_LABELS.length], -52 + i * 14.5, 10.9 + k * 3.2, 0, 0);
    }
    const castleTex = canvasTexture(256, 256, (g, w, h) => {
      g.fillStyle = "#ddd6c8"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#b8b0a0"; g.fillRect(0, 0, w, 26);
      for (let y = 44; y < h - 20; y += 36) for (let x = 16; x < w - 16; x += 34) {
        g.fillStyle = rnd() > 0.35 ? "#ffd9a0" : "#3a4252";
        g.fillRect(x, y, 20, 16);
      }
    });
    const castle = new THREE.Mesh(new THREE.BoxGeometry(15, 21, 19),
      new THREE.MeshStandardMaterial({ map: castleTex, roughness: 0.7 }));
    castle.position.set(60, 18, 0); castle.castShadow = true; ship.add(castle);
    box(ship, 1.1, 17, 1.1, 0x39404e, 60, 36, 0);
    const mastLight = new THREE.Mesh(new THREE.SphereGeometry(0.8, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xfff2d8 }));
    mastLight.position.set(60, 45, 0); ship.add(mastLight);
    addGlow(ship, 0xffd9a0, 17, 60, 45, 0, 0.6);
    const bowLight = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0x53e08a }));
    bowLight.position.set(-68, 11, 0); ship.add(bowLight);
    addGlow(ship, 0x53e08a, 11, -68, 11, 0, 0.55);
    worldGroup.add(ship);
  } else if (def.id === "volcano") {
    const peak = new THREE.Mesh(new THREE.ConeGeometry(58, 74, 9), mat(0x3d2a2e, 1));
    peak.position.set(-10, 34, -190); worldGroup.add(peak);
    const lava = new THREE.Mesh(new THREE.ConeGeometry(15, 20, 9),
      new THREE.MeshBasicMaterial({ color: 0xff6a26 }));
    lava.position.set(-10, 62, -190); worldGroup.add(lava);
  }
  // dressed stacks hugging the start straight so the cover frame is full:
  // corrugated walls with stencilled labels facing the grid
  if (def.id === "harbor") {
    const spots = [[-40, 17], [-24, 18], [-6, 19], [14, 18], [34, 19], [54, 17.5],
      [-34, -18], [30, -19], [50, -18], [70, -19.5]];
    spots.forEach(([s, lat], i) => {
      const at = posAt(s, lat, 0);
      const stack = i % 3 === 0 ? 3 : 2;
      for (let k = 0; k < stack; k++)
        containerMesh(worldGroup, 11, 2.85, 3.8, containerCols[(i * 2 + k) % containerCols.length],
          CONTAINER_LABELS[(i + k * 2) % CONTAINER_LABELS.length],
          at.p.x, 1.43 + k * 2.9, at.p.z, at.yaw + Math.PI / 2);
      // a work light on top of every other stack
      if (i % 2 === 0) addGlow(worldGroup, 0xffc98a, 5.5, at.p.x, stack * 2.9 + 0.8, at.p.z, 0.5);
    });
  }
  // lamp posts with arms reaching over the road + tire stacks
  for (let s = 8; s < trackLen; s += 30) {
    const side = (Math.floor(s / 30) % 2) ? 1 : -1;
    const at = posAt(s, side * (ROAD_HALF + 3.6), 0);
    const lampGrp = new THREE.Group();
    lampGrp.position.copy(at.p);
    lampGrp.rotation.y = Math.atan2(-side * at.nor.x, -side * at.nor.z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, 8.6, 10), mat(0x39404e, 0.6, 0.4));
    pole.position.y = 4.3; pole.castShadow = true; lampGrp.add(pole);
    const arm = box(lampGrp, 0.22, 0.22, 3.6, 0x39404e, 0, 8.55, 1.7);
    arm.rotation.x = 0.1;
    box(lampGrp, 0.85, 0.34, 1.5, 0x1d2026, 0, 8.5, 3.5);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0xffe2b0 }));
    bulb.position.set(0, 8.32, 3.5); lampGrp.add(bulb);
    addGlow(lampGrp, def.accent, 6.5, 0, 8.3, 3.5, 0.62);
    worldGroup.add(lampGrp);
  }
  const tireCols = [0x1d2026, 0xe8e4da, 0xc9332b];
  for (let s = 20; s < trackLen; s += 44) {
    for (const side of [-1, 1]) {
      const at = posAt(s + side * 5, side * (ROAD_HALF + 2.5), 0);
      for (let k = 0; k < 3; k++) {
        const tire = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.37, 12, 24),
          mat(tireCols[(k + (side > 0 ? 1 : 0)) % 3], 0.92));
        tire.rotation.x = Math.PI / 2;
        tire.position.copy(at.p); tire.position.y = 0.39 + k * 0.72;
        tire.castShadow = true; tire.receiveShadow = true; worldGroup.add(tire);
      }
    }
  }
  // billboards naming the world, framed and backlit
  const boards = [["BALLAST", "IS BALLAST"], ["DUMP IT", "OR DRAG IT"], ["8 KG", "PER CRATE"], ["LIGHT", "IS FAST"]];
  const buildBoard = (s, lat, b) => {
    const at = posAt(s, lat, 0);
    const grp = new THREE.Group(); grp.position.copy(at.p); grp.rotation.y = at.yaw + Math.PI;
    for (const sx of [-5.2, 5.2]) {
      box(grp, 0.55, 7.4, 0.55, 0x39404e, sx, 3.7, 0);
      const brace = box(grp, 0.3, 5.6, 0.3, 0x454f63, sx * 0.82, 2.6, 0);
      brace.rotation.z = (sx > 0 ? -1 : 1) * 0.42;
    }
    box(grp, 15.6, 5.6, 0.4, 0x232833, 0, 8.9, -0.28);
    const face = textPlane(b[0], b[1], 15, 5.1, "#1e1229", "#ffd9a0");
    face.position.set(0, 8.9, 0.02); grp.add(face);
    for (let i = 0; i < 4; i++) addGlow(grp, 0xffc98a, 3.4, -5.7 + i * 3.8, 11.9, 0.7, 0.42);
    worldGroup.add(grp);
  };
  boards.forEach((b, i) => {
    buildBoard(trackLen * (0.16 + i * 0.23), (i % 2 ? -1 : 1) * (ROAD_HALF + 10.5), b);
  });
  // one board the cover frame can read, past the gantry on the right
  buildBoard(58, ROAD_HALF + 11, ["DUMP IT", "OR DRAG IT"]);
  // grandstand facing the grid: tiered crowd, striped roof, floodlights
  const gs = posAt(26, -(ROAD_HALF + 17.5), 0);
  const stand = new THREE.Group();
  stand.position.copy(gs.p);
  stand.rotation.y = Math.atan2(gs.nor.x, gs.nor.z); // local +z toward the track
  const crowdTex = canvasTexture(1024, 128, (g, w, h) => {
    g.fillStyle = "#140a20"; g.fillRect(0, 0, w, h);
    const cols = ["#ffb45e", "#ff5347", "#4fd8e8", "#f2ede2", "#9be15d", "#c792ff", "#ffd23e"];
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i < 150; i++) {
        const x = 8 + i * (w - 16) / 150 + rr(-2, 2), y = 20 + row * 28;
        g.fillStyle = cols[Math.floor(rnd() * cols.length)];
        g.beginPath(); g.arc(x, y, 6.4, 0, 7); g.fill();
        g.fillRect(x - 6, y + 5, 12, 10);
      }
    }
  });
  for (let r = 0; r < 5; r++) {
    box(stand, 38, 1.25, 2.6, r % 2 ? 0x6e2c3c : 0x84364a, 0, 1.1 + r * 1.3, -r * 2.45);
    const crowd = new THREE.Mesh(new THREE.PlaneGeometry(37, 1.7),
      new THREE.MeshBasicMaterial({ map: crowdTex }));
    crowd.position.set(0, 2.1 + r * 1.3, -r * 2.45 + 1.15);
    stand.add(crowd);
  }
  box(stand, 38, 2.2, 0.6, 0x2c1836, 0, 0.9, 1.7); // front wall
  const standBanner = textPlane(def.name, "DEADWEIGHT GP", 24, 2.1, "#180e24", "#ffb45e");
  standBanner.position.set(0, 1.15, 2.05); stand.add(standBanner);
  const roofTex = canvasTexture(512, 128, (g, w, h) => {
    for (let x = 0; x < w; x += 64) {
      g.fillStyle = (x / 64) % 2 ? "#8e2f3a" : "#e8e0d0";
      g.fillRect(x, 0, 64, h);
    }
    g.fillStyle = "rgba(20,10,26,0.28)"; g.fillRect(0, h - 26, w, 26);
  });
  roofTex.wrapS = THREE.RepeatWrapping; roofTex.repeat.set(3, 1);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(41, 0.45, 15),
    new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.75 }));
  roof.position.set(0, 10.6, -4.6); roof.rotation.x = 0.13; roof.castShadow = true;
  stand.add(roof);
  for (const sx of [-19, -6.5, 6.5, 19]) box(stand, 0.55, 10.4, 0.55, 0x39404e, sx, 5.2, -10.6);
  for (const sx of [-19, 19]) box(stand, 0.55, 9.2, 0.55, 0x39404e, sx, 4.6, 1.2);
  // floodlight towers at both ends of the stand
  for (const sx of [-23, 23]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 17, 10), mat(0x39404e, 0.6, 0.4));
    pole.position.set(sx, 8.5, -2); pole.castShadow = true; stand.add(pole);
    box(stand, 3.6, 2.1, 0.5, 0x1d2026, sx, 17.6, -2);
    for (let i = 0; i < 6; i++) {
      const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.34, 14),
        new THREE.MeshBasicMaterial({ color: 0xfff2d8 }));
      lamp.position.set(sx - 1.25 + (i % 3) * 1.25, 18.05 - Math.floor(i / 3) * 0.95, -1.72);
      stand.add(lamp);
    }
    addGlow(stand, 0xffe2b0, 13, sx, 17.6, -1.2, 0.62);
  }
  worldGroup.add(stand);
}

/* ---------- karts ---------- */
function buildKart(color, number, isPlayer, name) {
  const grp = new THREE.Group();
  grp.scale.setScalar(isPlayer ? 1.17 : 1.09);
  const body = new THREE.Group(); grp.add(body);
  // glossy clearcoat paint that catches the dusk sun
  const paint = new THREE.MeshPhysicalMaterial({
    color, roughness: 0.34, metalness: 0.14, clearcoat: 0.55, clearcoatRoughness: 0.3,
    emissive: new THREE.Color(color).multiplyScalar(0.035),
  });
  const dark = mat(0x1a1d24, 0.72, 0.25);
  const chrome = mat(0xc8ced8, 0.22, 0.9);
  const limb = (ax, ay, az, bx, by, bz, r, material) => {
    const a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz);
    const len = a.distanceTo(b);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.88, r, len, 12), material);
    m.position.copy(a).lerp(b, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    m.castShadow = true; body.add(m);
    return m;
  };
  const addBox = (w, h, d, material, x, y, z, rx) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    m.position.set(x, y, z); if (rx) m.rotation.x = rx;
    m.castShadow = true; m.receiveShadow = true; body.add(m);
    return m;
  };
  // floor pan, main tub and top deck
  addBox(2.15, 0.16, 3.9, dark, 0, 0.32, 0.05);
  addBox(1.92, 0.52, 3.05, paint, 0, 0.62, -0.05);
  addBox(1.46, 0.3, 2.15, paint, 0, 0.94, -0.18);
  addBox(0.54, 0.09, 3.3, mat(0xf2ede2, 0.4, 0.1), 0, 1.12, 0.28); // centre stripe
  // tapered nose cone over a wide front wing with endplates
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.82, 1.65, 20), paint);
  nose.rotation.x = Math.PI / 2 - 0.1;
  nose.scale.set(1.45, 1, 0.66);
  nose.position.set(0, 0.72, 1.95); nose.castShadow = true; body.add(nose);
  addBox(2.55, 0.13, 0.66, dark, 0, 0.36, 2.42);
  addBox(2.55, 0.07, 0.2, paint, 0, 0.46, 2.3);
  for (const sx of [-1, 1]) addBox(0.09, 0.5, 0.72, paint, sx * 1.28, 0.55, 2.42);
  // side pods with black intakes and a number roundel
  const roundelTex = canvasTexture(160, 160, (g, w, h) => {
    g.fillStyle = "#f2ede2"; g.beginPath(); g.arc(80, 80, 74, 0, 7); g.fill();
    g.strokeStyle = "#16181f"; g.lineWidth = 9; g.beginPath(); g.arc(80, 80, 68, 0, 7); g.stroke();
    g.fillStyle = "#16181f"; g.font = "900 88px Verdana, sans-serif";
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(String(number), 80, 86);
  });
  const flames = [];
  for (const sx of [-1, 1]) {
    addBox(0.56, 0.56, 1.95, paint, sx * 1.08, 0.6, -0.22);
    addBox(0.1, 0.34, 1.15, dark, sx * 1.38, 0.64, -0.05); // intake mouth
    const roundel = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.78),
      new THREE.MeshBasicMaterial({ map: roundelTex, transparent: true }));
    roundel.position.set(sx * 1.445, 0.62, -0.78);
    roundel.rotation.y = sx * Math.PI / 2;
    body.add(roundel);
    // chrome exhaust angled up at the back, glowing throat, live flame
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.85, 14), chrome);
    exhaust.rotation.x = Math.PI / 2 + 0.28;
    exhaust.position.set(sx * 0.54, 0.74, -1.98); exhaust.castShadow = true; body.add(exhaust);
    const throat = new THREE.Mesh(new THREE.CircleGeometry(0.115, 14),
      new THREE.MeshBasicMaterial({ color: 0xffa03e }));
    throat.position.set(sx * 0.54, 0.86, -2.38); throat.rotation.y = Math.PI; body.add(throat);
    const flame = new THREE.Group();
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.88, 14),
      new THREE.MeshBasicMaterial({ color: 0xff5a1e, transparent: true, opacity: 0.4,
        blending: THREE.AdditiveBlending, depthWrite: false }));
    outer.rotation.x = -Math.PI / 2 - 0.28; outer.position.z = -0.5; flame.add(outer);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.56, 12),
      new THREE.MeshBasicMaterial({ color: 0xff9a2e, transparent: true, opacity: 0.6,
        blending: THREE.AdditiveBlending, depthWrite: false }));
    inner.rotation.x = -Math.PI / 2 - 0.28; inner.position.z = -0.34; flame.add(inner);
    flame.position.set(sx * 0.54, 0.88, -2.4);
    body.add(flame); flames.push(flame);
  }
  // engine cover behind the seat with cooling slats + taillight strip
  addBox(1.74, 0.66, 0.95, paint, 0, 0.8, -1.42);
  for (let i = 0; i < 4; i++) addBox(1.5, 0.09, 0.08, dark, 0, 0.62 + i * 0.17, -1.92);
  const tail = addBox(1.35, 0.15, 0.07,
    new THREE.MeshBasicMaterial({ color: 0xff2e2e }), 0, 1.06, -1.93);
  tail.castShadow = false;
  addGlow(body, 0xff4038, 1.7, 0, 1.06, -2.05, 0.5);
  // bucket seat with bolsters and a padded headrest
  addBox(1.08, 1.25, 0.26, dark, 0, 1.22, -0.78, -0.16);
  addBox(0.72, 0.42, 0.2, mat(0x2c2f38, 0.85), 0, 1.86, -0.88, -0.16);
  for (const sx of [-1, 1]) {
    addBox(0.24, 0.85, 0.75, dark, sx * 0.56, 1.05, -0.55, -0.1);
    addBox(0.2, 0.4, 1.05, dark, sx * 0.58, 0.78, 0.05);
  }
  // driver: race suit with chest panel, two-segment arms, gloves on the rim
  const suitCol = isPlayer ? 0xff8a2e : color;
  const suit = mat(suitCol, 0.68);
  const suitDark = mat(new THREE.Color(suitCol).multiplyScalar(0.55).getHex(), 0.75);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.5, 0.95, 18), suit);
  torso.position.set(0, 1.28, -0.44); torso.rotation.x = 0.13; torso.castShadow = true; body.add(torso);
  addBox(0.56, 0.72, 0.14, mat(0xf2ede2, 0.65), 0, 1.34, -0.06, 0.13); // chest panel
  addBox(0.12, 0.72, 0.16, suitDark, 0, 1.34, -0.05, 0.13); // zip strip
  addBox(0.78, 0.2, 0.5, suitDark, 0, 0.88, -0.3); // belt / hips
  for (const sx of [-1, 1]) {
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 12), suit);
    shoulder.position.set(sx * 0.44, 1.62, -0.42); shoulder.castShadow = true; body.add(shoulder);
    limb(sx * 0.46, 1.6, -0.4, sx * 0.62, 1.18, -0.02, 0.145, suit); // upper arm
    limb(sx * 0.62, 1.18, -0.02, sx * 0.31, 1.36, 0.36, 0.125, suit); // forearm
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 12), dark);
    glove.position.set(sx * 0.3, 1.38, 0.38); glove.castShadow = true; body.add(glove);
    limb(sx * 0.3, 0.86, -0.22, sx * 0.36, 0.78, 0.62, 0.17, suitDark); // thigh
    limb(sx * 0.36, 0.78, 0.62, sx * 0.34, 0.52, 1.18, 0.135, suitDark); // shin
    addBox(0.2, 0.14, 0.46, dark, sx * 0.34, 0.5, 1.34, -0.35); // boot
  }
  // glossy helmet: shell, centre stripe, curved smoked visor, chin bar
  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: isPlayer ? 0xffd23e : 0xf2ede2, roughness: 0.16, metalness: 0.1,
    clearcoat: 1, clearcoatRoughness: 0.12,
  });
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.47, 28, 22), helmetMat);
  helmet.position.set(0, 2.02, -0.38); helmet.castShadow = true; body.add(helmet);
  const hStripe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.92), paint);
  hStripe.position.set(0, 2.45, -0.38); hStripe.rotation.x = 0.06; body.add(hStripe);
  for (const sx of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.3, 0.62), paint);
    cheek.position.set(sx * 0.43, 1.92, -0.34); body.add(cheek);
  }
  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.487, 28, 14, Math.PI / 2 - 0.88, 1.76, 1.02, 0.66),
    new THREE.MeshPhysicalMaterial({ color: 0x10131c, roughness: 0.08, metalness: 0.65,
      clearcoat: 1, side: THREE.DoubleSide }));
  visor.position.copy(helmet.position); body.add(visor);
  addBox(0.62, 0.07, 0.1, mat(0xffb45e, 0.4), 0, 2.24, 0.06, 0.3); // visor tear-off strip
  addBox(0.58, 0.26, 0.3, helmetMat, 0, 1.74, 0.0); // chin bar
  addBox(0.4, 0.1, 0.08, dark, 0, 1.78, 0.16); // chin vent
  // steering column + rim with spokes and a coloured centre pad
  limb(0, 0.86, 0.72, 0, 1.3, 0.36, 0.07, dark);
  const steer = new THREE.Group();
  steer.position.set(0, 1.38, 0.34); steer.rotation.x = -0.52;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.065, 12, 32), dark);
  rim.castShadow = true; steer.add(rim);
  for (const rz of [0, Math.PI / 2]) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.09, 0.06), dark);
    spoke.rotation.z = rz; steer.add(spoke);
  }
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.09, 18), paint);
  pad.rotation.x = Math.PI / 2; steer.add(pad);
  body.add(steer);
  // high rear wing on twin pylons, clear of the crate stack, number plate
  // mounted on the wing so the cargo behind the seat is never hidden
  for (const sx of [-1, 1]) {
    limb(sx * 0.74, 1.05, -1.7, sx * 0.74, 2.32, -1.9, 0.085, dark);
    addBox(0.09, 0.66, 0.92, paint, sx * 1.22, 2.34, -1.9); // endplate
  }
  const wing = addBox(2.5, 0.13, 0.7, paint, 0, 2.44, -1.9, 0.2);
  wing.castShadow = true;
  addBox(2.5, 0.07, 0.24, mat(0xf2ede2, 0.4), 0, 2.54, -2.02, 0.2); // gurney stripe
  const plateTex = canvasTexture(192, 128, (g, w, h) => {
    g.fillStyle = "#f2ede2"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "#16181f"; g.lineWidth = 9; g.strokeRect(7, 7, w - 14, h - 14);
    g.fillStyle = "#16181f"; g.font = "900 82px Verdana, sans-serif";
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(String(number), w / 2, h / 2 + 5);
  });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.52),
    new THREE.MeshBasicMaterial({ map: plateTex, side: THREE.DoubleSide }));
  plate.position.set(-0.88, 2.42, -2.28); plate.rotation.y = Math.PI; body.add(plate);
  // wheels: treaded tyres, painted sidewall ring, five-spoke hubs
  const treadTex = canvasTexture(256, 64, (g, w, h) => {
    g.fillStyle = "#15171e"; g.fillRect(0, 0, w, h);
    g.fillStyle = "#262a34";
    for (let x = 0; x < w; x += 32) {
      g.beginPath(); g.moveTo(x, h); g.lineTo(x + 16, 8); g.lineTo(x + 30, 8); g.lineTo(x + 14, h);
      g.closePath(); g.fill();
    }
    g.fillStyle = "rgba(255,180,94,0.5)"; g.fillRect(0, 2, w, 4);
  });
  treadTex.wrapS = THREE.RepeatWrapping; treadTex.repeat.set(3, 1);
  const wheels = [];
  for (const [sx, sz, front] of [[-1, 1.32, 1], [1, 1.32, 1], [-1, -1.28, 0], [1, -1.28, 0]]) {
    const radius = front ? 0.45 : 0.54, width = front ? 0.42 : 0.56;
    const pivot = new THREE.Group();
    pivot.position.set(sx * 1.06, radius, sz);
    const spin = new THREE.Group(); pivot.add(spin);
    const tireSide = new THREE.MeshStandardMaterial({ map: treadTex, roughness: 0.95 });
    const tireCap = mat(0x1a1d24, 0.95);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 28),
      [tireSide, tireCap, tireCap]);
    tire.rotation.z = Math.PI / 2; tire.castShadow = true; spin.add(tire);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.72, 0.045, 10, 32),
      mat(0xe8e0d0, 0.7));
    ring.rotation.y = Math.PI / 2;
    ring.position.x = sx * (width / 2 + 0.012);
    spin.add(ring);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.42, radius * 0.42, width + 0.06, 18),
      mat(0xd8d2c4, 0.32, 0.65));
    hub.rotation.z = Math.PI / 2; spin.add(hub);
    for (let i = 0; i < 5; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(width + 0.1, radius * 0.62, 0.13), dark);
      spoke.rotation.x = (i / 5) * Math.PI;
      spin.add(spoke);
    }
    const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, width + 0.16, 6), paint);
    nut.rotation.z = Math.PI / 2; spin.add(nut);
    body.add(pivot);
    wheels.push({ pivot, spin, front: !!front });
  }
  // cargo crates: one per held item, big wooden boxes strapped on the
  // engine cover behind the seat, item stencilled on the rear face
  const woodTex = canvasTexture(256, 192, (g, w, h) => {
    g.fillStyle = "#9a7448"; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 48) {
      const pg = g.createLinearGradient(0, y, 0, y + 48);
      pg.addColorStop(0, "rgba(255,230,190,0.22)");
      pg.addColorStop(0.5, "rgba(0,0,0,0)");
      pg.addColorStop(1, "rgba(40,24,10,0.42)");
      g.fillStyle = pg; g.fillRect(0, y, w, 48);
      g.fillStyle = "rgba(46,30,14,0.85)"; g.fillRect(0, y, w, 4);
    }
    for (let i = 0; i < 130; i++) {
      g.strokeStyle = "rgba(80,54,26," + (0.16 + rnd() * 0.25).toFixed(2) + ")";
      g.lineWidth = 1.6;
      const y = rnd() * h;
      g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + rr(-5, 5), w * 0.7, y + rr(-5, 5), w, y);
      g.stroke();
    }
    g.strokeStyle = "rgba(46,30,14,0.9)"; g.lineWidth = 14; g.strokeRect(7, 7, w - 14, h - 14);
    g.fillStyle = "rgba(38,24,12,0.88)";
    g.font = "900 44px Verdana, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText("+8 KG", w / 2, h / 2);
  });
  const crates = [];
  for (let i = 0; i < MAX_ITEMS; i++) {
    const crate = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.88 });
    const rearMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
    const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.84, 1.02),
      [wood, wood, wood, wood, wood, rearMat]);
    boxMesh.castShadow = true; boxMesh.receiveShadow = true; crate.add(boxMesh);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(boxMesh.geometry),
      new THREE.LineBasicMaterial({ color: 0x3a2812 }));
    crate.add(edge);
    const strapMat = mat(0xd83a30, 0.62);
    const strapA = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.9, 0.2), strapMat);
    strapA.position.z = 0.3; crate.add(strapA);
    const strapB = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.9, 1.08), strapMat);
    strapB.position.x = -0.44; crate.add(strapB);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.1), chrome);
    buckle.position.set(-0.44, 0.12, -0.56); crate.add(buckle);
    crate.position.set(0, 1.44 + i * 0.86, -1.36);
    crate.rotation.y = (i - 1) * 0.045;
    crate.visible = false;
    crate.userData.rearMat = rearMat;
    body.add(crate); crates.push(crate);
  }
  // shield bubble, shown while the shield item is active
  const bubble = new THREE.Mesh(new THREE.SphereGeometry(2.15, 28, 20),
    new THREE.MeshBasicMaterial({ color: 0x4fd8e8, transparent: true, opacity: 0.16,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  bubble.scale.set(1, 0.8, 1.18);
  bubble.position.set(0, 1.3, -0.1);
  bubble.visible = false;
  body.add(bubble);
  // floating name plate so every rival (and the named loser) is readable
  const nameTex = canvasTexture(384, 96, (g, w, h) => {
    g.fillStyle = "rgba(16,10,24,0.86)";
    g.beginPath(); g.roundRect(6, 10, w - 12, h - 20, 34); g.fill();
    g.strokeStyle = hexCss(color); g.lineWidth = 6;
    g.beginPath(); g.roundRect(9, 13, w - 18, h - 26, 30); g.stroke();
    g.fillStyle = hexCss(color);
    g.beginPath(); g.arc(52, h / 2, 17, 0, 7); g.fill();
    g.fillStyle = "#ffffff";
    g.font = "900 52px Verdana, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(name || "", w / 2 + 26, h / 2 + 3);
  });
  const nameSprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: nameTex, transparent: true, depthWrite: false,
  }));
  nameSprite.scale.set(1.5, 0.38, 1);
  nameSprite.position.set(0, 3.3, -0.3);
  grp.add(nameSprite);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1.95, 28),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.035;
  shadow.scale.set(1, 1.38, 1);
  grp.add(shadow);
  return { grp, body, wheels, crates, steer, flames, bubble, nameSprite };
}
const crateTagTex = {};
for (const key of ITEM_KEYS) {
  crateTagTex[key] = canvasTexture(320, 224, (g, w, h) => {
    g.fillStyle = "#9a7448"; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 56) {
      g.fillStyle = "rgba(46,30,14,0.55)"; g.fillRect(0, y, w, 4);
    }
    g.fillStyle = ITEMS[key].color;
    g.beginPath(); g.roundRect(26, 22, w - 52, h - 44, 18); g.fill();
    g.strokeStyle = "#16181f"; g.lineWidth = 10;
    g.beginPath(); g.roundRect(26, 22, w - 52, h - 44, 18); g.stroke();
    g.fillStyle = "#16181f"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = "900 104px Verdana, sans-serif";
    g.fillText(ITEMS[key].icon, w / 2, h / 2 - 34);
    g.font = "900 54px Verdana, sans-serif";
    g.fillText("+8 KG", w / 2, h / 2 + 58);
  });
}
function syncCrates(racer) {
  racer.kart.crates.forEach((crate, i) => {
    const item = racer.items[i];
    crate.visible = !!item;
    if (item) {
      crate.userData.rearMat.map = crateTagTex[item];
      crate.userData.rearMat.needsUpdate = true;
    }
  });
  // suspension squat: the law you can see
  racer.kart.body.position.y = -0.085 * racer.items.length;
  racer.kart.body.rotation.x = 0.028 * racer.items.length;
}

/* ---------- racers & state ---------- */
const ROSTER = [
  { name: "YOU", color: 0xb02820, skill: 0 },
  { name: "MARA", color: 0x1f9ec4, skill: 1.0 },
  { name: "JUNO", color: 0xe8a81c, skill: 0.985 },
  { name: "PIKE", color: 0x6ab83a, skill: 0.972 },
  { name: "SOLA", color: 0x9a5ae0, skill: 0.96 },
  { name: "BRIX", color: 0xe06a1e, skill: 0.948 },
  { name: "TESS", color: 0xd83a9e, skill: 0.936 },
  { name: "OTTO", color: 0x4a74a8, skill: 0.924 },
];
let racers = [], itemBoxes = [], hazards = [], rockets = [];
let state = "menu"; // menu | countdown | race | results
let raceTime = 0, countdownT = 0, msg = "", msgT = 0;
let stats = null;
function freshStats() {
  return { pickups: 0, used: 0, dumped: 0, peakKg: 0, bestLap: null, lapStart: 0, spins: 0, hits: 0 };
}
function makeRacers() {
  for (const r of racers) scene.remove(r.kart.grp);
  racers = ROSTER.map((def, i) => {
    const kart = buildKart(def.color, i + 1, i === 0, def.name);
    scene.add(kart.grp);
    const row = Math.floor((7 - i) / 2); // player starts P8, MARA P7 just ahead
    return {
      ...def, idx: i, kart, dist: -7 - row * 7 - (i === 0 ? 0.6 : 0), lat: (i % 2 ? 3.4 : -3.4),
      speed: 0, items: [], spinT: 0, shieldT: 0, boostT: 0, drift: 0,
      aiLat: 0, aiThink: rnd() * 2, useT: 0, finished: false, finishTime: 0,
      wheelSpin: 0, steerVis: 0,
    };
  });
  racers[0].items = ["rocket"];
  racers[1].items = ["shield"];
  racers.forEach(syncCrates);
}
function makeItemBoxes() {
  for (const b of itemBoxes) scene.remove(b.mesh);
  itemBoxes = [];
  const tex = canvasTexture(256, 256, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#ffd23e"); bg.addColorStop(0.55, "#ffb45e"); bg.addColorStop(1, "#e87a26");
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = "#7a3a10"; g.lineWidth = 16; g.strokeRect(14, 14, w - 28, h - 28);
    g.strokeStyle = "rgba(255,246,220,0.85)"; g.lineWidth = 6; g.strokeRect(34, 34, w - 68, h - 68);
    g.fillStyle = "#5e2a08"; g.font = "900 158px Verdana, sans-serif";
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText("?", w / 2, h / 2 - 18);
    g.font = "900 40px Verdana, sans-serif";
    g.fillText("+8 KG", w / 2, h - 52);
    for (const [cx, cy] of [[30, 30], [w - 30, 30], [30, h - 30], [w - 30, h - 30]]) {
      g.fillStyle = "#5e2a08"; g.beginPath(); g.arc(cx, cy, 11, 0, 7); g.fill();
    }
  });
  for (const frac of [0.02, 0.3, 0.52, 0.76]) {
    for (const lat of [-4.2, 0, 4.2]) {
      const grp = new THREE.Group();
      const spin = new THREE.Mesh(new THREE.BoxGeometry(2.05, 2.05, 2.05),
        new THREE.MeshStandardMaterial({ map: tex, emissive: 0xdd8822, emissiveMap: tex,
          emissiveIntensity: 0.62, roughness: 0.42 }));
      spin.castShadow = true;
      grp.add(spin);
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(spin.geometry),
        new THREE.LineBasicMaterial({ color: 0xfff2d8 }));
      spin.add(edge);
      addGlow(grp, 0xffb45e, 9, 0, 0, 0, 0.7);
      // light beam so the row reads from half a straight away
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.95, 9.5, 18, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xffb45e, transparent: true, opacity: 0.2,
          blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      beam.position.y = 2.6;
      grp.add(beam);
      const pad = new THREE.Mesh(new THREE.CircleGeometry(1.75, 26),
        new THREE.MeshBasicMaterial({ color: 0xffb45e, transparent: true, opacity: 0.34,
          blending: THREE.AdditiveBlending, depthWrite: false }));
      pad.rotation.x = -Math.PI / 2; pad.position.y = -1.92;
      grp.add(pad);
      scene.add(grp);
      itemBoxes.push({ s: frac * trackLen, lat, mesh: grp, spin, respawn: 0 });
    }
  }
  syncItemBoxes(1.25);
}
function syncItemBoxes(t) {
  for (const b of itemBoxes) {
    b.mesh.visible = b.respawn <= 0;
    const at = posAt(b.s, b.lat, 2.0 + Math.sin(t * 2.4 + b.s) * 0.24);
    b.mesh.position.copy(at.p);
    b.spin.rotation.y = t * 1.7 + b.s;
    b.spin.rotation.x = Math.sin(t * 2 + b.s) * 0.16;
  }
}
function clearTransient() {
  for (const h of hazards) scene.remove(h.mesh);
  for (const r of rockets) scene.remove(r.mesh);
  hazards = []; rockets = [];
}
function resetRace() {
  clearTransient();
  makeRacers(); makeItemBoxes();
  raceTime = 0; stats = freshStats(); msg = ""; msgT = 0;
  state = "menu";
}
function standings() {
  return [...racers].sort((a, b) => b.dist - a.dist);
}
function playerPos() { return standings().indexOf(racers[0]) + 1; }
function lapOf(r) { return Math.min(LAPS, Math.floor(Math.max(0, r.dist) / trackLen) + 1); }
function say(text) { msg = text; msgT = 2.6; }

/* ---------- items in play ---------- */
function grantItem(racer) {
  if (racer.items.length >= MAX_ITEMS) return null;
  const pos = standings().indexOf(racer) + 1;
  const pool = pos <= 2 ? ["banana", "oil", "shield", "turbo"]
    : pos <= 5 ? ITEM_KEYS : ["rocket", "turbo", "magnet", "rocket", "shield"];
  const item = pool[Math.floor(rnd() * pool.length)];
  racer.items.push(item); syncCrates(racer);
  if (racer.idx === 0) {
    stats.pickups++; stats.peakKg = Math.max(stats.peakKg, kgFor(racer.items.length));
    say(ITEMS[item].name + " CRATE ON: +" + KG_PER_ITEM + " KG, TOP " + topSpeedFor(racer.items.length) + " KM/H");
  }
  return item;
}
function dropHazard(racer, kind) {
  const s = racer.dist - 4;
  const mesh = kind === "banana"
    ? new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), mat(0xffd23e, 0.6))
    : new THREE.Mesh(new THREE.CircleGeometry(1.7, 20),
        new THREE.MeshStandardMaterial({ color: 0x14161c, roughness: 0.25, metalness: 0.4 }));
  if (kind === "oil") mesh.rotation.x = -Math.PI / 2;
  scene.add(mesh);
  hazards.push({ s, lat: racer.lat, kind, mesh, owner: racer.idx, age: 0 });
}
function useItem(racer) {
  const item = racer.items.shift();
  if (!item) return null;
  syncCrates(racer);
  if (racer.idx === 0) stats.used++;
  if (item === "turbo") { racer.boostT = 2.5; if (racer.idx === 0) say("TURBO: +25 KM/H, CRATE GONE"); }
  else if (item === "shield") { racer.shieldT = 6; if (racer.idx === 0) say("SHIELD UP FOR 6 S"); }
  else if (item === "banana" || item === "oil") dropHazard(racer, item);
  else if (item === "magnet") {
    const ahead = standings().filter((r) => r.dist > racer.dist && r.dist - racer.dist < 30 && r.items.length);
    if (ahead.length) {
      const victim = ahead[ahead.length - 1];
      const stolen = victim.items.pop(); syncCrates(victim);
      racer.items.push(stolen); syncCrates(racer);
      if (racer.idx === 0) say("MAGNET STOLE " + victim.name + "'S " + ITEMS[stolen].name);
    } else if (racer.idx === 0) say("MAGNET FOUND NOTHING AHEAD");
  } else if (item === "rocket") {
    const mesh = new THREE.Group();
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.6, 16), mat(0xff5347, 0.35, 0.2));
    tube.rotation.x = Math.PI / 2; tube.castShadow = true; mesh.add(tube);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.3, 16), mat(0xf2ede2, 0.4));
    band.rotation.x = Math.PI / 2; band.position.z = 0.42; mesh.add(band);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.78, 16), mat(0xf2ede2, 0.35));
    tip.rotation.x = Math.PI / 2; tip.position.z = 1.18; mesh.add(tip);
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.62, 0.55), mat(0xffd23e, 0.5));
      const a = i * Math.PI / 2 + Math.PI / 4;
      fin.position.set(Math.cos(a) * 0.4, Math.sin(a) * 0.4, -0.72);
      fin.rotation.z = a + Math.PI / 2;
      mesh.add(fin);
    }
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.5, 14),
      new THREE.MeshBasicMaterial({ color: 0xff9a3e, transparent: true, opacity: 0.9,
        blending: THREE.AdditiveBlending, depthWrite: false }));
    flame.rotation.x = -Math.PI / 2; flame.position.z = -1.5; mesh.add(flame);
    addGlow(mesh, 0xff9a3e, 3.2, 0, 0, -0.9, 0.7);
    scene.add(mesh);
    rockets.push({ dist: racer.dist + 3, lat: racer.lat, owner: racer.idx, mesh, life: 4 });
    if (racer.idx === 0) say("ROCKET AWAY: BACK TO " + topSpeedFor(racer.items.length) + " KM/H");
  }
  return item;
}
function dumpItem(racer) {
  const item = racer.items.pop();
  if (!item) return null;
  syncCrates(racer);
  if (racer.idx === 0) { stats.dumped++; say("DUMPED " + ITEMS[item].name + ": -" + KG_PER_ITEM + " KG, TOP " + topSpeedFor(racer.items.length) + " KM/H"); }
  return item;
}
function spinOut(racer, byPlayer) {
  if (racer.shieldT > 0) { if (byPlayer) say(racer.name + "'S SHIELD ATE IT"); return false; }
  racer.spinT = 1.6;
  if (racer.items.length) { racer.items.pop(); syncCrates(racer); }
  if (racer.idx === 0) { stats.spins++; say("SPUN OUT: A CRATE TORE LOOSE"); }
  if (byPlayer) stats.hits++;
  return true;
}

/* ---------- input ---------- */
const keys = {};
let mouseSteer = 0;
addEventListener("keydown", (e) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys[e.code] = true;
  if (state === "menu") {
    if (e.code === "Digit1" || e.code === "Digit2" || e.code === "Digit3") loadTrack(Number(e.code.slice(-1)) - 1);
    if (e.code === "Enter" || e.code === "Space") startCountdown();
  } else if (state === "race") {
    if (e.code === "Space" || e.code === "KeyE") useItem(racers[0]);
    if (e.code === "KeyQ") dumpItem(racers[0]);
    if (e.code === "KeyR") { resetRace(); }
  } else if (state === "results" && (e.code === "Enter" || e.code === "KeyR")) resetRace();
});
addEventListener("keyup", (e) => { keys[e.code] = false; });
hud.addEventListener("pointermove", (e) => {
  const r = hud.getBoundingClientRect();
  mouseSteer = ((e.clientX - r.left) / r.width) * 2 - 1;
});
hud.addEventListener("pointerdown", (e) => {
  const r = hud.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H;
  if (state === "menu") {
    if (y > 640 && y < 712) {
      const t = Math.floor((x - 300) / 230);
      if (t >= 0 && t < 3 && x > 300 && x < 990) { loadTrack(t); return; }
    }
    startCountdown();
  } else if (state === "race") {
    if (x > W - 300 && y > H - 190) useItem(racers[0]);
    else if (x < 300 && y > H - 190) dumpItem(racers[0]);
  } else if (state === "results") resetRace();
});
function startCountdown() { state = "countdown"; countdownT = 3.2; say(""); }
function loadTrack(i) {
  trackIdx = i;
  buildCurve(TRACKS[i]);
  buildWorld(TRACKS[i]);
  resetRace();
}

/* ---------- simulation ---------- */
function updatePlayer(dt) {
  const p = racers[0];
  const up = keys.KeyW || keys.ArrowUp, down = keys.KeyS || keys.ArrowDown;
  const left = keys.KeyA || keys.ArrowLeft, right = keys.KeyD || keys.ArrowRight;
  let steer = (left ? -1 : 0) + (right ? 1 : 0);
  if (!steer && Math.abs(mouseSteer) > 0.55 && up) steer = Math.sign(mouseSteer) * 0.7;
  p.steerVis += (steer - p.steerVis) * Math.min(1, dt * 10);
  let top = topSpeedFor(p.items.length);
  if (p.boostT > 0) top += 25;
  if (Math.abs(p.lat) > ROAD_HALF) top = Math.min(top, 56); // gravel shoulder
  // slipstream: tucked behind a rival
  const draft = racers.some((r) => r.idx !== 0 && r.dist > p.dist && r.dist - p.dist < 13 && Math.abs(r.lat - p.lat) < 1.8);
  if (draft) top += 7;
  p.drafting = draft;
  if (p.spinT > 0) {
    p.speed = Math.max(18, p.speed - 90 * dt);
  } else if (up || SHOT) {
    const accel = p.speed < top ? 34 * (1 - p.speed / (top * 1.6)) + 9 : 0;
    p.speed = Math.min(top, p.speed + accel * dt);
    if (p.speed > top) p.speed = Math.max(top, p.speed - 26 * dt);
  } else if (down) {
    p.speed = Math.max(0, p.speed - 62 * dt);
  } else {
    p.speed = Math.max(0, p.speed - 13 * dt);
  }
  const drifting = (keys.ShiftLeft || keys.ShiftRight) && steer !== 0 && p.speed > 55;
  if (drifting) p.drift = Math.min(1.6, p.drift + dt);
  else if (p.drift > 0) {
    if (p.drift > 0.55) { p.boostT = Math.max(p.boostT, p.drift * 0.9); say("DRIFT BOOST"); }
    p.drift = 0;
  }
  const latRate = steer * (7.5 + p.speed * 0.055) * (drifting ? 1.45 : 1);
  p.lat = Math.max(-11.5, Math.min(11.5, p.lat + latRate * dt));
  advance(p, dt);
}
function updateAI(r, dt) {
  r.aiThink -= dt;
  if (r.aiThink <= 0) {
    r.aiThink = rr(0.7, 1.8);
    r.aiLat = rr(-4.6, 4.6);
    if (r.items.length && rnd() < 0.4) r.useT = rr(0.4, 2.2);
  }
  if (r.useT > 0) { r.useT -= dt; if (r.useT <= 0) useItem(r); }
  const gap = r.dist - racers[0].dist;
  const rubber = Math.max(-5, Math.min(5, -gap * 0.03));
  let top = (BASE_TOP * r.skill + rubber) - KMH_PER_ITEM * r.items.length;
  if (r.boostT > 0) top += 25;
  if (Math.abs(r.lat) > ROAD_HALF) top = Math.min(top, 58);
  if (r.spinT > 0) r.speed = Math.max(16, r.speed - 90 * dt);
  else r.speed += Math.max(-40 * dt, Math.min(26 * dt, (top - r.speed) * dt * 0.9));
  r.lat += Math.max(-4.5 * dt, Math.min(4.5 * dt, (r.aiLat - r.lat) * dt * 1.4));
  r.steerVis = Math.max(-1, Math.min(1, (r.aiLat - r.lat) * 0.3));
  advance(r, dt);
}
function advance(r, dt) {
  const before = r.dist;
  r.dist += (r.speed / 3.6) * dt;
  r.wheelSpin += (r.speed / 3.6) * dt / 0.46;
  if (r.spinT > 0) r.spinT -= dt;
  if (r.shieldT > 0) r.shieldT -= dt;
  if (r.boostT > 0) r.boostT -= dt;
  // lap crossing
  const lapBefore = Math.floor(Math.max(0, before) / trackLen);
  const lapAfter = Math.floor(Math.max(0, r.dist) / trackLen);
  if (lapAfter > lapBefore && before > 0) {
    if (r.idx === 0) {
      const lapTime = raceTime - stats.lapStart;
      if (stats.bestLap === null || lapTime < stats.bestLap) stats.bestLap = lapTime;
      stats.lapStart = raceTime;
      if (lapAfter < LAPS) say(lapAfter === LAPS - 1 ? "FINAL LAP" : "LAP " + (lapAfter + 1) + " / " + LAPS);
    }
  }
  if (!r.finished && r.dist >= LAPS * trackLen) {
    r.finished = true; r.finishTime = raceTime;
    if (r.idx === 0) finishRace();
  }
  // item boxes
  for (const b of itemBoxes) {
    if (b.respawn > 0) continue;
    let ds = Math.abs(((r.dist - b.s) % trackLen + trackLen * 1.5) % trackLen - trackLen / 2);
    if (ds < 2.6 && Math.abs(r.lat - b.lat) < 2.2 && r.items.length < MAX_ITEMS) {
      if (grantItem(r)) b.respawn = 6;
    }
  }
  // hazards
  for (const h of hazards) {
    if (h.owner === r.idx && h.age < 1.2) continue;
    let ds = Math.abs(((r.dist - h.s) % trackLen + trackLen * 1.5) % trackLen - trackLen / 2);
    if (ds < 2.2 && Math.abs(r.lat - h.lat) < (h.kind === "oil" ? 2.4 : 1.6) && r.spinT <= 0) {
      if (spinOut(r, h.owner === 0)) h.age = 99;
    }
  }
}
function updateRockets(dt) {
  for (const rk of rockets) {
    rk.dist += 52 * dt; rk.life -= dt;
    const target = racers.filter((r) => r.idx !== rk.owner && r.dist > rk.dist - 2 && r.dist - rk.dist < 3.2 && Math.abs(r.lat - rk.lat) < 3.4)
      .sort((a, b) => a.dist - b.dist)[0];
    if (target) { spinOut(target, rk.owner === 0); rk.life = 0; }
  }
  rockets = rockets.filter((rk) => {
    if (rk.life <= 0) { scene.remove(rk.mesh); return false; }
    return true;
  });
}
function finishRace() {
  state = "results";
}
function grade() {
  const pos = playerPos();
  if (pos === 1) return "S";
  if (pos <= 3) return "A";
  if (pos <= 5) return "B";
  return "C";
}
function fmtTime(t) {
  if (t === null || t === undefined) return "--:--.-";
  const m = Math.floor(t / 60), s = t - m * 60;
  return m + ":" + s.toFixed(1).padStart(4, "0");
}
function update(dt) {
  if (msgT > 0) msgT -= dt;
  const t = performance.now() / 1000;
  for (const b of itemBoxes) if (b.respawn > 0) b.respawn -= dt;
  syncItemBoxes(t);
  for (const h of hazards) {
    h.age += dt;
    const at = posAt(h.s, h.lat, h.kind === "oil" ? 0.07 : 0.5);
    h.mesh.position.copy(at.p);
  }
  hazards = hazards.filter((h) => {
    if (h.age > 25) { scene.remove(h.mesh); return false; }
    return true;
  });
  if (state === "countdown") {
    countdownT -= dt;
    if (countdownT <= 0) { state = "race"; raceTime = 0; stats.lapStart = 0; say("GO: LIGHT IS FAST"); }
  } else if (state === "race") {
    raceTime += dt;
    updatePlayer(dt);
    for (const r of racers.slice(1)) updateAI(r, dt);
    updateRockets(dt);
  }
  syncKartMeshes(t);
  syncCamera(dt);
}
function syncKartMeshes(t) {
  for (const r of racers) {
    const at = posAt(r.dist, r.lat, 0);
    r.kart.grp.position.copy(at.p);
    let yaw = at.yaw + r.steerVis * 0.16;
    if (r.spinT > 0) yaw += (1.6 - r.spinT) * 6.5;
    r.kart.grp.rotation.y = yaw;
    r.kart.body.rotation.z = -r.steerVis * 0.09;
    r.kart.body.position.y = -0.085 * r.items.length + Math.sin(t * 17 + r.idx * 2) * 0.014 * Math.min(1, r.speed / 60);
    for (const w of r.kart.wheels) {
      w.spin.rotation.x = r.wheelSpin;
      if (w.front) w.pivot.rotation.y = r.steerVis * 0.42;
    }
    r.kart.steer.rotation.z = -r.steerVis * 0.9;
    // exhaust flames breathe with speed; turbo stretches them
    const flameScale = 0.24 + Math.min(1, r.speed / 118) * 0.62 + (r.boostT > 0 ? 0.6 : 0);
    r.kart.flames.forEach((flame, fi) => {
      const flicker = 1 + Math.sin(t * 31 + r.idx * 7 + fi * 3.1) * 0.16;
      flame.scale.set(flicker, flicker, flameScale * flicker);
      flame.visible = r.speed > 4 || state === "menu";
    });
    r.kart.bubble.visible = r.shieldT > 0;
    if (r.kart.bubble.visible) {
      const pulse = 1 + Math.sin(t * 6 + r.idx) * 0.03;
      r.kart.bubble.scale.set(pulse, 0.8 * pulse, 1.18 * pulse);
    }
  }
  for (const bl of blinkers) bl.mesh.visible = Math.sin(t * 2.6 + bl.phase) > -0.25;
  for (const rk of rockets) {
    const at = posAt(rk.dist, rk.lat, 0.9);
    rk.mesh.position.copy(at.p);
    rk.mesh.rotation.y = at.yaw;
  }
}
let camPos = new THREE.Vector3(0, 8, -90);
function syncCamera(dt) {
  const p = racers[0];
  let behind, ahead, targetFov;
  if (state === "menu") {
    // cinematic grid framing: hero kart big in the left foreground, MARA
    // beside it, the whole grid, gantry and item row down the straight
    const sway = SHOT ? 0 : Math.sin(performance.now() / 2600) * 0.55;
    behind = posAt(p.dist - 10.8, p.lat - 6.1 + sway, 4.55);
    ahead = posAt(p.dist + 16, 0.7, 2.0);
    targetFov = 56;
  } else if (state === "results") {
    behind = posAt(p.dist - 10.5, p.lat * 0.7, 5.2);
    ahead = posAt(p.dist + 14, p.lat * 0.85, 1.4);
    targetFov = 57;
  } else {
    behind = posAt(p.dist - 9.7, p.lat * 0.82, 4.15);
    ahead = posAt(p.dist + 15, p.lat * 0.86, 1.35);
    targetFov = 57 + Math.min(11, p.speed * 0.09) + (p.boostT > 0 ? 5 : 0);
  }
  const k = SHOT ? 1 : Math.min(1, dt * 4.2);
  camPos.lerp(behind.p, k);
  camera.position.copy(camPos);
  camera.lookAt(ahead.p);
  camera.fov += (targetFov - camera.fov) * (SHOT ? 1 : Math.min(1, dt * 3));
  camera.updateProjectionMatrix();
}

/* ---------- HUD ---------- */
function panel(x, y, w, h, fill) {
  hx.save();
  hx.shadowColor = "rgba(0,0,0,0.55)";
  hx.shadowBlur = 8;
  hx.shadowOffsetY = 5;
  if (fill) {
    hx.fillStyle = fill;
  } else {
    const grad = hx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, "rgba(10,30,20,0.78)");
    grad.addColorStop(1, "rgba(6,20,13,0.78)");
    hx.fillStyle = grad;
  }
  hx.beginPath();
  hx.roundRect(x, y, w, h, 14);
  hx.fill();
  hx.restore();
  hx.strokeStyle = "rgba(255,195,107,0.35)";
  hx.lineWidth = 2;
  hx.beginPath();
  hx.roundRect(x, y, w, h, 14);
  hx.stroke();
  hx.fillStyle = "rgba(255,210,160,0.16)";
  hx.beginPath();
  hx.roundRect(x + 3, y + 3, w - 6, 3, 2);
  hx.fill();
}
function text(str, x, y, size, color, align, weight) {
  hx.font = (weight || 800) + " " + size + "px Verdana, Geneva, sans-serif";
  hx.fillStyle = color; hx.textAlign = align || "left"; hx.textBaseline = "middle";
  hx.fillText(str, x, y);
}
function rivalAhead() {
  const p = racers[0];
  const ahead = standings().filter((r) => r.dist > p.dist);
  return ahead.length ? ahead[ahead.length - 1] : null;
}
function drawDilemma(finalLap) {
  const p = racers[0];
  const rival = rivalAhead();
  const rivalName = rival ? rival.name : "MARA";
  const held = p.items.length;
  const holdTop = topSpeedFor(held), fireTop = topSpeedFor(Math.max(0, held - 1));
  panel(24, 664, 604, 82, "rgba(52,26,14,0.88)");
  panel(652, 664, 604, 82, "rgba(13,48,30,0.88)");
  text(finalLap ? "HOLD ROCKET TO THE LINE" : "HOLD ROCKET FOR LAP 3", 48, 690, 30, "#ffd9a0", "left", 900);
  text(holdTop + " KM/H", 48, 724, 36, "#ff8a7a", "left", 900);
  text("+" + kgFor(held) + " KG \u00b7 " + rivalName + " PULLS AWAY", 606, 724, 21, "#f2ede2", "right");
  text(finalLap ? "FIRE NOW, FINISH EMPTY" : "FIRE AT THE LIGHTS", 676, 690, 30, "#b8f0d8", "left", 900);
  text(fireTop + " KM/H", 676, 724, 36, "#53e08a", "left", 900);
  text(rivalName + " SPINS \u00b7 NOTHING LEFT", 1234, 724, 21, "#f2ede2", "right");
}
function drawHUD() {
  const p = racers[0];
  hx.clearRect(0, 0, W, H);
  // soft vignette to seat the scene in the dusk
  const vig = hx.createRadialGradient(W / 2, H * 0.46, H * 0.42, W / 2, H * 0.52, H * 0.98);
  vig.addColorStop(0, "rgba(10,4,18,0)");
  vig.addColorStop(1, "rgba(10,4,18,0.42)");
  hx.fillStyle = vig;
  hx.fillRect(0, 0, W, H);
  // law banner
  const bannerGrad = hx.createLinearGradient(0, 0, W, 64);
  bannerGrad.addColorStop(0, "rgba(14,44,28,0.95)");
  bannerGrad.addColorStop(0.5, "rgba(10,32,20,0.95)");
  bannerGrad.addColorStop(1, "rgba(44,32,16,0.95)");
  hx.fillStyle = bannerGrad; hx.fillRect(0, 0, W, 64);
  hx.fillStyle = "rgba(255,180,94,0.8)"; hx.fillRect(0, 64, W, 3);
  text("DEADWEIGHT GP", 28, 33, 26, "#ffd9a0", "left", 900);
  text("1 ITEM HELD = +8 KG = −6 KM/H", 790, 33, 44, "#ffffff", "center", 900);
  // left: position / lap / time
  panel(24, 82, 232, 128);
  text("P" + playerPos() + " / 8", 42, 116, 44, "#ffffff", "left", 900);
  text("LAP " + lapOf(p) + " / " + LAPS, 42, 156, 28, "#ffd9a0", "left", 900);
  text(fmtTime(raceTime), 42, 190, 23, "#cfd6e4");
  const rival = rivalAhead();
  if (rival) {
    const gap = Math.max(0, (rival.dist - p.dist) / Math.max(8, p.speed / 3.6));
    text(rival.name + " +" + gap.toFixed(1) + "S", 240, 190, 19, "#ff8a7a", "right");
  }
  // right: speed / weight / crates
  panel(1042, 82, 214, 158);
  text(String(Math.round(p.speed)), 1172, 120, 50, "#ffffff", "right", 900);
  text("KM/H", 1182, 124, 20, "#cfd6e4");
  text("TOP " + topSpeedFor(p.items.length) + (p.boostT > 0 ? "+25" : ""), 1060, 162, 21, "#ffd9a0", "left", 900);
  text("+" + kgFor(p.items.length) + " KG", 1240, 162, 21, p.items.length ? "#ff8a7a" : "#53e08a", "right", 900);
  for (let i = 0; i < MAX_ITEMS; i++) {
    const x = 1060 + i * 62, item = p.items[i];
    hx.fillStyle = item ? ITEMS[item].color : "rgba(255,255,255,0.10)";
    hx.strokeStyle = "rgba(255,255,255,0.5)"; hx.lineWidth = 2;
    hx.beginPath(); hx.roundRect(x, 182, 52, 46, 9); hx.fill(); hx.stroke();
    text(item ? ITEMS[item].icon : "—", x + 26, 206, 20, item ? "#16181f" : "#8a92a4", "center", 900);
  }
  const tags = [];
  if (p.shieldT > 0) tags.push("SHIELD " + p.shieldT.toFixed(0) + "S");
  if (p.drafting) tags.push("SLIPSTREAM +7");
  if (p.drift > 0.1) tags.push("DRIFT " + Math.round(p.drift / 1.6 * 100) + "%");
  if (Math.abs(p.lat) > ROAD_HALF) tags.push("GRAVEL: 56 MAX");
  if (tags.length) text(tags.join(" · "), 1149, 258, 20, "#7ae0ff", "center", 900);
  // minimap (reference style): tall white track outline on the right,
  // under the speed panel, racer dots riding the line
  
  const pts = TRACKS[trackIdx].points;
  const xs = pts.map((q) => q[0]), zs = pts.map((q) => q[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const mx = (x) => 1092 + (x - minX) / (maxX - minX) * 132;
  const mz = (z) => 282 + (z - minZ) / (maxZ - minZ) * 168;
  hx.lineJoin = "round"; hx.lineCap = "round";
  hx.strokeStyle = "rgba(10,20,14,0.7)"; hx.lineWidth = 8; hx.beginPath();
  samples.forEach((s, i) => { if (i % 10) return; const X = mx(s.x), Y = mz(s.z); i ? hx.lineTo(X, Y) : hx.moveTo(X, Y); });
  hx.closePath(); hx.stroke();
  hx.strokeStyle = "rgba(250,248,240,0.92)"; hx.lineWidth = 4; hx.beginPath();
  samples.forEach((s, i) => { if (i % 10) return; const X = mx(s.x), Y = mz(s.z); i ? hx.lineTo(X, Y) : hx.moveTo(X, Y); });
  hx.closePath(); hx.stroke();
  for (const r of racers) {
    const at = posAt(r.dist, r.lat, 0);
    hx.fillStyle = r.idx === 0 ? "#ffffff" : "#" + r.color.toString(16).padStart(6, "0");
    hx.strokeStyle = "rgba(10,20,14,0.9)"; hx.lineWidth = 2.5;
    hx.beginPath(); hx.arc(mx(at.p.x), mz(at.p.z), r.idx === 0 ? 7 : 4.5, 0, 7); hx.fill(); hx.stroke();
  }
  // center messages
  if (state === "countdown") {
    text(countdownT > 0.4 ? String(Math.ceil(countdownT - 0.2)) : "GO", W / 2, 300, 110, "#ffd23e", "center", 900);
  } else if (msgT > 0 && msg) {
    panel(W / 2 - 300, 82, 600, 44, "rgba(10,32,20,0.72)");
    text(msg, W / 2, 105, 24, "#ffffff", "center", 900);
  }
  // bottom: dilemma or controls, then breadth footer
  const finalLap = lapOf(p) === LAPS && state !== "menu";
  if (state === "results") drawResults();
  else if (state === "menu" || p.items.includes("rocket")) drawDilemma(finalLap);
  else {
    panel(24, 664, 1232, 82, "rgba(18,12,26,0.78)");
    text("W DRIVE · A/D STEER · SHIFT DRIFT · SPACE USE · Q DUMP IT, RUN LIGHT", W / 2, 694, 26, "#ffffff", "center", 900);
    text("Every crate you keep costs 6 km/h. Light is fast.", W / 2, 726, 22, "#ffc98a", "center");
  }
  if (state === "menu") {
    TRACKS.forEach((t, i) => {
      const x = 360 + i * 190;
      panel(x, 618, 178, 36, i === trackIdx ? "rgba(146,84,26,0.9)" : "rgba(10,32,20,0.72)");
      text((i + 1) + " " + t.name.split(" ")[0], x + 89, 637, 20, "#ffffff", "center", 900);
    });
    panel(W / 2 - 190, 82, 380, 40, "rgba(10,32,20,0.72)");
    text("ENTER / CLICK TO RACE", W / 2, 103, 24, "#ffffff", "center", 900);
  }
  hx.fillStyle = "rgba(8,26,17,0.9)"; hx.fillRect(0, 762, W, 38);
  text("8 RACERS · 6 CRATE ITEMS · 3 TRACKS · 3 LAPS · DRIFT BOOST · SLIPSTREAM · RUBBER-BAND AI",
    W / 2, 782, 21, "#ffd9a0", "center", 900);
}
function drawResults() {
  const p = racers[0];
  panel(290, 150, 700, 486, "rgba(10,30,19,0.95)");
  text("TIMBER LEDGER", W / 2, 196, 44, "#ffd9a0", "center", 900);
  text("P" + playerPos() + " · GRADE " + grade() + " · " + fmtTime(raceTime), W / 2, 244, 34, "#ffffff", "center", 900);
  standings().forEach((r, i) => {
    const y = 292 + i * 34;
    text((i + 1) + ". " + r.name, 360, y, 26, r.idx === 0 ? "#ffd23e" : "#f2ede2", "left", 900);
    text(r.finished ? fmtTime(r.finishTime) : "+" + Math.max(0, Math.round((LAPS * trackLen - r.dist) / 28)) + "S",
      700, y, 25, "#cfd6e4", "right");
    text("+" + kgFor(r.items.length) + " KG", 920, y, 25, "#ff8a7a", "right", 900);
  });
  text("BEST LAP " + fmtTime(stats.bestLap) + " · PEAK +" + stats.peakKg + " KG · DUMPED " + stats.dumped +
    " · HITS " + stats.hits, W / 2, 584, 24, "#ffc98a", "center", 900);
  text("ENTER TO RACE AGAIN", W / 2, 618, 24, "#ffffff", "center", 900);
  void p;
}

/* ---------- deterministic screenshot poses ---------- */
function poseShot(name) {
  const p = racers[0];
  if (name === "cover") {
    state = "menu"; raceTime = 0; p.speed = 112;
    msg = ""; msgT = 0;
  } else if (name === "race") {
    state = "race"; raceTime = 96.4; stats.lapStart = 48;
    // 21 m short of the lap-2 item row so the glowing row is in frame
    p.dist = trackLen * 1.3 - 21; p.lat = -1.6; p.speed = 104;
    p.items = ["shield", "banana"]; syncCrates(p);
    const order = [38, 24, 11, -9, -22, -40, -58];
    racers.slice(1).forEach((r, i) => {
      r.dist = p.dist + order[i]; r.lat = [-3.6, 2.8, -0.6, 3.4, -3, 1.8, -2.2][i];
      r.speed = 106 - i * 2;
      r.items = i % 3 === 0 ? ["turbo"] : i % 3 === 1 ? [] : ["banana", "oil"];
      syncCrates(r);
    });
    say("2 CRATES: +16 KG, TOP 106 KM/H");
  } else if (name === "dilemma") {
    state = "race"; raceTime = 171.8; stats.lapStart = 118;
    // 36 m from the line: gantry, FINISH board and item row fill the frame
    p.dist = LAPS * trackLen - 36; p.lat = 2.2; p.speed = 112;
    p.items = ["rocket"]; syncCrates(p);
    const mara = racers[1];
    mara.dist = p.dist + 12.4; mara.lat = -3.4; mara.speed = 113; mara.items = []; syncCrates(mara);
    racers.slice(2).forEach((r, i) => {
      r.dist = p.dist - 18 - i * 17; r.lat = [3.2, -3.4, 1.6, -1.8, 3.8, -3][i];
      r.speed = 108 - i * 2; r.items = i % 2 ? ["shield"] : []; syncCrates(r);
    });
    say("FINAL LAP: MARA +0.4S, FINISH AHEAD");
  } else if (name === "results") {
    state = "results"; raceTime = 188.6;
    p.dist = LAPS * trackLen + 24; p.lat = 0.4; p.speed = 96; p.finished = true; p.finishTime = 188.6;
    p.items = ["turbo"]; syncCrates(p);
    stats.bestLap = 59.8; stats.peakKg = 24; stats.dumped = 2; stats.hits = 1; stats.pickups = 5; stats.used = 3;
    const gaps = [-2.4, 3.1, 6.8, 11.2, 15.9, 21.4, 27.0];
    racers.slice(1).forEach((r, i) => {
      r.dist = p.dist - gaps[i] * 28; r.lat = [2.6, -3, 3.6, -1.6, 1.8, -3.8, 0.6][i];
      r.speed = 100 - i * 2; r.finished = gaps[i] < 0; r.finishTime = raceTime + gaps[i];
      r.items = i % 3 === 0 ? [] : ["banana"]; syncCrates(r);
    });
    msg = ""; msgT = 0;
  }
  syncItemBoxes(1.25);
  syncKartMeshes(1.25);
  syncCamera(1);
}

/* ---------- smoke test (headless verification) ---------- */
function runSmoke() {
  const out = [];
  const check = (label, cond) => out.push((cond ? "PASS " : "FAIL ") + label);
  check("law top speeds 118/112/106/100",
    topSpeedFor(0) === 118 && topSpeedFor(1) === 112 && topSpeedFor(2) === 106 && topSpeedFor(3) === 100);
  check("law kg 0/8/16/24", kgFor(0) === 0 && kgFor(1) === 8 && kgFor(2) === 16 && kgFor(3) === 24);
  state = "race"; raceTime = 10; stats.lapStart = 0;
  const p = racers[0];
  p.items = []; syncCrates(p);
  const got = grantItem(p);
  check("pickup adds a crate", !!got && p.items.length === 1 && topSpeedFor(p.items.length) === 112);
  grantItem(p); grantItem(p);
  check("stack caps at 3 crates / 100 km/h", p.items.length === 3 && grantItem(p) === null && topSpeedFor(3) === 100);
  const dumped = dumpItem(p);
  check("dump sheds 8 kg", !!dumped && p.items.length === 2 && topSpeedFor(p.items.length) === 106);
  p.items = ["turbo"]; syncCrates(p);
  const used = useItem(p);
  check("use item empties crate + boost", used === "turbo" && p.items.length === 0 && p.boostT > 0);
  p.items = ["rocket"]; syncCrates(p);
  racers[1].dist = p.dist + 20; racers[1].lat = p.lat; racers[1].shieldT = 0;
  racers.slice(2).forEach((r) => { r.dist = p.dist - 60; });
  useItem(p);
  for (let i = 0; i < 40 && rockets.length; i++) updateRockets(0.05);
  check("rocket spins rival ahead", racers[1].spinT > 0);
  p.dist = trackLen - 5; p.speed = 108; raceTime = 61;
  advance(p, 0.5);
  check("lap crossing counted", lapOf(p) === 2 && stats.bestLap !== null);
  p.dist = LAPS * trackLen - 5; p.speed = 108; raceTime = 188;
  advance(p, 0.5);
  check("finish reaches results", state === "results" && p.finished);
  check("8 racers / 6 items / 3 tracks", racers.length === 8 && ITEM_KEYS.length === 6 && TRACKS.length === 3);
  check("track length sane", trackLen > 380 && trackLen < 620);
  const el = document.getElementById("smoke");
  el.hidden = false;
  el.textContent = out.join("\n");
  window.__smoke = out;
}

/* ---------- boot & loop ---------- */
buildCurve(TRACKS[trackIdx]);
buildWorld(TRACKS[trackIdx]);
resetRace();
if (SHOT) poseShot(SHOT);
if (SMOKE) runSmoke();
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!SHOT) update(dt);
  else { syncKartMeshes(now / 1000); }
  renderer.render(scene, camera);
  drawHUD();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
