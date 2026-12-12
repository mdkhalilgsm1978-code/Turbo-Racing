// ============================================================
// Golden Village — Bengal countryside environment builders.
// Coconut palms, banana/mango trees, bamboo, thatched huts,
// river with boats, rice paddies, lanterns, birds, butterflies.
// Everything is code-generated primitives with instancing so
// Low quality still runs smoothly on budget phones.
// ============================================================

import * as THREE from 'three';

export const VILLAGE = {
  cream: 0xf5e6c8, gold: 0xd4a017, forest: 0x2f5d3a, brick: 0x9c3b2e,
  wood: 0x5a3a22, woodLight: 0x8a6238, thatch: 0xb08d4f, mud: 0x9a7b55,
  leaf: 0x3e7d32, leafLight: 0x5da244, palmLeaf: 0x2e7d46, banana: 0x4caf50,
  trunk: 0x6d4c33, bamboo: 0x7fae4c, sand: 0xe3c98f, water: 0x2e7d9b
};

// Shared wind clock for foliage sway shaders.
export const WIND = { value: 0 };

// Adds a gentle vertex sway (stronger higher up the geometry).
export function windMaterial(material, strength = 0.14) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = WIND;
    shader.vertexShader = 'uniform float uWindTime;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       #ifdef USE_INSTANCING
         float swayPhase = instanceMatrix[3][0] * 0.35 + instanceMatrix[3][2] * 0.27;
       #else
         float swayPhase = 0.0;
       #endif
       float swayAmt = ${strength.toFixed(3)} * max(0.0, position.y) * 0.35;
       transformed.x += sin(uWindTime * 1.7 + swayPhase) * swayAmt;
       transformed.z += cos(uWindTime * 1.3 + swayPhase * 1.3) * swayAmt * 0.7;`
    );
  };
  return material;
}

function std(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0, ...opts });
}

// ------------------------------------------------------------
// Sky dome with vertical gradient + sun glow.
// ------------------------------------------------------------
export function makeSkyDome(topColor, horizonColor, sunDir, sunColor) {
  const geo = new THREE.SphereGeometry(900, 24, 14);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(topColor) },
      horizon: { value: new THREE.Color(horizonColor) },
      sunDir: { value: sunDir.clone().normalize() },
      sunColor: { value: new THREE.Color(sunColor) }
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 top; uniform vec3 horizon;
      uniform vec3 sunDir; uniform vec3 sunColor;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, -0.08, 1.0);
        vec3 col = mix(horizon, top, pow(max(h, 0.0), 0.55));
        float sunAmt = pow(max(dot(normalize(vDir), sunDir), 0.0), 220.0);
        float glow = pow(max(dot(normalize(vDir), sunDir), 0.0), 8.0);
        col += sunColor * (sunAmt * 1.4 + glow * 0.28);
        gl_FragColor = vec4(col, 1.0);
      }`
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -10;
  return mesh;
}

// ------------------------------------------------------------
// Animated river water (scrolling procedural ripples).
// ------------------------------------------------------------
export function makeWaterMaterial(deepColor = 0x1f6f8b, shallowColor = 0x53b3c9) {
  const uniforms = {
    uTime: { value: 0 },
    deep: { value: new THREE.Color(deepColor) },
    shallow: { value: new THREE.Color(shallowColor) }
  };
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    fog: false,
    uniforms,
    vertexShader: `
      varying vec2 vUv; varying vec3 vWorld;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      uniform float uTime; uniform vec3 deep; uniform vec3 shallow;
      varying vec2 vUv; varying vec3 vWorld;
      float wave(vec2 p) {
        return sin(p.x * 1.7 + uTime * 1.4) * 0.5
             + sin(p.y * 2.3 - uTime * 1.1) * 0.35
             + sin((p.x + p.y) * 0.9 + uTime * 0.7) * 0.45;
      }
      void main() {
        float w = wave(vWorld.xz * 0.55);
        float sparkle = smoothstep(0.92, 1.25, w);
        vec3 col = mix(deep, shallow, 0.35 + w * 0.28);
        col += vec3(1.0, 0.95, 0.8) * sparkle * 0.55;
        gl_FragColor = vec4(col, 0.88);
      }`
  });
  return { material: mat, update: (t) => { uniforms.uTime.value = t; } };
}

// ------------------------------------------------------------
// Instanced vegetation. placements: [{x, z, s(scale), r(rotY)}]
// ------------------------------------------------------------
const dummy = new THREE.Object3D();

