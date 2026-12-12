// ============================================================
// Golden Village — vintage car models from Three.js primitives.
// 1920s–1970s classics: round chrome headlights, chrome grille
// and bumpers, curved fenders, spoked wheels with whitewall
// tires, running boards, leather interior, license plate with
// the player's name. Convention: +Z forward, +X right, +Y up.
// Customization ids are unchanged from v2 (save compatible):
// paints = vintage colours, rims = wheel styles, neon =
// lantern glow, spoiler = rear accessories (rack / spare /
// flags).
// ============================================================

import * as THREE from 'three';
import { PAINTS, RIMS, NEONS, SPOILERS } from './config.js';
import { getProfile } from './save.js';

const WHEEL_RADIUS = 0.38;
const WHEEL_WIDTH = 0.26;

// Dimensions per body style (keys kept from v2 for save compat):
// hatch = 1920s tourer, sport = 1950s sedan, muscle = jeep,
// coupe = convertible, hyper = vintage coupe, hyper2 = pickup.
const STYLES = {
  hatch:  { length: 4.1, width: 1.8,  bodyH: 0.62, cabinH: 0.78, cabinLen: 2.0, cabinZ: -0.55, open: false, hoodLen: 1.25, wheelR: 0.42 },
  sport:  { length: 4.5, width: 1.92, bodyH: 0.66, cabinH: 0.62, cabinLen: 2.2, cabinZ: -0.35, open: false, hoodLen: 1.45, wheelR: 0.38 },
  muscle: { length: 4.3, width: 1.95, bodyH: 0.72, cabinH: 0.55, cabinLen: 2.3, cabinZ: -0.45, open: true,  hoodLen: 1.3,  wheelR: 0.44 },
  coupe:  { length: 4.7, width: 1.95, bodyH: 0.58, cabinH: 0.5,  cabinLen: 2.1, cabinZ: -0.45, open: true,  hoodLen: 1.7,  wheelR: 0.38 },
  hyper:  { length: 4.8, width: 2.0,  bodyH: 0.6,  cabinH: 0.58, cabinLen: 2.0, cabinZ: -0.55, open: false, hoodLen: 1.85, wheelR: 0.39 },
  hyper2: { length: 4.9, width: 2.05, bodyH: 0.7,  cabinH: 0.72, cabinLen: 1.5, cabinZ: 0.25,  open: false, hoodLen: 1.45, wheelR: 0.42 }
};

function findOption(catalog, id, fallbackId) {
  return catalog.find(o => o.id === id) || catalog.find(o => o.id === fallbackId) || catalog[0];
}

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

