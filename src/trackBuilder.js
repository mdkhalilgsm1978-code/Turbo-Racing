// ============================================================
// Golden Village — track builder
// Turns a world + layout into a village circuit: dirt road,
// brick curbs, bamboo-fence barriers (visual + physics),
// wooden start gantry, coconut palms, river with boats, rice
// paddies, thatched huts, lanterns, and coin/gem placement.
// Time-of-day moods: sunrise / noon / sunset / night, plus
// rain, dust-storm and snow weather. Fully offline.
// ============================================================

import * as THREE from 'three';
import {
  VILLAGE, WIND, makeSkyDome, makeWaterMaterial, addPalms,
  addBananaTrees, addMangoTrees, addBamboo, addGrassTufts,
  addFlowers, addReeds, addLilyPads, makeHut, makeBoat,
  makeBridge, addLanterns, makeBirds, makeButterflies,
  makeFallingLeaves, makeClouds
} from './village.js';

// ---------- Canvas textures ----------
function makeRoadTexture(roadColor, night) {
  // Packed-dirt village road with wheel tracks and cream edges.
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#' + new THREE.Color(roadColor).getHexString();
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const warm = 90 + Math.random() * 90;
    g.fillStyle = `rgba(${warm + 40},${warm},${warm * 0.55},${0.18 + Math.random() * 0.3})`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 2.5, 2.5);
  }
  // Darker wheel tracks
  g.fillStyle = 'rgba(70,48,28,0.35)';
  g.fillRect(52, 0, 34, 256);
  g.fillRect(170, 0, 34, 256);
  // Cream edge lines
  g.fillStyle = night ? '#e8ddc0' : '#f5e6c8';
  g.fillRect(5, 0, 7, 256);
  g.fillRect(244, 0, 7, 256);
  // Centre dashes in warm gold
  g.fillStyle = '#d4a017';
  g.fillRect(124, 18, 8, 92);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCurbTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#9c3b2e';
  g.fillRect(0, 0, 64, 32);
  g.fillStyle = '#f5e6c8';
  g.fillRect(0, 32, 64, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCheckerTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 32;
  const g = c.getContext('2d');
  const s = 16;
  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 8; x++) {
      g.fillStyle = (x + y) % 2 === 0 ? '#111' : '#fff';
      g.fillRect(x * s, y * s, s, s);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBannerTexture(text, night) {
  // Hand-painted wooden signboard.
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#5a3a22';
  g.fillRect(0, 0, 1024, 128);
  for (let i = 0; i < 130; i++) {
    g.strokeStyle = `rgba(${40 + Math.random() * 60},${26 + Math.random() * 34},14,0.35)`;
    g.lineWidth = 1 + Math.random() * 2;
    const y = Math.random() * 128;
    g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(300, y + 4, 700, y - 4, 1024, y); g.stroke();
  }
  g.fillStyle = '#d4a017';
  g.fillRect(0, 0, 1024, 7);
  g.fillRect(0, 121, 1024, 7);
  g.font = 'bold 58px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(0,0,0,0.45)';
  g.fillText(text, 514, 68);
  g.fillStyle = '#f5e6c8';
  g.fillText(text, 512, 65);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Ribbon geometry along the spline between two lateral offsets.
function buildRibbon(samples, offsetA, offsetB, y, vScale) {
  const n = samples.length;
  const positions = new Float32Array(n * 2 * 3);
  const uvs = new Float32Array(n * 2 * 2);
  const indices = [];
  for (let i = 0; i < n; i++) {
    const s = samples[i];
    positions.set([
      s.pos.x + s.normal.x * offsetA, y, s.pos.z + s.normal.z * offsetA,
      s.pos.x + s.normal.x * offsetB, y, s.pos.z + s.normal.z * offsetB
    ], i * 6);
    const v = s.distance / vScale;
    uvs.set([0, v, 1, v], i * 4);
    const i2 = (i + 1) % n;
    const a = i * 2, b = i * 2 + 1, cIdx = i2 * 2, d = i2 * 2 + 1;
    indices.push(a, cIdx, b, b, cIdx, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Deterministic pseudo-random so scenery/coins are stable.
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// Time-of-day + weather environment presets.
// mood: 'sunrise' | 'noon' | 'sunset' | 'night'
const MOODS = {
  sunrise: {
    skyTop: 0x7fb2dd, skyHorizon: 0xffd9a0, fog: 0xf2d8ae, fogNear: 130, fogFar: 640,
    sunColor: 0xffc98a, sunIntensity: 2.3, sunDir: [0.85, 0.32, 0.35],
    ambientIntensity: 0.62, hemiSky: 0xbfd9ee, hemiGround: 0x8a7a52, cloudTint: 0xffe3c2
  },
  noon: {
    skyTop: 0x4f9fd8, skyHorizon: 0xcfe8f2, fog: 0xd6e9ee, fogNear: 190, fogFar: 820,
    sunColor: 0xfff3da, sunIntensity: 2.9, sunDir: [0.45, 1.0, 0.3],
    ambientIntensity: 0.78, hemiSky: 0xcfe8ff, hemiGround: 0x7d8f5a, cloudTint: 0xffffff
  },
  sunset: {
    skyTop: 0x5a6fb8, skyHorizon: 0xffa95e, fog: 0xf0bd8a, fogNear: 120, fogFar: 600,
    sunColor: 0xff9a4d, sunIntensity: 2.2, sunDir: [-0.85, 0.26, 0.4],
    ambientIntensity: 0.58, hemiSky: 0xa8b6e0, hemiGround: 0x7a5c3e, cloudTint: 0xffc9a3
  },
  night: {
    skyTop: 0x0b1530, skyHorizon: 0x27355c, fog: 0x16223f, fogNear: 90, fogFar: 480,
    sunColor: 0x9db8ff, sunIntensity: 0.8, sunDir: [-0.4, 0.8, -0.3],
    ambientIntensity: 0.4, hemiSky: 0x5a74b8, hemiGround: 0x2c3626, cloudTint: 0x8fa3cc
  }
};

function environmentFor(world, night, weather, mood) {
  const m = MOODS[night ? 'night' : (mood || 'sunset')] || MOODS.sunset;
  const env = {
    ...m, mood: night ? 'night' : (mood || 'sunset'),
    sky: m.skyHorizon, ground: world.ground,
    night: !!night, weather: weather || null
  };
  if (weather === 'rain') {
    env.skyTop = 0x5d7186; env.skyHorizon = 0x9db2c0; env.fog = 0x93a9b8;
    env.fogNear = 70; env.fogFar = 420; env.sunIntensity *= 0.45;
    env.ambientIntensity *= 0.85; env.cloudTint = 0x9fb2c2;
  }
  if (weather === 'sandstorm') { // hot dust wind over the char
    env.skyTop = 0xc99a5b; env.skyHorizon = 0xe8c48d; env.fog = 0xdbb47e;
    env.fogNear = 45; env.fogFar = 320; env.sunIntensity *= 0.7;
  }
  if (weather === 'snow') {
    env.skyTop = 0xa9c4de; env.skyHorizon = 0xe6eef6; env.fog = 0xdce8f2;
    env.fogNear = 80; env.fogFar = 440;
  }
  if (world.theme === 'snow' && !night) {
    // Winter village: pale light, misty.
    env.fogNear = Math.min(env.fogNear, 110);
    env.fogFar = Math.min(env.fogFar, 560);
  }
  return env;
}

// ------------------------------------------------------------
// Main entry. options: { quality, night, reverse, weather }
// ------------------------------------------------------------
export function buildTrack(world, layout, options = {}) {
  const quality = options.quality || 'medium';
  const night = !!options.night;
  const reverse = !!options.reverse;
  const group = new THREE.Group();
  const seed = hashString(world.id + layout.name + (reverse ? 'R' : ''));
  const rand = mulberry32(seed);
  const env = environmentFor(world, night, options.weather, options.mood);

  // --- Spline (reverse flips direction, start stays put) ---
  let pts = layout.points;
  if (reverse) pts = [pts[0], ...pts.slice(1).reverse()];
  const controlPoints = pts.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.55);
  const length = curve.getLength();

  const sampleCount = Math.max(160, Math.floor(length / 3));
  const samples = [];
  for (let i = 0; i < sampleCount; i++) {
    const u = i / sampleCount;
    const pos = curve.getPointAt(u);
    const tangent = curve.getTangentAt(u).normalize();
    const normal = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize();
    samples.push({ pos, tangent, normal, u, distance: u * length });
  }
  const halfW = layout.width / 2;

  // --- Sky dome ---
  const sunDirVec = new THREE.Vector3(...env.sunDir).normalize();
  group.add(makeSkyDome(env.skyTop, env.skyHorizon, sunDirVec, env.sunColor));

  // --- Ground ---
  const groundColor = night
    ? new THREE.Color(world.ground).multiplyScalar(0.38).getHex()
    : world.ground;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1500, 1500),
    new THREE.MeshStandardMaterial({ color: groundColor, roughness: 1, metalness: 0 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.05;
  ground.receiveShadow = true;
  group.add(ground);

  // --- Road + curbs ---
  const road = new THREE.Mesh(
    buildRibbon(samples, -halfW, halfW, 0.0, 14),
    new THREE.MeshStandardMaterial({ map: makeRoadTexture(world.road, night), roughness: options.weather === 'rain' ? 0.45 : 0.96, metalness: 0 })
  );
  road.receiveShadow = true;
  group.add(road);
  const curbMat = new THREE.MeshStandardMaterial({ map: makeCurbTexture(), roughness: 0.8 });
  const curbL = new THREE.Mesh(buildRibbon(samples, -halfW - 1.1, -halfW, 0.02, 6), curbMat);
  const curbR = new THREE.Mesh(buildRibbon(samples, halfW, halfW + 1.1, 0.02, 6), curbMat);
  curbL.receiveShadow = curbR.receiveShadow = true;
  group.add(curbL, curbR);

  // --- Start line + gantry ---
  const start = samples[0];
  const startLine = new THREE.Mesh(
    new THREE.PlaneGeometry(layout.width, 2.4),
    new THREE.MeshBasicMaterial({ map: makeCheckerTexture() })
  );
  startLine.rotation.x = -Math.PI / 2;
  startLine.rotation.z = Math.atan2(start.tangent.x, start.tangent.z) + Math.PI / 2;
  startLine.position.set(start.pos.x, 0.03, start.pos.z);
  group.add(startLine);

  const gantry = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: VILLAGE.bamboo, roughness: 0.8 });
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 7.5, 10), postMat);
    post.position.set(
      start.pos.x + start.normal.x * side * (halfW + 1.6), 3.75,
      start.pos.z + start.normal.z * side * (halfW + 1.6));
    post.castShadow = true;
    gantry.add(post);
  }
  const bannerTex = makeBannerTexture('🌴 GOLDEN VILLAGE RACING 🌴', night);
  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(layout.width + 3.6, 1.5, 0.3),
    new THREE.MeshStandardMaterial({
      map: bannerTex, roughness: 0.5,
      emissive: night ? 0xffffff : 0x000000,
      emissiveMap: night ? bannerTex : null,
      emissiveIntensity: night ? 0.55 : 0
    })
  );
  banner.position.set(start.pos.x, 6.9, start.pos.z);
  banner.rotation.y = Math.atan2(start.tangent.x, start.tangent.z);
  banner.castShadow = true;
  gantry.add(banner);
  group.add(gantry);

  // --- Barriers (visual + physics colliders) ---
  const barrierOffset = halfW + 1.7;
  const segLen = 11;
  const segCount = Math.floor(length / segLen);
  const barrierGeo = new THREE.BoxGeometry(0.55, 0.95, segLen + 0.6);
  const barrierMat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.15 });
  const barriersMesh = new THREE.InstancedMesh(barrierGeo, barrierMat, segCount * 2);
  barriersMesh.castShadow = quality !== 'low';
  barriersMesh.receiveShadow = true;
  const barriers = [];
  const dummy = new THREE.Object3D();
  const red = new THREE.Color(VILLAGE.bamboo);
  const white = new THREE.Color(VILLAGE.woodLight);
  let bi = 0;
  for (let i = 0; i < segCount; i++) {
    const u = (i + 0.5) / segCount;
    const pos = curve.getPointAt(u);
    const tangent = curve.getTangentAt(u).normalize();
    const normal = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize();
    const heading = Math.atan2(tangent.x, tangent.z);
    for (const side of [-1, 1]) {
      const bx = pos.x + normal.x * side * barrierOffset;
      const bz = pos.z + normal.z * side * barrierOffset;
      dummy.position.set(bx, 0.48, bz);
      dummy.rotation.set(0, heading, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      barriersMesh.setMatrixAt(bi, dummy.matrix);
      barriersMesh.setColorAt(bi, (i % 2 === 0) ? red : white);
      bi++;
      barriers.push({
        position: { x: bx, y: 0.48, z: bz }, heading,
        halfExtents: { x: 0.35, y: 0.48, z: (segLen + 0.6) / 2 }
      });
    }
  }
  barriersMesh.instanceMatrix.needsUpdate = true;
  if (barriersMesh.instanceColor) barriersMesh.instanceColor.needsUpdate = true;
  group.add(barriersMesh);

  // --- Scenery ---
  const sceneryCount = quality === 'low' ? 90 : quality === 'medium' ? 160 : 240;
  const envUpdaters = buildScenery(group, world, samples, halfW, sceneryCount, rand, quality, night, env, curve, length);

  // --- Grid slots (6 cars, two abreast, behind start) ---
  const gridSlots = [];
  for (let i = 0; i < 6; i++) {
    const row = Math.floor(i / 2);
    const col = i % 2 === 0 ? -1 : 1;
    const back = 9 + row * 8;
    const u = 1 - back / length;
    const pos = curve.getPointAt(u);
    const tangent = curve.getTangentAt(u).normalize();
    const normal = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize();
    gridSlots.push({
      position: pos.clone().addScaledVector(normal, col * halfW * 0.45),
      heading: Math.atan2(tangent.x, tangent.z)
    });
  }

  // --- Coin & gem placements ---
  const { coinPlacements, gemPlacements } = placeCollectibles(curve, length, halfW, samples, rand);

  function getProgress(position) {
    let best = 0, bestDist = Infinity;
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      const dx = position.x - s.pos.x;
      const dz = position.z - s.pos.z;
      const d = dx * dx + dz * dz;
      if (d < bestDist) { bestDist = d; best = i; }
    }
    const s = samples[best];
    const dx = position.x - s.pos.x;
    const dz = position.z - s.pos.z;
    const lateral = dx * s.normal.x + dz * s.normal.z;
    const along = dx * s.tangent.x + dz * s.tangent.z;
    let u = s.u + along / length;
    u = ((u % 1) + 1) % 1;
    return { u, lateral, index: best, sample: s };
  }

  function pointAt(u, lateralOffset = 0) {
    const wrapped = ((u % 1) + 1) % 1;
    const pos = curve.getPointAt(wrapped);
    const tangent = curve.getTangentAt(wrapped).normalize();
    const normal = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize();
    return {
      position: pos.addScaledVector(normal, lateralOffset),
      tangent, normal,
      heading: Math.atan2(tangent.x, tangent.z)
    };
  }

  function curvatureAhead(u, lookAheadMeters) {
    const du = lookAheadMeters / length;
    const t1 = curve.getTangentAt(((u % 1) + 1) % 1);
    const t2 = curve.getTangentAt((((u + du) % 1) + 1) % 1);
    return Math.acos(THREE.MathUtils.clamp(t1.dot(t2), -1, 1));
  }

  let envTime = 0;
  function updateEnvironment(dt) {
    envTime += dt;
    WIND.value = envTime;
    for (const update of envUpdaters) update(envTime, dt);
  }

  return {
    group, curve, length, samples, barriers, gridSlots,
    halfWidth: halfW, getProgress, pointAt, curvatureAhead,
    coinPlacements, gemPlacements, environment: env,
    world, layout, night, reverse, updateEnvironment
  };
}