function frondGeometry() {
  const geo = new THREE.PlaneGeometry(0.85, 3.4, 1, 5);
  geo.translate(0, 1.7, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    pos.setZ(i, -(y * y) * 0.16);
    pos.setX(i, pos.getX(i) * (1 - y / 4.2));
  }
  geo.computeVertexNormals();
  return geo;
}

export function addPalms(group, placements, rand) {
  if (!placements.length) return;
  const trunkGeo = new THREE.CylinderGeometry(0.13, 0.24, 6.4, 7);
  trunkGeo.translate(0, 3.2, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, std(VILLAGE.trunk), placements.length);
  const frondsPerPalm = 8;
  const frondMat = windMaterial(std(VILLAGE.palmLeaf, { side: THREE.DoubleSide, roughness: 0.85 }), 0.16);
  const fronds = new THREE.InstancedMesh(frondGeometry(), frondMat, placements.length * frondsPerPalm);
  const cocoGeo = new THREE.SphereGeometry(0.17, 7, 6);
  const cocos = new THREE.InstancedMesh(cocoGeo, std(0x6b8f3a), placements.length * 3);
  let fi = 0, ci = 0;
  placements.forEach((p, i) => {
    const lean = (rand() - 0.5) * 0.22;
    const leanDir = rand() * Math.PI * 2;
    dummy.position.set(p.x, 0, p.z);
    dummy.rotation.set(Math.sin(leanDir) * lean, p.r, Math.cos(leanDir) * lean);
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    const topX = p.x + Math.sin(leanDir) * lean * 6.4 * p.s;
    const topZ = p.z + Math.cos(leanDir) * lean * 6.4 * p.s;
    const topY = 6.35 * p.s;
    for (let f = 0; f < frondsPerPalm; f++) {
      dummy.position.set(topX, topY, topZ);
      dummy.rotation.set(0.65 + rand() * 0.35, (f / frondsPerPalm) * Math.PI * 2 + rand() * 0.4, 0, 'YXZ');
      dummy.scale.setScalar(p.s * (0.9 + rand() * 0.3));
      dummy.updateMatrix();
      fronds.setMatrixAt(fi++, dummy.matrix);
    }
    for (let c = 0; c < 3; c++) {
      dummy.position.set(topX + (rand() - 0.5) * 0.5, topY - 0.25, topZ + (rand() - 0.5) * 0.5);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      cocos.setMatrixAt(ci++, dummy.matrix);
    }
  });
  trunks.castShadow = true;
  fronds.castShadow = true;
  group.add(trunks, fronds, cocos);
}

export function addBananaTrees(group, placements, rand) {
  if (!placements.length) return;
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 2.6, 7);
  trunkGeo.translate(0, 1.3, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, std(0x5d8a3c), placements.length);
  const leafGeo = new THREE.PlaneGeometry(1.05, 3.0, 1, 4);
  leafGeo.translate(0, 1.5, 0);
  const pos = leafGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    pos.setZ(i, -(y * y) * 0.13);
  }
  leafGeo.computeVertexNormals();
  const leavesPer = 6;
  const leafMat = windMaterial(std(VILLAGE.banana, { side: THREE.DoubleSide }), 0.13);
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, placements.length * leavesPer);
  let li = 0;
  placements.forEach((p, i) => {
    dummy.position.set(p.x, 0, p.z);
    dummy.rotation.set(0, p.r, 0);
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    for (let f = 0; f < leavesPer; f++) {
      dummy.position.set(p.x, 2.55 * p.s, p.z);
      dummy.rotation.set(0.8 + rand() * 0.4, (f / leavesPer) * Math.PI * 2 + rand() * 0.5, 0, 'YXZ');
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      leaves.setMatrixAt(li++, dummy.matrix);
    }
  });
  leaves.castShadow = true;
  group.add(trunks, leaves);
}