function makePlateTexture(text) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 80;
  const g = c.getContext('2d');
  g.fillStyle = '#f5e6c8';
  g.fillRect(0, 0, 256, 80);
  g.strokeStyle = '#2f5d3a';
  g.lineWidth = 7;
  g.strokeRect(4, 4, 248, 72);
  g.fillStyle = '#2f5d3a';
  g.font = 'bold 40px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(text || 'PLAYER').toUpperCase().slice(0, 10), 128, 43);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildCar(carDef, custom = {}, options = {}) {
  const style = STYLES[carDef.bodyStyle] || STYLES.sport;
  const group = new THREE.Group();
  const body = new THREE.Group(); // rolls/pitches with driving
  group.add(body);
  const L = style.length;
  const W = style.width;
  const wheelR = style.wheelR;
  const clearance = 0.34;
  const bodyY = clearance + style.bodyH / 2;
  const bodyTop = clearance + style.bodyH;

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.34, metalness: 0.12,
    clearcoat: 0.75, clearcoatRoughness: 0.25
  });
  const fenderMat = new THREE.MeshPhysicalMaterial({
    color: 0x22201e, roughness: 0.42, metalness: 0.15, clearcoat: 0.5
  });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xf2f4f6, roughness: 0.12, metalness: 1.0 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a24b, roughness: 0.3, metalness: 0.95 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xbfe0ea, roughness: 0.06, metalness: 0.4, transparent: true, opacity: 0.55
  });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x7a4a28, roughness: 0.85 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.8 });
  const blackMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.9 });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xf5e6c8, roughness: 0.6 });

  function add(mesh, x, y, z, parent = body) {
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function box(w, h, d, mat, x, y, z, parent = body) {
    return add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat), x, y, z, parent);
  }
  function cyl(r1, r2, h, mat, x, y, z, seg = 14, parent = body) {
    return add(new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat), x, y, z, parent);
  }

  // --- Main body tub + hood ---
  box(W * 0.94, style.bodyH, L * 0.72, paintMat, 0, bodyY, -L * 0.1);
  // Rounded rear
  const rear = cyl(W * 0.47, W * 0.47, style.bodyH, paintMat, 0, bodyY, -L * 0.44, 20);
  rear.scale.z = 0.55;
  // Hood (tapered box) + rounded top
  const hoodZ = L / 2 - style.hoodLen / 2 - 0.12;
  box(W * 0.78, style.bodyH * 0.82, style.hoodLen, paintMat, 0, clearance + style.bodyH * 0.55, hoodZ);
  const hoodTop = cyl(W * 0.39, W * 0.39, style.hoodLen, paintMat, 0, clearance + style.bodyH * 0.92, hoodZ, 18);
  hoodTop.rotation.x = Math.PI / 2;
  hoodTop.scale.y = 1;
  hoodTop.scale.x = 1;
  hoodTop.scale.z = 0.32;
  // Chrome grille with vertical slats
  box(W * 0.62, style.bodyH * 0.95, 0.1, chromeMat, 0, clearance + style.bodyH * 0.55, L / 2 - 0.06);
  for (let i = -3; i <= 3; i++) {
    box(0.045, style.bodyH * 0.85, 0.05, blackMat, i * W * 0.085, clearance + style.bodyH * 0.55, L / 2 + 0.0);
  }
  // Brass radiator cap ornament
  const cap = add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), brassMat),
    0, clearance + style.bodyH * 1.12, L / 2 - 0.22);
  cap.scale.y = 1.5;

  // --- Curved fenders over wheels + running boards ---
  const wheelZFront = L / 2 - 0.92;
  const wheelZRear = -L / 2 + 0.92;
  const wheelX = W / 2 - 0.04;
  for (const sx of [-1, 1]) {
    for (const wz of [wheelZFront, wheelZRear]) {
      const fender = add(new THREE.Mesh(
        new THREE.TorusGeometry(wheelR + 0.13, 0.17, 9, 18, Math.PI), fenderMat),
        sx * wheelX, wheelR + 0.04, wz);
      fender.rotation.y = Math.PI / 2;
      fender.scale.set(1, 1, 1.15);
    }
    // Running board between fenders
    box(0.34, 0.07, L * 0.42, blackMat, sx * (W / 2 + 0.05), clearance + 0.02, -0.1);
  }

  // --- Cabin ---
  const cabinY = bodyTop + style.cabinH / 2 - 0.05;
  const cabinW = W * 0.84;
  if (style.open) {
    // Open tourer/jeep/convertible: low doors, windshield only
    box(cabinW, style.cabinH * 0.42, style.cabinLen, paintMat, 0, bodyTop + style.cabinH * 0.16, style.cabinZ);
    const shield = box(cabinW * 0.92, 0.52, 0.05, glassMat,
      0, bodyTop + style.cabinH * 0.72, style.cabinZ + style.cabinLen / 2 - 0.08);
    shield.rotation.x = -0.16;
    box(cabinW * 0.96, 0.06, 0.08, chromeMat, 0, bodyTop + style.cabinH * 0.98, style.cabinZ + style.cabinLen / 2 - 0.12);
    if (carDef.bodyStyle === 'muscle') {
      // Jeep canvas top frame (folded look: rear hoop)
      const hoop = add(new THREE.Mesh(new THREE.TorusGeometry(cabinW * 0.48, 0.045, 8, 18, Math.PI), blackMat),
        0, bodyTop + style.cabinH * 0.35, style.cabinZ - style.cabinLen / 2 + 0.25);
      hoop.rotation.y = 0;
    }
    if (carDef.bodyStyle === 'coupe') {
      // Folded convertible top behind seats
      const folded = box(cabinW * 0.9, 0.22, 0.55, creamMat, 0, bodyTop + 0.18, style.cabinZ - style.cabinLen / 2 + 0.3);
      folded.rotation.x = 0.18;
    }
  } else {
    // Closed cabin: glasshouse with painted roof and pillars
    box(cabinW, style.cabinH, style.cabinLen, glassMat, 0, cabinY, style.cabinZ);
    const roof = box(cabinW * 1.02, 0.1, style.cabinLen * 1.04, paintMat,
      0, bodyTop + style.cabinH + 0.02, style.cabinZ);
    roof.scale.x = 1;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        box(0.09, style.cabinH, 0.09, paintMat,
          sx * cabinW * 0.48, cabinY, style.cabinZ + sz * style.cabinLen * 0.47);
      }
    }
    if (carDef.bodyStyle === 'hatch') {
      // 1920s tourer: tall flat roof, brass lamps on pillars
      box(cabinW * 1.08, 0.07, style.cabinLen * 1.12, blackMat,
        0, bodyTop + style.cabinH + 0.12, style.cabinZ);
    }
  }

  // --- Pickup bed (hyper2) ---
  if (carDef.bodyStyle === 'hyper2') {
    const bedZ = -L * 0.32;
    box(W * 0.92, 0.12, L * 0.34, woodMat, 0, bodyTop - 0.28, bedZ);
    for (const sx of [-1, 1]) {
      box(0.08, 0.52, L * 0.34, paintMat, sx * W * 0.44, bodyTop - 0.05, bedZ);
      for (let i = 0; i < 4; i++) {
        box(0.05, 0.5, 0.09, woodMat, sx * W * 0.48, bodyTop - 0.05, bedZ - L * 0.14 + i * L * 0.09);
      }
    }
    box(W * 0.92, 0.52, 0.08, paintMat, 0, bodyTop - 0.05, bedZ - L * 0.17);
    // Crates in the bed
    box(0.62, 0.5, 0.62, woodMat, -0.42, bodyTop + 0.02, bedZ - 0.3);
    box(0.52, 0.42, 0.52, woodMat, 0.45, bodyTop - 0.02, bedZ + 0.25);
  }

  // --- Interior: seats, wooden dash, steering wheel ---
  const seatY = bodyTop + 0.12;
  for (const sx of [-0.42, 0.42]) {
    box(0.62, 0.16, 0.6, leatherMat, sx, seatY, style.cabinZ - 0.15);
    const back = box(0.62, 0.62, 0.15, leatherMat, sx, seatY + 0.34, style.cabinZ - 0.48);
    back.rotation.x = -0.14;
  }
  box(cabinW * 0.94, 0.3, 0.14, woodMat, 0, bodyTop + style.cabinH * 0.52, style.cabinZ + style.cabinLen / 2 - 0.32);
  const steering = new THREE.Group();
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.035, 8, 24), woodMat);
  steering.add(wheelRim);
  for (let i = 0; i < 3; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.03), brassMat);
    spoke.rotation.z = (i / 3) * Math.PI;
    steering.add(spoke);
  }
  const column = cyl(0.035, 0.035, 0.55, blackMat, 0, 0, -0.2, 8, steering);
  column.rotation.x = Math.PI / 2.6;
  steering.position.set(-0.42, bodyTop + style.cabinH * 0.58, style.cabinZ + style.cabinLen / 2 - 0.55);
  steering.rotation.x = -0.42;
  body.add(steering);

  // --- Round chrome headlights + tail lamps ---
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfff3cf, emissive: 0xffdf9e, emissiveIntensity: 1.1, roughness: 0.15
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0x660000, emissive: 0xff2a1a, emissiveIntensity: 0.9, roughness: 0.2
  });
  for (const sx of [-1, 1]) {
    const bucket = cyl(0.17, 0.13, 0.24, chromeMat, sx * W * 0.42, clearance + style.bodyH * 0.98, L / 2 - 0.32, 16);
    bucket.rotation.x = Math.PI / 2;
    const lens = add(new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 10), headMat),
      sx * W * 0.42, clearance + style.bodyH * 0.98, L / 2 - 0.19);
    lens.scale.z = 0.55;
    // Stalk to fender
    const stalk = cyl(0.03, 0.03, 0.34, chromeMat, sx * W * 0.46, clearance + style.bodyH * 0.78, L / 2 - 0.36, 8);
    stalk.rotation.z = sx * 0.5;
    // Tail lamp
    const tail = add(new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), tailMat),
      sx * W * 0.4, clearance + style.bodyH * 0.82, -L / 2 - 0.1);
    tail.scale.z = 0.7;
    cyl(0.1, 0.1, 0.07, chromeMat, sx * W * 0.4, clearance + style.bodyH * 0.82, -L / 2 - 0.04, 12)
      .rotation.x = Math.PI / 2;
  }
  if (options.headlights) {
    for (const sx of [-1, 1]) {
      const spot = new THREE.SpotLight(0xffdf9e, 60, 62, 0.44, 0.6, 1.4);
      spot.position.set(sx * W * 0.42, clearance + style.bodyH, L / 2 - 0.1);
      spot.target.position.set(sx * W * 0.5, 0, L / 2 + 26);
      body.add(spot, spot.target);
    }
    headMat.emissiveIntensity = 3.4;
  }

  // --- Chrome bumpers + license plates with player name ---
  for (const end of [1, -1]) {
    const bumper = cyl(0.07, 0.07, W * 0.98, chromeMat, 0, clearance + 0.14, end * (L / 2 + 0.22), 10);
    bumper.rotation.z = Math.PI / 2;
    for (const sx of [-0.55, 0.55]) {
      box(0.09, 0.3, 0.09, chromeMat, sx, clearance + 0.2, end * (L / 2 + 0.22));
    }
  }
  const plateText = options.plateText || getProfile().name || 'Player';
  const plateMat = new THREE.MeshStandardMaterial({ map: makePlateTexture(plateText), roughness: 0.5 });
  const plateRear = box(0.78, 0.25, 0.04, plateMat, 0, clearance + 0.42, -L / 2 - 0.16);
  plateRear.rotation.y = Math.PI;
  box(0.78, 0.25, 0.04, plateMat, 0, clearance + 0.42, L / 2 + 0.14);

  // --- Horn bulb, mirrors, exhaust ---
  const horn = add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), brassMat),
    -W * 0.52, bodyTop + 0.12, style.cabinZ + style.cabinLen / 2 - 0.2);
  horn.scale.set(1, 0.85, 1.3);
  for (const sx of [-1, 1]) {
    const arm = cyl(0.025, 0.025, 0.34, chromeMat, sx * (cabinW / 2 + 0.12), bodyTop + style.cabinH * 0.8, style.cabinZ + style.cabinLen / 2 - 0.15, 6);
    arm.rotation.z = sx * 1.1;
    const mirror = cyl(0.11, 0.11, 0.04, chromeMat, sx * (cabinW / 2 + 0.26), bodyTop + style.cabinH * 0.88, style.cabinZ + style.cabinLen / 2 - 0.15, 14);
    mirror.rotation.z = Math.PI / 2;
  }
  const exhausts = [];
  const pipe = cyl(0.055, 0.055, 0.5, chromeMat, 0.5, clearance - 0.08, -L / 2 - 0.18, 10);
  pipe.rotation.x = Math.PI / 2;
  exhausts.push(pipe);

  // --- Rear accessories (spoiler ids): rack / spare / flags ---
  const accessoryGroups = {};
  function luggageRack(withSuitcase) {
    const g = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, W * 0.72, 8), chromeMat);
      bar.rotation.z = Math.PI / 2;
      bar.position.set(0, bodyTop + 0.1, -L / 2 + 0.12 + i * 0.16);
      bar.castShadow = true;
      g.add(bar);
    }
    if (withSuitcase) {
      const suitcase = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.34, 0.62), leatherMat);
      suitcase.position.set(0, bodyTop + 0.3, -L / 2 + 0.42);
      suitcase.castShadow = true;
      g.add(suitcase);
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.99, 0.36, 0.09), woodMat);
      strap.position.copy(suitcase.position);
      g.add(strap);
    }
    return g;
  }
  function spareWheel() {
    const g = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.13, 10, 22), blackMat);
    tire.position.set(0, clearance + style.bodyH * 0.75, -L / 2 - 0.24);
    tire.castShadow = true;
    g.add(tire);
    const hub = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8), chromeMat);
    hub.position.copy(tire.position);
    hub.position.z -= 0.08;
    g.add(hub);
    return g;
  }
  function flags() {
    const g = new THREE.Group();
    const flagColors = [0x2f5d3a, 0xd4a017];
    [-1, 1].forEach((sx, i) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.15, 6), chromeMat);
      pole.position.set(sx * W * 0.44, bodyTop + 0.45, -L / 2 + 0.22);
      g.add(pole);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.32),
        new THREE.MeshStandardMaterial({ color: flagColors[i], side: THREE.DoubleSide, roughness: 0.8 }));
      flag.position.set(sx * W * 0.44 + 0.27, bodyTop + 0.85, -L / 2 + 0.22);
      g.add(flag);
      g.userData['flag' + i] = flag;
    });
    return g;
  }
  accessoryGroups.stock = luggageRack(false);
  accessoryGroups.none = new THREE.Group();
  accessoryGroups.gt = luggageRack(true);
  accessoryGroups.carbon = spareWheel();
  accessoryGroups.double = flags();
  for (const g of Object.values(accessoryGroups)) body.add(g);

  // --- Wheels: whitewall tires, spoked rims ---
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.95 });
  const whitewallMat = new THREE.MeshStandardMaterial({ color: 0xf3ead2, roughness: 0.7 });
  const wheels = {};
  const rimMeshes = [];
  function makeWheel() {
    const pivot = new THREE.Group();
    const spinner = new THREE.Group();
    const tire = new THREE.Mesh(
      new THREE.CylinderGeometry(wheelR, wheelR, WHEEL_WIDTH, 22), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    spinner.add(tire);
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(
        new THREE.TorusGeometry(wheelR * 0.72, wheelR * 0.16, 8, 26), whitewallMat);
      wall.rotation.y = Math.PI / 2;
      wall.position.x = side * (WHEEL_WIDTH / 2 - 0.015);
      spinner.add(wall);
    }
    pivot.add(spinner);
    pivot.userData.spinner = spinner;
    return pivot;
  }
  wheels.fl = makeWheel(); wheels.fr = makeWheel();
  wheels.rl = makeWheel(); wheels.rr = makeWheel();
  wheels.fl.position.set(-wheelX, wheelR, wheelZFront);
  wheels.fr.position.set(wheelX, wheelR, wheelZFront);
  wheels.rl.position.set(-wheelX, wheelR, wheelZRear);
  wheels.rr.position.set(wheelX, wheelR, wheelZRear);
  for (const w of Object.values(wheels)) group.add(w);

  function buildRims(rimDef) {
    for (const m of rimMeshes) {
      m.parent.remove(m);
      m.geometry.dispose();
    }
    rimMeshes.length = 0;
    const rimMat = rimDef.id === 'neon' ? brassMat : chromeMat;
    const spokeCount = rimDef.id === 'sport' ? 14 : rimDef.id === 'chrome' ? 0 : 10;
    for (const w of Object.values(wheels)) {
      const spinner = w.userData.spinner;
      if (spokeCount === 0) {
        // Solid chrome hubcap dish
        for (const side of [-1, 1]) {
          const dish = new THREE.Mesh(
            new THREE.SphereGeometry(wheelR * 0.52, 16, 10), rimMat);
          dish.scale.x = 0.32;
          dish.position.x = side * (WHEEL_WIDTH / 2 - 0.02);
          spinner.add(dish);
          rimMeshes.push(dish);
        }
      } else {
        for (let i = 0; i < spokeCount; i++) {
          const spoke = new THREE.Mesh(
            new THREE.CylinderGeometry(0.016, 0.016, wheelR * 1.28, 5), rimMat);
          spoke.rotation.x = (i / spokeCount) * Math.PI;
          spinner.add(spoke);
          rimMeshes.push(spoke);
        }
      }
      const hub = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), brassMat);
      hub.scale.x = 1.5;
      spinner.add(hub);
      rimMeshes.push(hub);
    }
  }

  // --- Lantern glow under the car (neon ids) ---
  const glowMat = new THREE.MeshBasicMaterial({
    map: getGlowTexture(), transparent: true, opacity: 0.8,
    blending: THREE.AdditiveBlending, depthWrite: false
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(W + 1.6, L + 1.6), glowMat);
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
  const blob = new THREE.Mesh(
    new THREE.PlaneGeometry(W + 0.7, L + 0.7),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.26, depthWrite: false })
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.03;
  group.add(blob);

  let spinAngle = 0;
  let roll = 0, pitch = 0, prevSpeed = 0, bobPhase = Math.random() * 6;
  let currentCustom = {};

  function setCustomization(custom = {}) {
    currentCustom = { ...custom };
    const paint = findOption(PAINTS, custom.paint, 'stock');
    if (paint.color === null || paint.color === undefined) {
      paintMat.color.setHex(carDef.colors[custom.stockColor || 0] ?? carDef.colors[0]);
      paintMat.metalness = 0.12;
      paintMat.roughness = 0.34;
      paintMat.emissive.setHex(0x000000);
    } else {
      paintMat.color.setHex(paint.color);
      paintMat.metalness = paint.metalness ?? 0.12;
      paintMat.roughness = paint.roughness ?? 0.34;
      paintMat.emissive.setHex(paint.emissive || 0x000000);
    }
    buildRims(findOption(RIMS, custom.rim, 'stock'));
    const neon = findOption(NEONS, custom.neon, 'none');
    if (neon.color) {
      glow.visible = true;
      glowMat.color.setHex(neon.color);
      if (glowLight) { glowLight.color.setHex(neon.color); glowLight.intensity = 11; }
    } else {
      glow.visible = false;
      if (glowLight) glowLight.intensity = 0;
    }
    const spoiler = findOption(SPOILERS, custom.spoiler, 'stock');
    for (const [key, g] of Object.entries(accessoryGroups)) {
      g.visible = key === spoiler.style;
    }
  }
  setCustomization(custom);

  return {
    group,
    wheels,
    exhausts,
    dimensions: { length: L, width: W, height: bodyTop + style.cabinH },
    setCustomization,
    getCustomization: () => ({ ...currentCustom }),
    setBraking(on) { tailMat.emissiveIntensity = on ? 3.4 : 0.9; },
    updateWheels(speed, steer, dt) {
      spinAngle += (speed / wheelR) * dt;
      for (const w of Object.values(wheels)) w.userData.spinner.rotation.x = spinAngle;
      const steerAngle = steer * 0.42;
      wheels.fl.rotation.y = steerAngle;
      wheels.fr.rotation.y = steerAngle;
      steering.rotation.z = -steer * 1.9;
      // Body roll in corners, pitch under accel/brake, gentle
      // suspension bob over the dirt road, idle engine shake.
      const accel = dt > 0 ? (speed - prevSpeed) / dt : 0;
      prevSpeed = speed;
      const targetRoll = THREE.MathUtils.clamp(-steer * Math.min(Math.abs(speed), 30) * 0.0038, -0.09, 0.09);
      const targetPitch = THREE.MathUtils.clamp(accel * 0.004, -0.05, 0.05);
      const k = 1 - Math.exp(-6 * dt);
      roll += (targetRoll - roll) * k;
      pitch += (targetPitch - pitch) * k;
      bobPhase += dt * (4 + Math.abs(speed) * 0.55);
      const bob = Math.sin(bobPhase) * 0.008 * Math.min(1, Math.abs(speed) / 12);
      const idleShake = Math.abs(speed) < 0.6 ? Math.sin(bobPhase * 7) * 0.004 : 0;
      body.rotation.z = roll;
      body.rotation.x = pitch;
      body.position.y = bob + idleShake;
      // Flags flutter
      const flagGroup = accessoryGroups.double;
      if (flagGroup.visible) {
        for (let i = 0; i < 2; i++) {
          const flag = flagGroup.userData['flag' + i];
          if (flag) flag.rotation.y = Math.sin(bobPhase * 2.2 + i * 1.7) * 0.35 * Math.min(1, Math.abs(speed) / 10 + 0.25);
        }
      }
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
  const car = buildCar(carDef, { paint: 'carbon', rim: 'stock', neon: 'none', spoiler: 'none' });
  car.group.traverse(obj => {
    if (obj.isMesh) {
      obj.material = new THREE.MeshStandardMaterial({ color: 0x2a2118, roughness: 0.95, metalness: 0.05 });
      obj.castShadow = false;
    }
  });
  return car;
}
