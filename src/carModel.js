// ============================================================
// Turbo Racing — car models built from Three.js primitives.
// No external model files: body, cabin, wheels, spoiler and
// lights are all boxes/cylinders, so the game works offline.
// Car forward direction is +Z in local space... actually we
// build the nose toward -Z is confusing, so: nose toward +X?
// Convention used everywhere in this game:
//   local +Z = forward, local +X = right, +Y = up.
// The physics body uses the same convention.
// ============================================================

import * as THREE from 'three';

const WHEEL_RADIUS = 0.36;
const WHEEL_WIDTH = 0.3;

// Dimensions per body style: length (Z), width (X), body height.
const STYLES = {
  sport:  { length: 4.4, width: 1.95, bodyH: 0.55, cabinH: 0.5,  cabinLen: 1.9, spoiler: 0.32, noseDrop: 0.16 },
  muscle: { length: 4.7, width: 2.05, bodyH: 0.62, cabinH: 0.52, cabinLen: 2.0, spoiler: 0.18, noseDrop: 0.06 },
  hyper:  { length: 4.6, width: 2.1,  bodyH: 0.48, cabinH: 0.44, cabinLen: 1.8, spoiler: 0.42, noseDrop: 0.22 }
};

function roundedBox(w, h, d, color, roughness = 0.35, metalness = 0.55) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  return mesh;
}