export function addMangoTrees(group, placements, rand, canopyColor = VILLAGE.leaf) {
  if (!placements.length) return;
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.38, 3.0, 7);
  trunkGeo.translate(0, 1.5, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, std(VILLAGE.trunk), placements.length);
  const canopyGeo = new THREE.IcosahedronGeometry(1.9, 1);
  const canopyMat = windMaterial(std(canopyColor, { flatShading: true }), 0.05);
  const blobsPer = 3;
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, placements.length * blobsPer);
  let bi = 0;
  placements.forEach((p, i) => {
    dummy.position.set(p.x, 0, p.z);
    dummy.rotation.set(0, p.r, 0);
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    for (let b = 0; b < blobsPer; b++) {
      dummy.position.set(
        p.x + (rand() - 0.5) * 1.9 * p.s,
        (3.6 + rand() * 1.1) * p.s,
        p.z + (rand() - 0.5) * 1.9 * p.s);
      dummy.rotation.set(rand(), rand() * 3, rand());
      dummy.scale.setScalar(p.s * (0.75 + rand() * 0.45));
      dummy.updateMatrix();
      canopies.setMatrixAt(bi++, dummy.matrix);
    }
  });
  trunks.castShadow = true;
  canopies.castShadow = true;
  group.add(trunks, canopies);
}

export function addBamboo(group, placements, rand) {
  if (!placements.length) return;
  const culmGeo = new THREE.CylinderGeometry(0.055, 0.075, 7, 6);
  culmGeo.translate(0, 3.5, 0);
  const perCluster = 9;
  const culms = new THREE.InstancedMesh(
    culmGeo, windMaterial(std(VILLAGE.bamboo), 0.07), placements.length * perCluster);
  let ci = 0;
  placements.forEach((p) => {
    for (let i = 0; i < perCluster; i++) {
      dummy.position.set(p.x + (rand() - 0.5) * 1.8, 0, p.z + (rand() - 0.5) * 1.8);
      dummy.rotation.set((rand() - 0.5) * 0.14, rand() * 3, (rand() - 0.5) * 0.14);
      dummy.scale.set(1, p.s * (0.8 + rand() * 0.45), 1);
      dummy.updateMatrix();
      culms.setMatrixAt(ci++, dummy.matrix);
    }
  });
  culms.castShadow = true;
  group.add(culms);
}

export function addGrassTufts(group, placements, rand, color = 0x4e8f3a) {
  if (!placements.length) return;
  const geo = new THREE.ConeGeometry(0.34, 0.85, 5);
  geo.translate(0, 0.4, 0);
  const mesh = new THREE.InstancedMesh(geo, windMaterial(std(color, { flatShading: true }), 0.1), placements.length);
  placements.forEach((p, i) => {
    dummy.position.set(p.x, 0, p.z);
    dummy.rotation.set(0, p.r, 0);
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  group.add(mesh);
}

export function addFlowers(group, placements, rand) {
  if (!placements.length) return;
  const geo = new THREE.IcosahedronGeometry(0.16, 0);
  const mesh = new THREE.InstancedMesh(geo, std(0xffffff, { flatShading: true }), placements.length);
  const colors = [0xff5d8f, 0xffd60a, 0xff7b00, 0xffffff, 0xc77dff, 0xff2e63].map(c => new THREE.Color(c));
  placements.forEach((p, i) => {
    dummy.position.set(p.x, 0.32 * p.s, p.z);
    dummy.rotation.set(0, p.r, 0);
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, colors[Math.floor(rand() * colors.length)]);
  });
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  group.add(mesh);
}

export function addReeds(group, placements, rand) {
  if (!placements.length) return;
  const geo = new THREE.ConeGeometry(0.09, 1.7, 5);
  geo.translate(0, 0.8, 0);
  const mesh = new THREE.InstancedMesh(geo, windMaterial(std(0x5d9c46, { flatShading: true }), 0.12), placements.length);
  placements.forEach((p, i) => {
    dummy.position.set(p.x, -0.15, p.z);
    dummy.rotation.set((rand() - 0.5) * 0.2, p.r, (rand() - 0.5) * 0.2);
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  group.add(mesh);
}

export function addLilyPads(group, placements, rand) {
  if (!placements.length) return;
  const geo = new THREE.CircleGeometry(0.55, 9);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.InstancedMesh(geo, std(0x2e7d46), placements.length);
  placements.forEach((p, i) => {
    dummy.position.set(p.x, -0.16, p.z);
    dummy.rotation.set(0, p.r, 0);
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  group.add(mesh);
}

// ------------------------------------------------------------
// Buildings & props (individual groups, small counts)
// ------------------------------------------------------------
export function makeHut(rand, wallColor = 0xcbb59a) {
  const hut = new THREE.Group();
  const w = 4.6 + rand() * 1.6, d = 3.8 + rand() * 1.2, h = 2.5;
  const walls = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), std(wallColor));
  walls.position.y = h / 2;
  walls.castShadow = walls.receiveShadow = true;
  hut.add(walls);
  // Thatched pyramid roof
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(Math.max(w, d) * 0.78, 2.0, 4),
    std(VILLAGE.thatch, { flatShading: true }));
  roof.position.y = h + 1.0;
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
  roof.castShadow = true;
  hut.add(roof);
  // Door + window (dark insets)
  const door = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.8), std(0x3a2818));
  door.position.set(-w * 0.2, 0.9, d / 2 + 0.02);
  hut.add(door);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.85),
    std(0x2a1f14, { emissive: 0xffb45e, emissiveIntensity: 0.25 }));
  win.position.set(w * 0.24, 1.55, d / 2 + 0.02);
  hut.add(win);
  // Veranda posts
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.2, 6), std(VILLAGE.wood));
    post.position.set(sx * w * 0.42, 1.1, d / 2 + 0.9);
    hut.add(post);
  }
  return hut;
}