// ------------------------------------------------------------
// Coins in lines/arcs (some risky near walls), gems hidden on
// the outside of the sharpest corners. Deterministic per track.
// ------------------------------------------------------------
function placeCollectibles(curve, length, halfW, samples, rand) {
  const coinPlacements = [];
  const groupCount = Math.floor(length / 34);
  const patterns = ['center', 'left', 'right', 'arc', 'arcRev', 'riskyL', 'riskyR', 'zigzag'];
  const spacing = 4.2;
  for (let gi = 0; gi < groupCount; gi++) {
    const pattern = patterns[Math.floor(rand() * patterns.length)];
    const u0 = (gi + 0.5) / groupCount + (rand() - 0.5) * 0.004;
    for (let k = 0; k < 5; k++) {
      const u = u0 + (k - 2) * spacing / length;
      const wrapped = ((u % 1) + 1) % 1;
      if (wrapped < 0.015 || wrapped > 0.985) continue; // keep start grid clear
      let lateral = 0;
      switch (pattern) {
        case 'left': lateral = -halfW * 0.45; break;
        case 'right': lateral = halfW * 0.45; break;
        case 'arc': lateral = Math.sin((k / 4) * Math.PI) * halfW * 0.55 - halfW * 0.2; break;
        case 'arcRev': lateral = -Math.sin((k / 4) * Math.PI) * halfW * 0.55 + halfW * 0.2; break;
        case 'riskyL': lateral = -(halfW - 1.35); break;
        case 'riskyR': lateral = halfW - 1.35; break;
        case 'zigzag': lateral = (k % 2 === 0 ? -1 : 1) * halfW * 0.42; break;
        default: lateral = 0;
      }
      const pos = curve.getPointAt(wrapped);
      const tangent = curve.getTangentAt(wrapped).normalize();
      const normal = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize();
      coinPlacements.push({
        x: pos.x + normal.x * lateral,
        z: pos.z + normal.z * lateral,
        u: wrapped, lateral
      });
    }
  }

  // Gems: outside of the three sharpest, well-separated corners.
  const curvature = samples.map((s, i) => {
    const prev = samples[(i - 6 + samples.length) % samples.length];
    const next = samples[(i + 6) % samples.length];
    const angle = Math.acos(THREE.MathUtils.clamp(prev.tangent.dot(next.tangent), -1, 1));
    // Turn direction: sign of cross product Y.
    const crossY = prev.tangent.z * next.tangent.x - prev.tangent.x * next.tangent.z;
    return { i, angle, crossY };
  }).sort((a, b) => b.angle - a.angle);

  const gemPlacements = [];
  for (const c of curvature) {
    if (gemPlacements.length >= 3) break;
    const s = samples[c.i];
    if (s.u < 0.03 || s.u > 0.97) continue;
    if (gemPlacements.some(g => Math.abs(g.u - s.u) < 0.18)) continue;
    // Outside of the turn = opposite side of turn direction.
    const side = c.crossY > 0 ? 1 : -1;
    const lateral = side * (halfW - 1.25);
    gemPlacements.push({
      x: s.pos.x + s.normal.x * lateral,
      z: s.pos.z + s.normal.z * lateral,
      u: s.u, lateral
    });
  }
  return { coinPlacements, gemPlacements };
}

