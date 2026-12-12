// ============================================================
// Turbo Racing v2 — track builder
// Turns a world + layout into a full circuit: road ribbon,
// curbs, barriers (visual + physics), start gantry, themed
// scenery, night mode, and coin/gem placement data.
// All geometry is generated in code — fully offline.
// ============================================================

import * as THREE from 'three';

// ---------- Canvas textures ----------
function makeRoadTexture(roadColor, night) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#' + new THREE.Color(roadColor).getHexString();
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const v = 18 + Math.random() * 40;
    g.fillStyle = `rgba(${v + 30},${v + 32},${v + 38},${0.25 + Math.random() * 0.3})`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  g.fillStyle = night ? '#cfd8ff' : '#e8e8e8';
  g.fillRect(6, 0, 7, 256);
  g.fillRect(243, 0, 7, 256);
  g.fillStyle = '#f7d154';
  g.fillRect(124, 18, 8, 96);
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
  g.fillStyle = '#d7263d';
  g.fillRect(0, 0, 64, 32);
  g.fillStyle = '#f4f4f4';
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
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, night ? '#160a3d' : '#0b2a6b');
  grad.addColorStop(0.5, night ? '#3b1178' : '#1256c9');
  grad.addColorStop(1, night ? '#160a3d' : '#0b2a6b');
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 128);
  g.fillStyle = night ? '#00e5ff' : '#ffd60a';
  g.fillRect(0, 0, 1024, 8);
  g.fillRect(0, 120, 1024, 8);
  g.font = 'bold 64px Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#ffffff';
  g.fillText(text, 512, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Building facade with windows; returns { map, emissiveMap }.
function makeBuildingTextures(rand) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#9aa5b1';
  g.fillRect(0, 0, 128, 256);
  const e = document.createElement('canvas');
  e.width = 128; e.height = 256;
  const ge = e.getContext('2d');
  ge.fillStyle = '#000000';
  ge.fillRect(0, 0, 128, 256);
  for (let y = 10; y < 246; y += 18) {
    for (let x = 8; x < 118; x += 16) {
      const lit = rand() < 0.45;
      g.fillStyle = lit ? '#ffe9a3' : '#2c3542';
      g.fillRect(x, y, 10, 12);
      if (lit) {
        ge.fillStyle = rand() < 0.5 ? '#ffca6a' : '#bfe9ff';
        ge.fillRect(x, y, 10, 12);
      }
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(e);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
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

// Night variants of the world environment.
function environmentFor(world, night, weather) {
  const env = {
    sky: world.sky, fog: world.fog, fogNear: world.fogNear, fogFar: world.fogFar,
    sunColor: world.sunColor, sunIntensity: world.sunIntensity,
    ambientIntensity: world.ambientIntensity, night: !!night, weather: weather || null
  };
  if (night) {
    env.sky = world.theme === 'snow' ? 0x0d1b33 : world.theme === 'desert' ? 0x1a1230 : 0x0a1026;
    env.fog = env.sky;
    env.fogNear = 120;
    env.fogFar = 520;
    env.sunColor = 0x9db8ff;      // moonlight
    env.sunIntensity = 0.85;
    env.ambientIntensity = 0.42;
  }
  if (weather === 'sandstorm') { env.fog = 0xd9a45b; env.fogNear = 40; env.fogFar = 300; }
  if (weather === 'snow') { env.fogNear = Math.min(env.fogNear, 90); env.fogFar = Math.min(env.fogFar, 420); }
  if (weather === 'rain') { env.fogNear = Math.min(env.fogNear, 110); env.fogFar = Math.min(env.fogFar, 480); }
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
  const env = environmentFor(world, night, options.weather);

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

  // --- Ground ---
  const groundColor = night
    ? new THREE.Color(world.ground).multiplyScalar(0.32).getHex()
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
    new THREE.MeshStandardMaterial({ map: makeRoadTexture(world.road, night), roughness: night ? 0.55 : 0.94, metalness: night ? 0.15 : 0 })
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
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x2b2f36, roughness: 0.5, metalness: 0.7,
    emissive: night ? 0x00e5ff : 0x000000, emissiveIntensity: night ? 0.35 : 0
  });
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 7.5, 10), postMat);
    post.position.set(
      start.pos.x + start.normal.x * side * (halfW + 1.6), 3.75,
      start.pos.z + start.normal.z * side * (halfW + 1.6));
    post.castShadow = true;
    gantry.add(post);
  }
  const bannerTex = makeBannerTexture('🏁  TURBO RACING  🏁', night);
  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(layout.width + 3.6, 1.5, 0.3),
    new THREE.MeshStandardMaterial({
      map: bannerTex, roughness: 0.5,
      emissive: night ? 0xffffff : 0x000000,
      emissiveMap: night ? bannerTex : null,
      emissiveIntensity: night ? 0.85 : 0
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
  const barrierGeo = new THREE.BoxGeometry(0.7, 0.95, segLen + 0.6);
  const barrierMat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.15 });
  const barriersMesh = new THREE.InstancedMesh(barrierGeo, barrierMat, segCount * 2);
  barriersMesh.castShadow = quality !== 'low';
  barriersMesh.receiveShadow = true;
  const barriers = [];
  const dummy = new THREE.Object3D();
  const red = new THREE.Color(night ? 0xff2e63 : 0xd7263d);
  const white = new THREE.Color(0xf2f2f2);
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
  buildScenery(group, world, samples, halfW, sceneryCount, rand, quality, night);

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

  return {
    group, curve, length, samples, barriers, gridSlots,
    halfWidth: halfW, getProgress, pointAt, curvatureAhead,
    coinPlacements, gemPlacements, environment: env,
    world, layout, night, reverse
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
// Themed scenery, instanced, kept clear of the road.
// ------------------------------------------------------------
function buildScenery(group, world, samples, halfW, count, rand, quality, night) {
  const theme = world.theme;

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
  function scatter(marginMin, marginMax) {
    for (let attempt = 0; attempt < 24; attempt++) {
      const s = samples[Math.floor(rand() * samples.length)];
      const side = rand() < 0.5 ? -1 : 1;
      const dist = halfW + marginMin + rand() * (marginMax - marginMin);
      const x = s.pos.x + s.normal.x * side * dist + (rand() - 0.5) * 14;
      const z = s.pos.z + s.normal.z * side * dist + (rand() - 0.5) * 14;
      if (farFromRoad(x, z, marginMin * 0.7)) return { x, z };
    }
    return null;
  }

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const dim = night ? 0.45 : 1;

  if (theme === 'city') {
    const { map, emissiveMap } = makeBuildingTextures(rand);
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.translate(0, 0.5, 0);
    const mat = new THREE.MeshStandardMaterial({
      map, roughness: 0.85, metalness: 0.1,
      emissive: 0xffffff, emissiveMap,
      emissiveIntensity: night ? 1.25 : 0.06
    });
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.castShadow = quality === 'high' && !night;
    const palette = [0x8d99ae, 0x6c7a89, 0xa8b2c1, 0x5d6d7e, 0xb8a88f, 0x7f8c9b, 0x95a5b8];
    let placed = 0;
    for (let i = 0; i < count; i++) {
      const p = scatter(16, 95);
      if (!p) continue;
      const w = 12 + rand() * 16;
      const h = 18 + rand() * 55;
      dummy.position.set(p.x, 0, p.z);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.set(w, h, w);
      dummy.updateMatrix();
      mesh.setMatrixAt(placed, dummy.matrix);
      mesh.setColorAt(placed, color.setHex(palette[Math.floor(rand() * palette.length)]).multiplyScalar(dim + 0.35));
      placed++;
    }
    mesh.count = placed;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);

    // Street lights (brighter at night).
    const poleGeo = new THREE.CylinderGeometry(0.09, 0.12, 6.4, 6);
    poleGeo.translate(0, 3.2, 0);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x3a3f47, roughness: 0.6, metalness: 0.7 });
    const lampCount = Math.floor(samples.length / 9);
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampCount);
    const bulbGeo = new THREE.SphereGeometry(0.3, 8, 8);
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff3c4, emissive: night ? 0x00e5ff : 0xffe9a3,
      emissiveIntensity: night ? 3.2 : 1.4
    });
    const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, lampCount);
    let li = 0;
    for (let i = 0; i < samples.length && li < lampCount; i += 9) {
      const s = samples[i];
      const side = (li % 2 === 0) ? -1 : 1;
      const x = s.pos.x + s.normal.x * side * (halfW + 3.4);
      const z = s.pos.z + s.normal.z * side * (halfW + 3.4);
      dummy.position.set(x, 0, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poles.setMatrixAt(li, dummy.matrix);
      dummy.position.set(x, 6.5, z);
      dummy.updateMatrix();
      bulbs.setMatrixAt(li, dummy.matrix);
      li++;
    }
    poles.count = li;
    bulbs.count = li;
    poles.instanceMatrix.needsUpdate = true;
    bulbs.instanceMatrix.needsUpdate = true;
    group.add(poles, bulbs);
  } else if (theme === 'desert') {
    const trunkGeo = new THREE.CylinderGeometry(0.32, 0.4, 3.2, 8);
    trunkGeo.translate(0, 1.6, 0);
    const cactusMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x2e7d46).multiplyScalar(dim + 0.3).getHex(), roughness: 0.9
    });
    const cacti = new THREE.InstancedMesh(trunkGeo, cactusMat, count);
    cacti.castShadow = quality !== 'low' && !night;
    let placed = 0;
    for (let i = 0; i < count; i++) {
      const p = scatter(7, 80);
      if (!p) continue;
      const s = 0.7 + rand() * 1.1;
      dummy.position.set(p.x, 0, p.z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      cacti.setMatrixAt(placed, dummy.matrix);
      placed++;
    }
    cacti.count = placed;
    cacti.instanceMatrix.needsUpdate = true;
    group.add(cacti);

    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xa9713f).multiplyScalar(dim + 0.3).getHex(),
      roughness: 1, flatShading: true
    });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, Math.floor(count * 0.7));
    rocks.castShadow = quality !== 'low' && !night;
    placed = 0;
    for (let i = 0; i < Math.floor(count * 0.7); i++) {
      const p = scatter(6, 70);
      if (!p) continue;
      const s = 0.6 + rand() * 2.4;
      dummy.position.set(p.x, s * 0.35, p.z);
      dummy.rotation.set(rand() * 3, rand() * 3, rand() * 3);
      dummy.scale.set(s, s * 0.75, s);
      dummy.updateMatrix();
      rocks.setMatrixAt(placed, dummy.matrix);
      placed++;
    }
    rocks.count = placed;
    rocks.instanceMatrix.needsUpdate = true;
    group.add(rocks);

    const mesaMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xb5651d).multiplyScalar(dim + 0.25).getHex(),
      roughness: 1, flatShading: true
    });
    for (let i = 0; i < 9; i++) {
      const angle = (i / 9) * Math.PI * 2 + rand() * 0.4;
      const dist = 430 + rand() * 160;
      const mesa = new THREE.Mesh(
        new THREE.CylinderGeometry(55 + rand() * 45, 85 + rand() * 55, 42 + rand() * 38, 7), mesaMat);
      mesa.position.set(Math.cos(angle) * dist, 16, Math.sin(angle) * dist);
      group.add(mesa);
    }
  } else if (theme === 'snow') {
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 1.4, 6);
    trunkGeo.translate(0, 0.7, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5b3a24, roughness: 1 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
    const coneGeo = new THREE.ConeGeometry(1.5, 4.6, 8);
    coneGeo.translate(0, 3.4, 0);
    const pineMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x1e5c3f).multiplyScalar(dim + 0.35).getHex(), roughness: 0.95
    });
    const pines = new THREE.InstancedMesh(coneGeo, pineMat, count);
    pines.castShadow = quality !== 'low' && !night;
    const snowCapGeo = new THREE.ConeGeometry(0.85, 1.7, 8);
    snowCapGeo.translate(0, 5.15, 0);
    const snowMat = new THREE.MeshStandardMaterial({
      color: night ? 0xaFC4e0 : 0xffffff, roughness: 0.9
    });
    const caps = new THREE.InstancedMesh(snowCapGeo, snowMat, count);
    let placed = 0;
    for (let i = 0; i < count; i++) {
      const p = scatter(7, 85);
      if (!p) continue;
      const s = 0.8 + rand() * 1.3;
      dummy.position.set(p.x, 0, p.z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      trunks.setMatrixAt(placed, dummy.matrix);
      pines.setMatrixAt(placed, dummy.matrix);
      caps.setMatrixAt(placed, dummy.matrix);
      placed++;
    }
    trunks.count = pines.count = caps.count = placed;
    trunks.instanceMatrix.needsUpdate = true;
    pines.instanceMatrix.needsUpdate = true;
    caps.instanceMatrix.needsUpdate = true;
    group.add(trunks, pines, caps);

    const mountMat = new THREE.MeshStandardMaterial({
      color: night ? 0x8fa8c8 : 0xdfeaf5, roughness: 1, flatShading: true
    });
    const rockMat = new THREE.MeshStandardMaterial({
      color: night ? 0x3d4c63 : 0x7d8ea3, roughness: 1, flatShading: true
    });
    for (let i = 0; i < 11; i++) {
      const angle = (i / 11) * Math.PI * 2 + rand() * 0.35;
      const dist = 420 + rand() * 170;
      const h = 95 + rand() * 95;
      const mount = new THREE.Mesh(new THREE.ConeGeometry(95 + rand() * 70, h, 6), rockMat);
      mount.position.set(Math.cos(angle) * dist, h / 2 - 4, Math.sin(angle) * dist);
      mount.rotation.y = rand() * Math.PI;
      group.add(mount);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(38 + rand() * 22, h * 0.42, 6), mountMat);
      cap.position.set(mount.position.x, h - h * 0.21 - 4, mount.position.z);
      cap.rotation.y = mount.rotation.y;
      group.add(cap);
    }
  }
}
