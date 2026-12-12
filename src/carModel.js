// ============================================================
// Turbo Racing v2 — car models built from Three.js primitives.
// 6 body styles, paint / rim / neon underglow / spoiler
// customization. Convention: local +Z forward, +X right, +Y up.
// ============================================================

import * as THREE from 'three';
import { PAINTS, RIMS, NEONS, SPOILERS } from './config.js';

const WHEEL_RADIUS = 0.36;
const WHEEL_WIDTH = 0.3;

// Dimensions per body style: length (Z), width (X), body height.
const STYLES = {
  hatch:  { length: 4.0, width: 1.85, bodyH: 0.62, cabinH: 0.62, cabinLen: 2.2, cabinZ: -0.35, spoiler: 0.0,  noseDrop: 0.10 },
  sport:  { length: 4.4, width: 1.95, bodyH: 0.55, cabinH: 0.50, cabinLen: 1.9, cabinZ: -0.22, spoiler: 0.32, noseDrop: 0.16 },
  muscle: { length: 4.7, width: 2.05, bodyH: 0.62, cabinH: 0.52, cabinLen: 2.0, cabinZ: -0.30, spoiler: 0.18, noseDrop: 0.06 },
  coupe:  { length: 4.8, width: 2.0,  bodyH: 0.52, cabinH: 0.46, cabinLen: 2.1, cabinZ: -0.35, spoiler: 0.22, noseDrop: 0.20 },
  hyper:  { length: 4.6, width: 2.1,  bodyH: 0.48, cabinH: 0.44, cabinLen: 1.8, cabinZ: -0.23, spoiler: 0.42, noseDrop: 0.22 },
  hyper2: { length: 4.9, width: 2.15, bodyH: 0.44, cabinH: 0.42, cabinLen: 1.7, cabinZ: -0.30, spoiler: 0.52, noseDrop: 0.28 }
};

function findOption(catalog, id, fallbackId) {
  return catalog.find(o => o.id === id) || catalog.find(o => o.id === fallbackId) || catalog[0];
}

// Radial-gradient glow texture for neon underglow.
let glowTexture = null;
function getGlowTexture() {
  if (glowTexture) return glowTexture;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  glowTexture = new THREE.CanvasTexture(c);
  return glowTexture;
}