export function makeBoat(rand) {
  const boat = new THREE.Group();
  const hullMat = std(0x7a4a28);
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.55, 5.2), hullMat);
  hull.position.y = 0.28;
  boat.add(hull);
  for (const end of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.72, 1.7, 4), hullMat);
    tip.rotation.x = end * Math.PI / 2.4;
    tip.rotation.y = Math.PI / 4;
    tip.position.set(0, 0.62, end * 3.05);
    tip.scale.set(1, 1, 0.55);
    boat.add(tip);
  }
  const canopy = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.95, 2.4, 10, 1, false, 0, Math.PI),
    std(VILLAGE.thatch, { side: THREE.DoubleSide }));
  canopy.rotation.z = Math.PI / 2;
  canopy.rotation.y = Math.PI / 2;
  canopy.position.y = 0.62;
  boat.add(canopy);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 3.4, 6), std(VILLAGE.wood));
  mast.position.set(0, 2.1, 1.5);
  boat.add(mast);
  boat.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return boat;
}

export function makeBridge(length = 16) {
  const bridge = new THREE.Group();
  const deckMat = std(VILLAGE.woodLight);
  const segments = 9;
  for (let i = 0; i < segments; i++) {
    const t = i / (segments - 1);
    const plank = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, length / segments + 0.15), deckMat);
    plank.position.set(0, Math.sin(t * Math.PI) * 1.5, (t - 0.5) * length);
    plank.rotation.x = Math.cos(t * Math.PI) * 0.42;
    plank.castShadow = plank.receiveShadow = true;
    bridge.add(plank);
  }
  for (const sx of [-1.15, 1.15]) {
    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.15, 6), std(VILLAGE.bamboo));
      post.position.set(sx, Math.sin(t * Math.PI) * 1.5 + 0.55, (t - 0.5) * length);
      bridge.add(post);
    }
  }
  return bridge;
}