// ------------------------------------------------------------
// Golden Village scenery: palms, banana/mango trees, bamboo,
// thatched huts, rice paddies, a river with boats and a wooden
// bridge, lanterns, birds, butterflies and falling leaves.
// Returns a list of per-frame updater functions.
// ------------------------------------------------------------
function buildScenery(group, world, samples, halfW, count, rand, quality, night, env, curve, length) {
  const updaters = [];
  const theme = world.theme; // city = lush village, desert = river char, snow = winter village

  function farFromRoad(x, z, margin) {
    const minD = halfW + margin;
    for (let i = 0; i < samples.length; i += 2) {
      const s = samples[i];
      const dx = x - s.pos.x;
      const dz = z - s.pos.z;
      if (dx * dx + dz * dz < minD * minD) return false;
    }
    return true;
  }
  // Scatter beside the road at a lateral distance band.
  function scatter(marginMin, marginMax, extraCheck) {
    for (let tries = 0; tries < 14; tries++) {
      const s = samples[Math.floor(rand() * samples.length)];
      const side = rand() < 0.5 ? -1 : 1;
      const dist = halfW + marginMin + rand() * (marginMax - marginMin);
      const x = s.pos.x + s.normal.x * side * dist + (rand() - 0.5) * 14;
      const z = s.pos.z + s.normal.z * side * dist + (rand() - 0.5) * 14;
      if (farFromRoad(x, z, marginMin - 1) && (!extraCheck || extraCheck(x, z))) {
        return { x, z, s: 0.8 + rand() * 0.55, r: rand() * Math.PI * 2 };
      }
    }
    return null;
  }
  function collect(n, marginMin, marginMax) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const p = scatter(marginMin, marginMax);
      if (p) out.push(p);
    }
    return out;
  }

  const density = quality === 'low' ? 0.55 : quality === 'medium' ? 0.85 : 1.25;

  // --- Trees ---
  const palmCount = Math.round((theme === 'snow' ? 26 : 62) * density);
  addPalms(group, collect(palmCount, 6, 68), rand);
  addBananaTrees(group, collect(Math.round((theme === 'snow' ? 10 : 34) * density), 5, 46), rand);
  addMangoTrees(group, collect(Math.round(30 * density), 8, 72), rand,
    theme === 'snow' ? 0x4a6b4f : VILLAGE.leaf);
  addBamboo(group, collect(Math.round(20 * density), 6, 52), rand);
  addGrassTufts(group, collect(Math.round(150 * density), 3.5, 40), rand,
    theme === 'desert' ? 0x8fae4c : theme === 'snow' ? 0x9db8a4 : 0x4e8f3a);
  addFlowers(group, collect(Math.round(90 * density), 3.5, 26), rand);

  // --- Thatched huts (a small village cluster + singles) ---
  const hutCount = quality === 'low' ? 7 : 12;
  const wallColors = [0xcbb59a, 0xd8c39a, 0xbfae8f, 0xe0d0ae];
  for (let i = 0; i < hutCount; i++) {
    const p = scatter(14, 58);
    if (!p) continue;
    const hut = makeHut(rand, wallColors[i % wallColors.length]);
    hut.position.set(p.x, 0, p.z);
    hut.rotation.y = p.r;
    hut.scale.setScalar(0.95 + rand() * 0.5);
    group.add(hut);
    // Flower garden by the door
    const garden = [];
    for (let f = 0; f < 8; f++) {
      garden.push({
        x: p.x + (rand() - 0.5) * 7, z: p.z + (rand() - 0.5) * 7,
        s: 0.9 + rand() * 0.8, r: rand() * 3
      });
    }
    addFlowers(group, garden, rand);
  }

  // --- Rice paddies (green / golden rectangles with water sheen) ---
  const paddyColors = theme === 'snow'
    ? [0xb9c9b4, 0xcdd8c2]
    : [0x6fae3f, 0x8fc44a, 0xd9b84a, 0x5d9c46];
  const paddyCount = quality === 'low' ? 8 : 14;
  for (let i = 0; i < paddyCount; i++) {
    const p = scatter(20, 85);
    if (!p) continue;
    const w = 24 + rand() * 22, d = 16 + rand() * 16;
    const paddy = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshStandardMaterial({
        color: paddyColors[Math.floor(rand() * paddyColors.length)],
        roughness: 0.32, metalness: 0.08
      }));
    paddy.rotation.x = -Math.PI / 2;
    paddy.rotation.z = Math.round(p.r / (Math.PI / 4)) * (Math.PI / 4);
    paddy.position.set(p.x, -0.02, p.z);
    paddy.receiveShadow = true;
    group.add(paddy);
  }

  // --- River running alongside part of the circuit ---
  const riverSide = rand() < 0.5 ? 1 : -1;
  const water = makeWaterMaterial(
    night ? 0x14425c : 0x1f6f8b,
    night ? 0x2a5d7d : 0x53b3c9);
  const river = new THREE.Mesh(
    buildRibbon(samples, riverSide * (halfW + 20), riverSide * (halfW + 58), -0.28, 30),
    water.material);
  group.add(river);
  updaters.push((t) => water.update(t));
  // Sandy banks
  const bankMat = new THREE.MeshStandardMaterial({ color: VILLAGE.sand, roughness: 1 });
  const bank = new THREE.Mesh(
    buildRibbon(samples, riverSide * (halfW + 15), riverSide * (halfW + 21), -0.12, 30), bankMat);
  bank.receiveShadow = true;
  group.add(bank);

  // Reeds + lily pads along the river
  const reeds = [], lilies = [];
  const reedCount = Math.round(90 * density);
  for (let i = 0; i < reedCount; i++) {
    const s = samples[Math.floor(rand() * samples.length)];
    const dist = halfW + 20 + rand() * 5;
    reeds.push({
      x: s.pos.x + s.normal.x * riverSide * dist,
      z: s.pos.z + s.normal.z * riverSide * dist,
      s: 0.8 + rand() * 0.7, r: rand() * 3
    });
    if (i % 2 === 0) {
      const lilyDist = halfW + 26 + rand() * 24;
      lilies.push({
        x: s.pos.x + s.normal.x * riverSide * lilyDist,
        z: s.pos.z + s.normal.z * riverSide * lilyDist,
        s: 0.7 + rand() * 0.9, r: rand() * 3
      });
    }
  }
  addReeds(group, reeds, rand);
  addLilyPads(group, lilies, rand);

  // Boats bobbing on the river
  const boats = [];
  const boatCount = quality === 'low' ? 2 : 4;
  for (let i = 0; i < boatCount; i++) {
    const u = (i + 0.5) / boatCount + rand() * 0.08;
    const pos = curve.getPointAt(u % 1);
    const tangent = curve.getTangentAt(u % 1).normalize();
    const normal = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize();
    const dist = halfW + 34 + rand() * 14;
    const boat = makeBoat(rand);
    boat.position.set(
      pos.x + normal.x * riverSide * dist, -0.22,
      pos.z + normal.z * riverSide * dist);
    boat.rotation.y = Math.atan2(tangent.x, tangent.z) + (rand() - 0.5) * 0.7;
    group.add(boat);
    boats.push({ boat, phase: rand() * Math.PI * 2, baseY: -0.22 });
  }
  updaters.push((t) => {
    for (const b of boats) {
      b.boat.position.y = b.baseY + Math.sin(t * 0.9 + b.phase) * 0.09;
      b.boat.rotation.z = Math.sin(t * 0.7 + b.phase) * 0.035;
      b.boat.rotation.x = Math.cos(t * 0.55 + b.phase) * 0.02;
    }
  });

  // Wooden bridge over the river near the start
  {
    const s = samples[Math.floor(samples.length * 0.12)];
    const bridge = makeBridge(30);
    const dist = halfW + 38;
    bridge.position.set(
      s.pos.x + s.normal.x * riverSide * dist, 0.1,
      s.pos.z + s.normal.z * riverSide * dist);
    bridge.rotation.y = Math.atan2(s.normal.x, s.normal.z) * riverSide;
    group.add(bridge);
  }

  // --- Lanterns along the road (lit at dusk/night) ---
  const lanternPlacements = [];
  const lanternEvery = Math.max(8, Math.floor(samples.length / 26));
  for (let i = 0; i < samples.length; i += lanternEvery) {
    const s = samples[i];
    const side = (i / lanternEvery) % 2 === 0 ? 1 : -1;
    lanternPlacements.push({
      x: s.pos.x + s.normal.x * side * (halfW + 3.4),
      z: s.pos.z + s.normal.z * side * (halfW + 3.4),
      s: 1, r: 0
    });
  }
  const lit = night || env.mood === 'sunset' || env.mood === 'sunrise';
  const lampMat = addLanterns(group, lanternPlacements, lit);
  if (lit && lampMat) {
    updaters.push((t) => {
      lampMat.emissiveIntensity = 2.3 + Math.sin(t * 7.3) * 0.25 + Math.sin(t * 13.7) * 0.15;
    });
  }

  // --- Distant hills / winter mounds ---
  const hillColor = theme === 'snow' ? 0xdfe9f2 : theme === 'desert' ? 0xd9b47e : 0x5d8a52;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + rand() * 0.4;
    const dist = 430 + rand() * 190;
    const hill = new THREE.Mesh(
      new THREE.ConeGeometry(130 + rand() * 110, 42 + rand() * 46, 7),
      new THREE.MeshStandardMaterial({ color: hillColor, roughness: 1, flatShading: true }));
    hill.position.set(Math.cos(a) * dist, 0, Math.sin(a) * dist);
    group.add(hill);
  }

  // --- Living atmosphere ---
  if (!night && env.weather !== 'rain') {
    const birds = makeBirds(quality === 'low' ? 5 : 9, rand, 150, 46);
    group.add(birds.group);
    updaters.push((t) => birds.update(t));
    const flies = makeButterflies(quality === 'low' ? 4 : 8, rand, 130);
    group.add(flies.group);
    updaters.push((t) => flies.update(t));
  }
  if (quality !== 'low') {
    const leaves = makeFallingLeaves(110, rand, 260,
      theme === 'snow' ? 0xc9d6c2 : 0x8fae4c);
    group.add(leaves.group);
    updaters.push((t, dt) => leaves.update(t, dt));
  }
  const clouds = makeClouds(quality === 'low' ? 6 : 11, rand, env.cloudTint);
  group.add(clouds.group);
  updaters.push((t, dt) => clouds.update(t, dt));

  return updaters;
}