// Build a car.
// carDef: entry from CARS. custom: { paint, rim, neon, spoiler,
// stockColor } ids from the save. options: { headlights: bool,
// underglowLight: bool } — lights only for player/garage (perf).
export function buildCar(carDef, custom = {}, options = {}) {
  const style = STYLES[carDef.bodyStyle] || STYLES.sport;
  const group = new THREE.Group();
  const L = style.length;
  const W = style.width;
  const clearance = 0.32;

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.28, metalness: 0.6 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x141417, roughness: 0.4, metalness: 0.4 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x10151f, roughness: 0.08, metalness: 0.9 });
  const blackMat = new THREE.MeshStandardMaterial({ color: 0x111114, roughness: 0.85, metalness: 0.1 });
  const carbonMat = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.35, metalness: 0.7 });

  function box(w, h, d, mat, x, y, z, rx = 0) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx;
    m.castShadow = true;
    group.add(m);
    return m;
  }

  // --- Body shell ---
  box(W, style.bodyH, L, bodyMat, 0, clearance + style.bodyH / 2, 0);
  const noseLen = L * 0.3;
  box(W * 0.96, style.bodyH * 0.72, noseLen, bodyMat,
    0, clearance + style.bodyH * 0.62, L / 2 - noseLen / 2 + 0.18, style.noseDrop);
  // Cabin + roof
  box(W * 0.8, style.cabinH, style.cabinLen, glassMat,
    0, clearance + style.bodyH + style.cabinH / 2 - 0.04, style.cabinZ);
  box(W * 0.72, 0.07, style.cabinLen * 0.82, bodyMat,
    0, clearance + style.bodyH + style.cabinH - 0.02, style.cabinZ);
  // Racing stripe
  const stripe = box(W * 0.22, 0.03, L * 0.94, accentMat, 0, clearance + style.bodyH + 0.015, 0.05);
  stripe.castShadow = false;
  // Bumpers
  box(W, 0.3, 0.34, blackMat, 0, clearance + 0.12, L / 2 + 0.06);
  box(W, 0.34, 0.34, blackMat, 0, clearance + 0.16, -L / 2 - 0.06);
  // Side skirts (accent)
  for (const sx of [-1, 1]) {
    box(0.08, 0.2, L * 0.55, accentMat, sx * (W / 2 + 0.02), clearance + 0.08, 0);
  }
  // Hyper2 fins
  if (carDef.bodyStyle === 'hyper2') {
    for (const sx of [-1, 1]) {
      const fin = box(0.06, 0.42, 1.1, carbonMat, sx * W * 0.32, clearance + style.bodyH + 0.18, -L / 2 + 0.75);
      fin.rotation.x = -0.1;
    }
  }
  // Hatch rear slope
  if (carDef.bodyStyle === 'hatch') {
    box(W * 0.82, 0.5, 0.7, glassMat, 0, clearance + style.bodyH + 0.32, -L / 2 + 0.42, 0.5);
  }

  // --- Spoilers (all variants built, toggled by customization) ---
  const spoilerGroups = {};
  function makeWing(width, height, depth, mat, y, z, tilt = -0.14) {
    const g = new THREE.Group();
    const wing = new THREE.Mesh(new THREE.BoxGeometry(width, 0.07, depth), mat);
    wing.position.set(0, y, z);
    wing.rotation.x = tilt;
    wing.castShadow = true;
    g.add(wing);
    const strutH = Math.max(0.08, y - (clearance + style.bodyH));
    for (const sx of [-0.62, 0.62]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.09, strutH, 0.2), blackMat);
      strut.position.set(sx, clearance + style.bodyH + strutH / 2, z + 0.02);
      g.add(strut);
    }
    return g;
  }
  const baseY = clearance + style.bodyH;
  spoilerGroups.stock = style.spoiler > 0
    ? makeWing(W * 0.98, 0.07, 0.44, accentMat, baseY + style.spoiler, -L / 2 + 0.28)
    : new THREE.Group();
  spoilerGroups.none = new THREE.Group();
  spoilerGroups.gt = makeWing(W * 1.02, 0.07, 0.5, accentMat, baseY + 0.55, -L / 2 + 0.24);
  spoilerGroups.carbon = makeWing(W * 1.06, 0.06, 0.56, carbonMat, baseY + 0.62, -L / 2 + 0.22);
  spoilerGroups.double = new THREE.Group();
  spoilerGroups.double.add(makeWing(W * 1.0, 0.06, 0.42, accentMat, baseY + 0.42, -L / 2 + 0.3));
  spoilerGroups.double.add(makeWing(W * 1.04, 0.06, 0.46, carbonMat, baseY + 0.72, -L / 2 + 0.2));
  for (const g of Object.values(spoilerGroups)) group.add(g);

  // --- Lights ---
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfff6cf, emissive: 0xffedb0, emissiveIntensity: 1.6, roughness: 0.2, metalness: 0.1
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0x550000, emissive: 0xff1a1a, emissiveIntensity: 0.9, roughness: 0.2, metalness: 0.1
  });
  for (const sx of [-1, 1]) {
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.06), headMat);
    head.position.set(sx * W * 0.31, clearance + style.bodyH * 0.72, L / 2 + 0.2);
    group.add(head);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, 0.06), tailMat);
    tail.position.set(sx * W * 0.3, clearance + style.bodyH * 0.78, -L / 2 - 0.2);
    group.add(tail);
  }
  if (options.headlights) {
    for (const sx of [-1, 1]) {
      const spot = new THREE.SpotLight(0xffeec4, 55, 60, 0.42, 0.55, 1.4);
      spot.position.set(sx * W * 0.31, clearance + style.bodyH * 0.8, L / 2 + 0.2);
      spot.target.position.set(sx * W * 0.45, 0, L / 2 + 26);
      group.add(spot, spot.target);
    }
    headMat.emissiveIntensity = 3.2;
  }

  // --- Exhausts ---
  const exhaustMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.3, metalness: 0.95 });
  const exhausts = [];
  for (const sx of [-0.42, 0.42]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.24, 12), exhaustMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(sx, clearance + 0.1, -L / 2 - 0.26);
    group.add(pipe);
    exhausts.push(pipe);
  }

  // --- Wheels with swappable rims ---
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.95, metalness: 0 });
  const wheels = {};
  const rimMeshes = [];
  function makeWheel() {
    const pivot = new THREE.Group();
    const spinner = new THREE.Group();
    const tire = new THREE.Mesh(
      new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, WHEEL_WIDTH, 20), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    spinner.add(tire);
    pivot.add(spinner);
    pivot.userData.spinner = spinner;
    return pivot;
  }
  const wheelX = W / 2 - 0.05;
  wheels.fl = makeWheel(); wheels.fr = makeWheel();
  wheels.rl = makeWheel(); wheels.rr = makeWheel();
  wheels.fl.position.set(-wheelX, WHEEL_RADIUS, L / 2 - 0.85);
  wheels.fr.position.set(wheelX, WHEEL_RADIUS, L / 2 - 0.85);
  wheels.rl.position.set(-wheelX, WHEEL_RADIUS, -L / 2 + 0.85);
  wheels.rr.position.set(wheelX, WHEEL_RADIUS, -L / 2 + 0.85);
  for (const w of Object.values(wheels)) group.add(w);

  function buildRims(rimDef) {
    // Remove old rim meshes.
    for (const m of rimMeshes) {
      m.parent.remove(m);
      m.geometry.dispose();
      m.material.dispose();
    }
    rimMeshes.length = 0;
    const rimMat = new THREE.MeshStandardMaterial({
      color: rimDef.color,
      roughness: rimDef.metalness ? 0.12 : 0.3,
      metalness: rimDef.metalness ?? 0.9,
      emissive: rimDef.emissive || 0x000000,
      emissiveIntensity: rimDef.emissive ? 1.6 : 0
    });
    for (const w of Object.values(wheels)) {
      const spinner = w.userData.spinner;
      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(WHEEL_RADIUS * 0.58, WHEEL_RADIUS * 0.58, WHEEL_WIDTH + 0.02, Math.max(3, rimDef.spokes * 2)), rimMat);
      rim.rotation.z = Math.PI / 2;
      spinner.add(rim);
      rimMeshes.push(rim);
      if (rimDef.emissive) {
        for (const side of [-1, 1]) {
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(WHEEL_RADIUS * 0.62, 0.035, 8, 28), rimMat);
          ring.rotation.y = Math.PI / 2;
          ring.position.x = side * (WHEEL_WIDTH / 2 + 0.01);
          spinner.add(ring);
          rimMeshes.push(ring);
        }
      }
    }
  }

  // --- Neon underglow ---
  const glowMat = new THREE.MeshBasicMaterial({
    map: getGlowTexture(), transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(W + 1.7, L + 1.7), glowMat);
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.05;
  glow.visible = false;
  group.add(glow);
  let glowLight = null;
  if (options.underglowLight) {
    glowLight = new THREE.PointLight(0xffffff, 0, 7, 1.8);
    glowLight.position.set(0, 0.45, 0);
    group.add(glowLight);
  }

  // Soft blob shadow for low graphics.
  const blob = new THREE.Mesh(
    new THREE.PlaneGeometry(W + 0.7, L + 0.7),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false })
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.03;
  group.add(blob);

  let spinAngle = 0;
  let currentCustom = {};

  function setCustomization(custom = {}) {
    currentCustom = { ...custom };
    // Paint
    const paint = findOption(PAINTS, custom.paint, 'stock');
    if (paint.color === null || paint.color === undefined) {
      const stockColor = carDef.colors[custom.stockColor || 0] ?? carDef.colors[0];
      bodyMat.color.setHex(stockColor);
      bodyMat.metalness = 0.6;
      bodyMat.roughness = 0.28;
      bodyMat.emissive.setHex(0x000000);
      accentMat.color.setHex(0x141417);
    } else {
      bodyMat.color.setHex(paint.color);
      bodyMat.metalness = paint.metalness ?? 0.55;
      bodyMat.roughness = paint.roughness ?? 0.3;
      bodyMat.emissive.setHex(paint.emissive || 0x000000);
      accentMat.color.setHex(0x101014);
    }
    // Rims
    buildRims(findOption(RIMS, custom.rim, 'stock'));
    // Neon
    const neon = findOption(NEONS, custom.neon, 'none');
    if (neon.color) {
      glow.visible = true;
      glowMat.color.setHex(neon.color);
      if (glowLight) { glowLight.color.setHex(neon.color); glowLight.intensity = 14; }
    } else {
      glow.visible = false;
      if (glowLight) glowLight.intensity = 0;
    }
    // Spoiler
    const spoiler = findOption(SPOILERS, custom.spoiler, 'stock');
    for (const [key, g] of Object.entries(spoilerGroups)) {
      g.visible = key === spoiler.style;
    }
  }
  setCustomization(custom);

  return {
    group,
    wheels,
    exhausts,
    dimensions: { length: L, width: W, height: clearance + style.bodyH + style.cabinH },
    setCustomization,
    getCustomization: () => ({ ...currentCustom }),
    setBraking(on) { tailMat.emissiveIntensity = on ? 3.2 : 0.9; },
    updateWheels(speed, steer, dt) {
      spinAngle += (speed / WHEEL_RADIUS) * dt;
      for (const w of Object.values(wheels)) w.userData.spinner.rotation.x = spinAngle;
      const steerAngle = steer * 0.42;
      wheels.fl.rotation.y = steerAngle;
      wheels.fr.rotation.y = steerAngle;
    },
    dispose() {
      group.traverse(obj => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material && obj.material !== glowMat) {
          (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach(m => m.dispose());
        }
      });
    }
  };
}

// Dark silhouette version for locked cars in the garage.
export function buildSilhouette(carDef) {
  const car = buildCar(carDef, { paint: 'carbon', rim: 'stock', neon: 'none', spoiler: 'stock' });
  car.group.traverse(obj => {
    if (obj.isMesh) {
      obj.material = new THREE.MeshStandardMaterial({ color: 0x0a0d14, roughness: 0.9, metalness: 0.2 });
      obj.castShadow = false;
    }
  });
  return car;
}