export function addLanterns(group, placements, lit) {
  if (!placements.length) return;
  const postGeo = new THREE.CylinderGeometry(0.07, 0.09, 3.4, 6);
  postGeo.translate(0, 1.7, 0);
  const posts = new THREE.InstancedMesh(postGeo, std(VILLAGE.wood), placements.length);
  const lampGeo = new THREE.SphereGeometry(0.3, 10, 8);
  const lampMat = new THREE.MeshStandardMaterial({
    color: lit ? 0xffc46b : 0xf5e6c8,
    emissive: lit ? 0xff9a2e : 0x000000,
    emissiveIntensity: lit ? 2.4 : 0,
    roughness: 0.4
  });
  const lamps = new THREE.InstancedMesh(lampGeo, lampMat, placements.length);
  placements.forEach((p, i) => {
    dummy.position.set(p.x, 0, p.z);
    dummy.rotation.set(0, p.r, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    posts.setMatrixAt(i, dummy.matrix);
    dummy.position.y = 3.45;
    dummy.scale.set(1, 1.25, 1);
    dummy.updateMatrix();
    lamps.setMatrixAt(i, dummy.matrix);
  });
  group.add(posts, lamps);
  return lampMat;
}

// ------------------------------------------------------------
// Living things: birds + butterflies (animated)
// ------------------------------------------------------------
export function makeBirds(count, rand, radius = 120, height = 42) {
  const group = new THREE.Group();
  const birds = [];
  const mat = new THREE.MeshBasicMaterial({ color: 0x2b2b33, side: THREE.DoubleSide });
  for (let i = 0; i < count; i++) {
    const bird = new THREE.Group();
    const wingGeo = new THREE.PlaneGeometry(1.5, 0.42);
    wingGeo.translate(0.75, 0, 0);
    const left = new THREE.Mesh(wingGeo, mat);
    const right = new THREE.Mesh(wingGeo, mat);
    right.rotation.y = Math.PI;
    bird.add(left, right);
    group.add(bird);
    birds.push({
      bird, left, right,
      phase: rand() * Math.PI * 2,
      speed: 0.035 + rand() * 0.03,
      radius: radius * (0.7 + rand() * 0.6),
      height: height + rand() * 18,
      flap: 7 + rand() * 4
    });
  }
  return {
    group,
    update(t) {
      for (const b of birds) {
        const a = b.phase + t * b.speed;
        b.bird.position.set(Math.cos(a) * b.radius, b.height + Math.sin(t * 0.7 + b.phase) * 2.5, Math.sin(a) * b.radius);
        b.bird.rotation.y = -a;
        const flap = Math.sin(t * b.flap + b.phase) * 0.75;
        b.left.rotation.z = flap;
        b.right.rotation.z = flap;
      }
    }
  };
}

export function makeButterflies(count, rand, area = 60) {
  const group = new THREE.Group();
  const flies = [];
  const colors = [0xff8fab, 0xffd60a, 0x7ec8ff, 0xff9a3c];
  for (let i = 0; i < count; i++) {
    const fly = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: colors[i % colors.length], side: THREE.DoubleSide
    });
    const wingGeo = new THREE.PlaneGeometry(0.34, 0.26);
    wingGeo.translate(0.17, 0, 0);
    const left = new THREE.Mesh(wingGeo, mat);
    const right = new THREE.Mesh(wingGeo, mat);
    right.rotation.y = Math.PI;
    fly.add(left, right);
    group.add(fly);
    flies.push({
      fly, left, right,
      cx: (rand() - 0.5) * area, cz: (rand() - 0.5) * area,
      phase: rand() * Math.PI * 2, speed: 0.25 + rand() * 0.3
    });
  }
  return {
    group,
    update(t) {
      for (const f of flies) {
        const a = t * f.speed + f.phase;
        f.fly.position.set(
          f.cx + Math.cos(a) * 6,
          1.1 + Math.sin(t * 1.7 + f.phase) * 0.55,
          f.cz + Math.sin(a * 1.3) * 6);
        f.fly.rotation.y = -a;
        const flap = Math.sin(t * 16 + f.phase) * 0.95;
        f.left.rotation.z = flap;
        f.right.rotation.z = flap;
      }
    }
  };
}

// Falling leaves / petals particle field.
export function makeFallingLeaves(count, rand, area = 90, color = 0x7fae4c) {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (rand() - 0.5) * area;
    positions[i * 3 + 1] = rand() * 16;
    positions[i * 3 + 2] = (rand() - 0.5) * area;
    seeds[i] = rand() * Math.PI * 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color, size: 0.32, transparent: true, opacity: 0.85, depthWrite: false
  });
  const points = new THREE.Points(geo, mat);
  return {
    group: points,
    update(t, dt) {
      const pos = geo.attributes.position;
      for (let i = 0; i < count; i++) {
        let y = pos.getY(i) - dt * (0.55 + (seeds[i] % 0.5));
        if (y < 0.1) y = 15 + (seeds[i] % 3);
        pos.setY(i, y);
        pos.setX(i, pos.getX(i) + Math.sin(t * 1.4 + seeds[i]) * dt * 0.9);
      }
      pos.needsUpdate = true;
    }
  };
}

// Soft drifting clouds (billboard puffs).
export function makeClouds(count, rand, tint = 0xffffff) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  for (const [x, y, r] of [[64, 74, 34], [42, 80, 24], [88, 80, 26], [64, 58, 26]]) {
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, 'rgba(255,255,255,0.85)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  const group = new THREE.Group();
  const clouds = [];
  for (let i = 0; i < count; i++) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, color: tint, transparent: true, opacity: 0.75, depthWrite: false, fog: false
    }));
    const s = 90 + rand() * 130;
    sprite.scale.set(s, s * 0.42, 1);
    sprite.position.set((rand() - 0.5) * 900, 120 + rand() * 90, (rand() - 0.5) * 900);
    group.add(sprite);
    clouds.push({ sprite, speed: 1.2 + rand() * 1.6 });
  }
  return {
    group,
    update(t, dt) {
      for (const c of clouds) {
        c.sprite.position.x += c.speed * dt;
        if (c.sprite.position.x > 520) c.sprite.position.x = -520;
      }
    }
  };
}
