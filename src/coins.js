// ============================================================
// Turbo Racing v2 — on-track coins & gems
// Spinning golden coins (instanced) and rare blue gems.
// Combo multiplier builds when coins are collected quickly.
// ============================================================

import * as THREE from 'three';
import { COMBO_WINDOW, COMBO_MULTIPLIERS, GEM_COIN_VALUE } from './config.js';

const COIN_Y = 0.95;
const GEM_Y = 1.05;
const COLLECT_RADIUS = 2.3;

export class CoinField {
  // placements: [{x, z, u, lateral}] from trackBuilder.
  constructor(coinPlacements, gemPlacements) {
    this.group = new THREE.Group();
    this.coins = coinPlacements.map(p => ({ ...p, taken: false }));
    this.gems = gemPlacements.map(p => ({ ...p, taken: false }));
    this.totalCoins = this.coins.length;
    this.totalGems = this.gems.length;

    // --- Coin instanced mesh (gold disc with emissive rim feel) ---
    const coinGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.12, 20);
    coinGeo.rotateX(Math.PI / 2); // face the driver
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xffc933, emissive: 0xcc8800, emissiveIntensity: 0.55,
      roughness: 0.25, metalness: 0.85
    });
    this.coinMesh = new THREE.InstancedMesh(coinGeo, coinMat, Math.max(1, this.coins.length));
    this.coinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.coinMesh.frustumCulled = false;
    this.group.add(this.coinMesh);

    // --- Gem instanced mesh (blue octahedron) ---
    const gemGeo = new THREE.OctahedronGeometry(0.62, 0);
    const gemMat = new THREE.MeshStandardMaterial({
      color: 0x2288ff, emissive: 0x0066ff, emissiveIntensity: 1.1,
      roughness: 0.15, metalness: 0.3, flatShading: true
    });
    this.gemMesh = new THREE.InstancedMesh(gemGeo, gemMat, Math.max(1, this.gems.length));
    this.gemMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.gemMesh.frustumCulled = false;
    this.group.add(this.gemMesh);

    // --- Sparkle particle pool ---
    const MAX_SPARKLES = 240;
    this.sparklePos = new Float32Array(MAX_SPARKLES * 3);
    this.sparkleVel = new Float32Array(MAX_SPARKLES * 3);
    this.sparkleLife = new Float32Array(MAX_SPARKLES);
    this.sparkleColor = new Float32Array(MAX_SPARKLES * 3);
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparklePos, 3));
    sparkGeo.setAttribute('color', new THREE.BufferAttribute(this.sparkleColor, 3));
    const sparkMat = new THREE.PointsMaterial({
      size: 0.32, vertexColors: true, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    this.sparkles = new THREE.Points(sparkGeo, sparkMat);
    this.sparkles.frustumCulled = false;
    this.group.add(this.sparkles);
    this.sparkleCursor = 0;

    this.dummy = new THREE.Object3D();
    this.time = 0;

    // Combo state
    this.comboCount = 0;
    this.comboTimer = 0;
    this.bestComboTier = 0;
    this.collectedCoins = 0;   // items collected (for star %)
    this.collectedGems = 0;
    this.coinValueEarned = 0;  // with multipliers

    this.refreshInstances();
  }

  get comboTier() {
    if (this.comboCount >= 10) return 3;
    if (this.comboCount >= 6) return 2;
    if (this.comboCount >= 3) return 1;
    return 0;
  }
  get multiplier() { return COMBO_MULTIPLIERS[this.comboTier]; }

  refreshInstances() {
    this.coins.forEach((c, i) => {
      this.dummy.position.set(c.x, COIN_Y, c.z);
      this.dummy.rotation.set(0, this.time * 3.2 + i * 0.35, 0);
      const s = c.taken ? 0.0001 : 1;
      this.dummy.scale.set(s, s, s);
      this.dummy.updateMatrix();
      this.coinMesh.setMatrixAt(i, this.dummy.matrix);
    });
    this.coinMesh.instanceMatrix.needsUpdate = true;
    this.gems.forEach((g, i) => {
      this.dummy.position.set(g.x, GEM_Y + Math.sin(this.time * 2.4 + i * 2.1) * 0.18, g.z);
      this.dummy.rotation.set(0, this.time * 2.2 + i, 0.4);
      const s = g.taken ? 0.0001 : 1;
      this.dummy.scale.set(s, s * 1.35, s);
      this.dummy.updateMatrix();
      this.gemMesh.setMatrixAt(i, this.dummy.matrix);
    });
    this.gemMesh.instanceMatrix.needsUpdate = true;
  }

  burst(x, y, z, colorHex, count = 14) {
    const col = new THREE.Color(colorHex);
    for (let n = 0; n < count; n++) {
      const i = this.sparkleCursor;
      this.sparkleCursor = (this.sparkleCursor + 1) % this.sparkleLife.length;
      this.sparklePos[i * 3] = x;
      this.sparklePos[i * 3 + 1] = y;
      this.sparklePos[i * 3 + 2] = z;
      const a = Math.random() * Math.PI * 2;
      const sp = 2 + Math.random() * 4.5;
      this.sparkleVel[i * 3] = Math.cos(a) * sp;
      this.sparkleVel[i * 3 + 1] = 2.5 + Math.random() * 4;
      this.sparkleVel[i * 3 + 2] = Math.sin(a) * sp;
      this.sparkleColor[i * 3] = col.r;
      this.sparkleColor[i * 3 + 1] = col.g;
      this.sparkleColor[i * 3 + 2] = col.b;
      this.sparkleLife[i] = 0.55 + Math.random() * 0.3;
    }
  }

  // Call every frame. playerPos: THREE.Vector3.
  // onCollect(event): { type:'coin'|'gem', value, multiplier,
  // comboCount, x, y, z } — UI uses it for fly-to-HUD + sound.
  update(dt, playerPos, onCollect) {
    this.time += dt;

    // Combo decay
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.comboCount = 0;
    }

    if (playerPos) {
      const r2 = COLLECT_RADIUS * COLLECT_RADIUS;
      for (const c of this.coins) {
        if (c.taken) continue;
        const dx = playerPos.x - c.x;
        const dz = playerPos.z - c.z;
        if (dx * dx + dz * dz < r2) {
          c.taken = true;
          this.comboCount += 1;
          this.comboTimer = COMBO_WINDOW;
          const tier = this.comboTier;
          if (tier > this.bestComboTier) this.bestComboTier = tier;
          const value = this.multiplier;
          this.collectedCoins += 1;
          this.coinValueEarned += value;
          this.burst(c.x, COIN_Y, c.z, 0xffd94d, 12);
          if (onCollect) onCollect({
            type: 'coin', value, multiplier: this.multiplier,
            comboCount: this.comboCount, x: c.x, y: COIN_Y, z: c.z
          });
        }
      }
      for (const g of this.gems) {
        if (g.taken) continue;
        const dx = playerPos.x - g.x;
        const dz = playerPos.z - g.z;
        if (dx * dx + dz * dz < r2) {
          g.taken = true;
          this.collectedGems += 1;
          this.coinValueEarned += GEM_COIN_VALUE;
          this.burst(g.x, GEM_Y, g.z, 0x55bbff, 22);
          if (onCollect) onCollect({
            type: 'gem', value: GEM_COIN_VALUE, multiplier: 1,
            comboCount: this.comboCount, x: g.x, y: GEM_Y, z: g.z
          });
        }
      }
    }

    // Sparkles physics
    for (let i = 0; i < this.sparkleLife.length; i++) {
      if (this.sparkleLife[i] <= 0) {
        this.sparklePos[i * 3 + 1] = -50;
        continue;
      }
      this.sparkleLife[i] -= dt;
      this.sparkleVel[i * 3 + 1] -= 9.5 * dt;
      this.sparklePos[i * 3] += this.sparkleVel[i * 3] * dt;
      this.sparklePos[i * 3 + 1] += this.sparkleVel[i * 3 + 1] * dt;
      this.sparklePos[i * 3 + 2] += this.sparkleVel[i * 3 + 2] * dt;
    }
    this.sparkles.geometry.attributes.position.needsUpdate = true;
    this.sparkles.geometry.attributes.color.needsUpdate = true;

    this.refreshInstances();
  }

  // Coins respawn each lap (collected counters keep running).
  resetLap() {
    for (const c of this.coins) c.taken = false;
    for (const g of this.gems) g.taken = false;
    this.refreshInstances();
  }

  dispose() {
    this.group.traverse(obj => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
    });
  }
}