// Build a car. Returns { group, wheels: {fl, fr, rl, rr}, setColor, brakeLights }
export function buildCar(carDef, colorIndex = 0) {
  const style = STYLES[carDef.bodyStyle] || STYLES.sport;
  const color = carDef.colors[colorIndex] || carDef.colors[0];
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: color.body, roughness: 0.28, metalness: 0.6
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: color.accent, roughness: 0.4, metalness: 0.4
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x10151f, roughness: 0.08, metalness: 0.9
  });
  const blackMat = new THREE.MeshStandardMaterial({
    color: 0x111114, roughness: 0.85, metalness: 0.1
  });

  const L = style.length;
  const W = style.width;
  const groundClearance = 0.32;

  // --- Lower body ---
  const lower = new THREE.Mesh(new THREE.BoxGeometry(W, style.bodyH, L), bodyMat);
  lower.position.y = groundClearance + style.bodyH / 2;
  lower.castShadow = true;
  group.add(lower);

  // --- Sloped nose (front wedge) ---
  const noseLen = L * 0.3;
  const noseGeo = new THREE.BoxGeometry(W * 0.96, style.bodyH * 0.72, noseLen);
  const nose = new THREE.Mesh(noseGeo, bodyMat);
  nose.position.set(0, groundClearance + style.bodyH * 0.62, L / 2 - noseLen / 2 + 0.18);
  nose.rotation.x = style.noseDrop; // tilt down toward the front (+Z)
  nose.castShadow = true;
  group.add(nose);

  // --- Cabin / greenhouse ---
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(W * 0.8, style.cabinH, style.cabinLen), glassMat);
  cabin.position.set(0, groundClearance + style.bodyH + style.cabinH / 2 - 0.04, -L * 0.05);
  cabin.castShadow = true;
  group.add(cabin);

  // Roof panel in body color over the glass.
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(W * 0.72, 0.07, style.cabinLen * 0.82), bodyMat);
  roof.position.set(0, groundClearance + style.bodyH + style.cabinH - 0.02, -L * 0.05);
  roof.castShadow = true;
  group.add(roof);

  // --- Racing stripe ---
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(W * 0.22, 0.03, L * 0.94), accentMat);
  stripe.position.set(0, groundClearance + style.bodyH + 0.015, 0.05);
  group.add(stripe);

  // --- Side skirts / bumpers ---
  const frontBumper = roundedBox(W * 1.0, 0.3, 0.34, 0x141417, 0.7, 0.2);
  frontBumper.position.set(0, groundClearance + 0.12, L / 2 + 0.06);
  group.add(frontBumper);
  const rearBumper = roundedBox(W * 1.0, 0.34, 0.34, 0x141417, 0.7, 0.2);
  rearBumper.position.set(0, groundClearance + 0.16, -L / 2 - 0.06);
  group.add(rearBumper);

  // --- Rear spoiler ---
  if (style.spoiler > 0) {
    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(W * 0.98, 0.07, 0.44), accentMat);
    wing.position.set(0, groundClearance + style.bodyH + style.spoiler, -L / 2 + 0.28);
    wing.rotation.x = -0.14;
    wing.castShadow = true;
    group.add(wing);
    for (const sx of [-0.62, 0.62]) {
      const strut = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, style.spoiler, 0.2), blackMat);
      strut.position.set(sx, groundClearance + style.bodyH + style.spoiler / 2, -L / 2 + 0.3);
      group.add(strut);
    }
  }

  // --- Headlights / taillights ---
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfff6cf, emissive: 0xffedb0, emissiveIntensity: 1.6,
    roughness: 0.2, metalness: 0.1
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0x550000, emissive: 0xff1a1a, emissiveIntensity: 0.9,
    roughness: 0.2, metalness: 0.1
  });
  for (const sx of [-1, 1]) {
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.06), headMat);
    head.position.set(sx * W * 0.31, groundClearance + style.bodyH * 0.72, L / 2 + 0.2);
    group.add(head);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, 0.06), tailMat);
    tail.position.set(sx * W * 0.3, groundClearance + style.bodyH * 0.78, -L / 2 - 0.2);
    group.add(tail);
  }

  // --- Exhausts ---
  const exhaustMat = new THREE.MeshStandardMaterial({
    color: 0x9aa0a6, roughness: 0.3, metalness: 0.95
  });
  const exhausts = [];
  for (const sx of [-0.42, 0.42]) {
    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, 0.24, 12), exhaustMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(sx, groundClearance + 0.1, -L / 2 - 0.26);
    group.add(pipe);
    exhausts.push(pipe);
  }

  // --- Wheels ---
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x0c0c0e, roughness: 0.95, metalness: 0.0
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xd7dade, roughness: 0.25, metalness: 0.95
  });
  function makeWheel() {
    const pivot = new THREE.Group();       // steers (rotation.y)
    const spinner = new THREE.Group();     // spins (rotation.x)
    const tire = new THREE.Mesh(
      new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, WHEEL_WIDTH, 20), tireMat);
    tire.rotation.z = Math.PI / 2; // cylinder axis -> X
    tire.castShadow = true;
    spinner.add(tire);
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(WHEEL_RADIUS * 0.58, WHEEL_RADIUS * 0.58, WHEEL_WIDTH + 0.02, 6), rimMat);
    rim.rotation.z = Math.PI / 2;
    spinner.add(rim);
    pivot.add(spinner);
    pivot.userData.spinner = spinner;
    return pivot;
  }

  const wheelX = W / 2 - 0.05;
  const wheelZFront = L / 2 - 0.85;
  const wheelZRear = -L / 2 + 0.85;
  const wheels = {
    fl: makeWheel(), fr: makeWheel(), rl: makeWheel(), rr: makeWheel()
  };
  wheels.fl.position.set(-wheelX, WHEEL_RADIUS, wheelZFront);
  wheels.fr.position.set(wheelX, WHEEL_RADIUS, wheelZFront);
  wheels.rl.position.set(-wheelX, WHEEL_RADIUS, wheelZRear);
  wheels.rr.position.set(wheelX, WHEEL_RADIUS, wheelZRear);
  for (const w of Object.values(wheels)) group.add(w);

  // Soft blob shadow helps grounding on low graphics (no shadow maps).
  const blob = new THREE.Mesh(
    new THREE.PlaneGeometry(W + 0.7, L + 0.7),
    new THREE.MeshBasicMaterial({
      color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false
    })
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.03;
  group.add(blob);

  let spinAngle = 0;

  return {
    group,
    wheels,
    exhausts,
    dimensions: { length: L, width: W, height: groundClearance + style.bodyH + style.cabinH },
    setColor(newColor) {
      bodyMat.color.setHex(newColor.body);
      accentMat.color.setHex(newColor.accent);
    },
    setBraking(on) {
      tailMat.emissiveIntensity = on ? 3.2 : 0.9;
    },
    // speed in m/s, steer -1..1, dt seconds
    updateWheels(speed, steer, dt) {
      spinAngle += (speed / WHEEL_RADIUS) * dt;
      for (const w of Object.values(wheels)) {
        w.userData.spinner.rotation.x = spinAngle;
      }
      const steerAngle = steer * 0.42;
      wheels.fl.rotation.y = steerAngle;
      wheels.fr.rotation.y = steerAngle;
    }
  };
}
