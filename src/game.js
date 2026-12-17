// ============================================================
// Turbo Racing v2 — core game: garage showcase scene, level
// races (30 levels, boss rivals), coin collecting, weather,
// cameras, laps/positions/stars, particles, minimap, HUD data.
// ============================================================

import * as THREE from 'three';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { buildCar, buildSilhouette } from './carModel.js';
import { buildTrack } from './trackBuilder.js';
import {
  VILLAGE, WIND, makeSkyDome, makeWaterMaterial, addPalms,
  addBananaTrees, addMangoTrees, addBamboo, addGrassTufts,
  addFlowers, addReeds, addLilyPads, makeHut, makeBoat,
  makeBridge, addLanterns, makeBirds, makeButterflies,
  makeFallingLeaves, makeClouds
} from './village.js';
import { CoinField } from './coins.js';
import { createPhysicsWorld, CarController } from './carPhysics.js';
import { AIController } from './ai.js';
import { audio } from './audio.js';
import {
  CARS, DIFFICULTIES, POSITION_COINS, BOSS_WIN_COINS, BOSS_LOSE_COINS,
  getWorld, levelTargetTime
} from './config.js';
import {
  recordBestLap, getBestLap, addCoins, addXP, recordLevelResult, getStars,
  bumpStat, setStatMax
} from './save.js';

const AI_NAMES = ['Rafi', 'Maya', 'Sumon', 'Priya', 'Arif', 'Lila', 'Omar'];
const BOSS_NAMES = { city: 'RAJA', desert: 'TUFAN', snow: 'KUASHA' };

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

export class Game {
  constructor(container) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(68, 1, 0.1, 1600);
    this.camera.position.set(0, 4, -10);

    this.hemi = new THREE.HemisphereLight(0xcfe8ff, 0x4a4238, 0.8);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff2d9, 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.left = -70;
    this.sun.shadow.camera.right = 70;
    this.sun.shadow.camera.top = 70;
    this.sun.shadow.camera.bottom = -70;
    this.sun.shadow.camera.near = 10;
    this.sun.shadow.camera.far = 320;
    this.sun.shadow.bias = -0.0006;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    this.quality = 'medium';
    this.mode = 'menu'; // menu | countdown | racing | paused | finished
    this.cameraMode = 'chase';
    this.track = null;
    this.coinField = null;
    this.weatherFx = null;
    this.physics = null;
    this.cars = [];
    this.player = null;
    this.input = null;
    this.level = null;
    this.raceMode = 'race';
    this.raceTime = 0;
    this.countdownTime = 0;
    this.lastCountdownBeep = 4;
    this.cameraShake = 0;
    this.vibrationEnabled = true;
    this.minimapBounds = null;
    this.raceConfig = null;
    this._outlineCache = {};

    // Showcase (menu / garage)
    this.showcaseGroup = null;
    this.showcaseCar = null;
    this.showcaseView = 'menu';
    this.showcaseRotY = 0.6;
    this.showcaseVel = 0;
    this._showcaseDragging = false;

    // Callbacks assigned by the UI layer.
    this.onCountdown = null;    // (3|2|1|'GO')
    this.onFinish = null;       // (results)
    this.onGameOver = null;     // ({reason})
    this.onLap = null;          // (lap, lapTime, isBest)
    this.onWrongWay = null;     // (bool)
    this.onCoinCollect = null;  // (event with screenX/screenY 0..1)

    this._initParticles();
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setQuality(quality) {
    this.quality = quality;
    const dpr = window.devicePixelRatio || 1;
    if (quality === 'low') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.sun.castShadow = false;
    } else if (quality === 'medium') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.5));
      this.renderer.shadowMap.enabled = true;
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(1024, 1024);
    } else {
      this.renderer.setPixelRatio(Math.min(dpr, 2));
      this.renderer.shadowMap.enabled = true;
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(2048, 2048);
    }
    if (this.sun.shadow.map) {
      this.sun.shadow.map.dispose();
      this.sun.shadow.map = null;
    }
    this.resize();
  }

  vibrate(style = 'light') {
    if (!this.vibrationEnabled) return;
    try {
      const map = { light: ImpactStyle.Light, medium: ImpactStyle.Medium, heavy: ImpactStyle.Heavy };
      Haptics.impact({ style: map[style] || ImpactStyle.Light }).catch(() => {});
    } catch (e) {
      if (navigator.vibrate) navigator.vibrate(style === 'heavy' ? 60 : 25);
    }
  }

  // ----------------------------------------------------------
  // World cleanup
  // ----------------------------------------------------------
  _disposeGroup(group) {
    group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m.map && m.map !== undefined) m.map.dispose();
          if (m.emissiveMap) m.emissiveMap.dispose();
          m.dispose();
        }
      }
    });
  }

  _clearWorld() {
    if (this.track) {
      this.scene.remove(this.track.group);
      this._disposeGroup(this.track.group);
      this.track = null;
    }
    if (this.coinField) {
      this.scene.remove(this.coinField.group);
      this.coinField.dispose();
      this.coinField = null;
    }
    if (this.weatherFx) {
      this.scene.remove(this.weatherFx.points);
      this.weatherFx.points.geometry.dispose();
      this.weatherFx.points.material.dispose();
      this.weatherFx = null;
    }
    for (const car of this.cars) {
      this.scene.remove(car.model.group);
      car.model.dispose();
    }
    this.cars = [];
    this.player = null;
    if (this.showcaseGroup) {
      this.scene.remove(this.showcaseGroup);
      this._disposeGroup(this.showcaseGroup);
      this.showcaseGroup = null;
      this.showcaseCar = null;
    }
    this.physics = null;
  }

  // ----------------------------------------------------------
  // Menu / garage showcase: golden-hour village riverside.
  // The car sits on a dirt patch beside the river, coconut
  // palms swaying, a hut and boat behind, birds overhead.
  // ----------------------------------------------------------
  showShowcase(carDef, customization, view = 'menu') {
    this.mode = 'menu';
    this.showcaseView = view;
    this._clearWorld();
    audio.stopEngine();
    audio.stopScreech();

    this.scene.background = new THREE.Color(0xffd9a0);
    this.scene.fog = new THREE.Fog(0xf2d8ae, 34, 130);
    this.hemi.intensity = 0.66;
    this.hemi.color.setHex(0xbfd9ee);
    this.hemi.groundColor.setHex(0x8a7a52);
    this.sun.intensity = 2.5;
    this.sun.color.setHex(0xffc98a);
    this.sun.position.set(26, 15, 10);
    this.sun.target.position.set(0, 0, 0);

    const group = new THREE.Group();
    const updaters = [];
    let seed = 1234567;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // Sky + clouds
    group.add(makeSkyDome(0x7fb2dd, 0xffd9a0,
      new THREE.Vector3(0.85, 0.32, 0.35), 0xffc98a));
    const clouds = makeClouds(7, rand, 0xffe3c2);
    group.add(clouds.group);
    updaters.push((t, dt) => clouds.update(t, dt));

    // Grass ground + dirt patch under the car + dirt road strip
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(90, 40),
      new THREE.MeshStandardMaterial({ color: 0x5d8a42, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.06;
    ground.receiveShadow = true;
    group.add(ground);
    const dirt = new THREE.Mesh(
      new THREE.CircleGeometry(5.4, 36),
      new THREE.MeshStandardMaterial({ color: 0x9a7b55, roughness: 1 }));
    dirt.rotation.x = -Math.PI / 2;
    dirt.position.y = -0.02;
    dirt.receiveShadow = true;
    group.add(dirt);
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(7.5, 90),
      new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 1 }));
    road.rotation.x = -Math.PI / 2;
    road.rotation.z = 0.5;
    road.position.set(-3.5, -0.04, 0);
    road.receiveShadow = true;
    group.add(road);

    // River behind the car with a boat and bridge
    const water = makeWaterMaterial();
    const river = new THREE.Mesh(new THREE.PlaneGeometry(180, 17), water.material);
    river.rotation.x = -Math.PI / 2;
    river.position.set(0, -0.24, -21);
    group.add(river);
    updaters.push((t) => water.update(t));
    const bank = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 3.4),
      new THREE.MeshStandardMaterial({ color: VILLAGE.sand, roughness: 1 }));
    bank.rotation.x = -Math.PI / 2;
    bank.position.set(0, -0.1, -11.6);
    bank.receiveShadow = true;
    group.add(bank);
    const boat = makeBoat(rand);
    boat.position.set(-8.5, -0.2, -20);
    boat.rotation.y = 1.25;
    group.add(boat);
    updaters.push((t) => {
      boat.position.y = -0.2 + Math.sin(t * 0.9) * 0.08;
      boat.rotation.z = Math.sin(t * 0.7) * 0.03;
    });
    const bridge = makeBridge(19);
    bridge.position.set(11, 0.05, -20);
    bridge.rotation.y = 0.12;
    group.add(bridge);

    // Palms framing the scene + trees + bamboo
    const palmSpots = [
      [-13.5, -7.5, 1.15], [14, -6.5, 1.0], [-16, 3, 0.95], [16.5, 4.5, 1.2],
      [-9.5, -13, 1.05], [10, -13.5, 0.9], [-19, -10, 1.25], [20, -9, 1.1],
      [-17, 11, 1.0], [18, 12, 0.95], [0, -34, 1.3], [-20, -30, 1.15], [21, -31, 1.2],
      [-24, -2, 1.2], [25, -1, 1.15]
    ].map(([x, z, s]) => ({ x, z, s, r: rand() * 6.28 }));
    addPalms(group, palmSpots, rand);
    addBananaTrees(group, [
      { x: -14.5, z: -3, s: 1.1, r: 1 }, { x: 14.8, z: -1, s: 1.0, r: 2 },
      { x: -16, z: 7, s: 1.2, r: 3 }, { x: 16.5, z: 8, s: 1.05, r: 4 }
    ], rand);
    addMangoTrees(group, [
      { x: -18, z: -16, s: 1.25, r: 1 }, { x: 19, z: -15, s: 1.15, r: 2 },
      { x: -22, z: 4, s: 1.35, r: 3 }, { x: 23, z: 5, s: 1.2, r: 4 }
    ], rand);
    addBamboo(group, [
      { x: -12.5, z: -10, s: 1.1, r: 0 }, { x: 13, z: -10.5, s: 1.0, r: 0 },
      { x: -19, z: 11, s: 1.2, r: 0 }, { x: 20, z: 12, s: 1.1, r: 0 }
    ], rand);

    // Huts
    const hut1 = makeHut(rand, 0xcbb59a);
    hut1.position.set(-14.5, 0, -13.5);
    hut1.rotation.y = 0.55;
    hut1.scale.setScalar(1.15);
    group.add(hut1);
    const hut2 = makeHut(rand, 0xd8c39a);
    hut2.position.set(16, 0, -14);
    hut2.rotation.y = -0.5;
    group.add(hut2);

    // Grass, flowers, reeds, lily pads
    const scatterRing = (n, rMin, rMax) => {
      const out = [];
      for (let i = 0; i < n; i++) {
        const a = rand() * Math.PI * 2;
        const r = rMin + rand() * (rMax - rMin);
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (z < -10 && z > -30) continue; // keep the river clear
        out.push({ x, z, s: 0.8 + rand() * 0.7, r: rand() * 6.28 });
      }
      return out;
    };
    addGrassTufts(group, scatterRing(130, 6.5, 34).map(p => ({ ...p, s: p.s * 0.55 })), rand);
    addFlowers(group, scatterRing(80, 6.2, 26).map(p => ({ ...p, s: p.s * 0.6 })), rand);
    const reeds = [], lilies = [];
    for (let i = 0; i < 46; i++) {
      reeds.push({ x: -34 + rand() * 68, z: -13.4 - rand() * 1.6, s: 0.8 + rand() * 0.7, r: rand() * 3 });
      if (i % 2 === 0) lilies.push({ x: -30 + rand() * 60, z: -16 - rand() * 9, s: 0.7 + rand() * 0.9, r: rand() * 3 });
    }
    addReeds(group, reeds, rand);
    addLilyPads(group, lilies, rand);

    // Lanterns by the dirt patch
    addLanterns(group, [
      { x: -5.6, z: 3.4, s: 1, r: 0 }, { x: 5.6, z: 3.4, s: 1, r: 0 },
      { x: -5.6, z: -4.2, s: 1, r: 0 }, { x: 5.6, z: -4.2, s: 1, r: 0 }
    ], true);

    // Living atmosphere
    const birds = makeBirds(7, rand, 55, 26);
    group.add(birds.group);
    updaters.push((t) => birds.update(t));
    const flies = makeButterflies(7, rand, 26);
    group.add(flies.group);
    updaters.push((t) => flies.update(t));
    const leaves = makeFallingLeaves(70, rand, 44);
    group.add(leaves.group);
    updaters.push((t, dt) => leaves.update(t, dt));

    this._showcaseUpdaters = updaters;
    this._showcaseTime = 0;
    this._orbitAngle = 0.65;
    this.scene.add(group);
    this.showcaseGroup = group;
    this._placeShowcaseCar(carDef, customization);
    this._showcaseCarId = carDef.id;
    this._showcaseSilhouette = false;
  }

  _placeShowcaseCar(carDef, customization, silhouette = false) {
    if (this.showcaseCar) {
      this.showcaseGroup.remove(this.showcaseCar.group);
      this.showcaseCar.dispose();
    }
    this.showcaseCar = silhouette
      ? buildSilhouette(carDef)
      : buildCar(carDef, customization, { underglowLight: true });
    this.showcaseCar.group.rotation.y = this.showcaseRotY;
    this.showcaseGroup.add(this.showcaseCar.group);
  }

  updateShowcaseCar(carDef, customization, silhouette = false) {
    if (!this.showcaseGroup) { this.showShowcase(carDef, customization, this.showcaseView); return; }
    if (this.showcaseCar && this._showcaseCarId === carDef.id && this._showcaseSilhouette === silhouette && !silhouette) {
      this.showcaseCar.setCustomization(customization);
    } else {
      this._placeShowcaseCar(carDef, customization, silhouette);
    }
    this._showcaseCarId = carDef.id;
    this._showcaseSilhouette = silhouette;
  }

  setShowcaseView(view) { this.showcaseView = view; }
  showcaseDragStart() { this._showcaseDragging = true; this.showcaseVel = 0; }
  showcaseDrag(dxPixels) {
    const delta = dxPixels * 0.012;
    this.showcaseRotY += delta;
    this.showcaseVel = delta;
  }
  showcaseDragEnd() { this._showcaseDragging = false; }

  _updateShowcase(dt) {
    if (!this.showcaseCar) return;
    this._showcaseTime = (this._showcaseTime || 0) + dt;
    WIND.value = this._showcaseTime;
    if (this._showcaseUpdaters) {
      for (const update of this._showcaseUpdaters) update(this._showcaseTime, dt);
    }
    if (!this._showcaseDragging) {
      this.showcaseVel *= Math.exp(-2.2 * dt);
      this.showcaseRotY += this.showcaseVel * 8 * dt;
    }
    this.showcaseCar.group.rotation.y = this.showcaseRotY;
    // Slow cinematic orbit in the menu; steadier view in garage.
    const garage = this.showcaseView === 'garage';
    if (!garage && !this._showcaseDragging) this._orbitAngle += dt * 0.07;
    const angle = garage ? 0.5 : this._orbitAngle;
    const dist = garage ? 10.4 : 10.6;
    const targetPos = new THREE.Vector3(
      Math.sin(angle) * dist, garage ? 2.2 : 2.7, Math.cos(angle) * dist);
    this.camera.position.lerp(targetPos, 1 - Math.exp(-2.6 * dt));
    // In the garage the info panel covers the right half: aim right of the
    // car so the whole car is visible on the left.
    this.camera.lookAt(garage ? 2.6 : 0, 0.8, 0);
    this.camera.fov += (56 - this.camera.fov) * (1 - Math.exp(-4 * dt));
    this.camera.updateProjectionMatrix();
  }

  // Track outline for the pre-race preview (cached per level).
  getTrackOutline(level) {
    if (this._outlineCache[level.id]) return this._outlineCache[level.id];
    const world = getWorld(level.world);
    const track = buildTrack(world, world.layouts[level.layout], {
      quality: 'low', night: level.night, reverse: level.reverse, weather: level.weather, mood: level.mood
    });
    const points = track.samples.filter((_, i) => i % 3 === 0).map(s => ({ x: s.pos.x, z: s.pos.z }));
    const outline = { points, length: track.length, coins: track.coinPlacements.length };
    this._disposeGroup(track.group);
    this._outlineCache[level.id] = outline;
    return outline;
  }

  // ----------------------------------------------------------
  // Level race setup
  // ----------------------------------------------------------
  startLevelRace(cfg) {
    // cfg: { level, mode:'race'|'timetrial', carDef, physics,
    //        customization, difficultyKey, input, vibration }
    this.raceConfig = cfg;
    this.input = cfg.input;
    this.level = cfg.level;
    this.raceMode = cfg.mode;
    this.vibrationEnabled = cfg.vibration !== false;
    this._clearWorld();

    const world = getWorld(cfg.level.world);
    const layout = world.layouts[cfg.level.layout];
    this.track = buildTrack(world, layout, {
      quality: this.quality,
      night: cfg.level.night,
      reverse: cfg.level.reverse,
      weather: cfg.level.weather,
      mood: cfg.level.mood
    });
    this.scene.add(this.track.group);
    const env = this.track.environment;
    this.scene.background = new THREE.Color(env.sky);
    this.scene.fog = new THREE.Fog(env.fog, env.fogNear, env.fogFar);
    this.sun.color.setHex(env.sunColor);
    this.sun.intensity = env.sunIntensity;
    this.hemi.intensity = env.ambientIntensity;
    this.hemi.color.setHex(env.hemiSky);
    this.hemi.groundColor.setHex(env.hemiGround);
    this._sunDir = new THREE.Vector3(...env.sunDir).normalize();
    this._computeMinimapBounds();

    this.coinField = new CoinField(this.track.coinPlacements, this.track.gemPlacements);
    this.scene.add(this.coinField.group);
    if (cfg.level.weather) this._initWeather(cfg.level.weather);

    this.physics = createPhysicsWorld(this.track);
    const diffBase = DIFFICULTIES[cfg.difficultyKey] || DIFFICULTIES.medium;
    this.difficulty = {
      aiSpeed: cfg.level.aiPace * diffBase.aiSpeed,
      aiSkill: diffBase.aiSkill,
      aiMistake: diffBase.aiMistake
    };
    this.totalLaps = cfg.level.laps;
    this.raceTime = 0;
    this.cameraMode = cfg.cameraMode || 'chase';
    this._raceStats = { distanceM: 0, drifts: 0, nitroUses: 0, wasDrifting: false, wasNitro: false };
    this._lastComboTier = 0;
    this._damage = 0; this._offTrackTime = 0; this._stuckTime = 0; this._revived = false; this._lastCrashAt = -9;
    this._timeLimit = 0; // set after track known below

    const grid = this.track.gridSlots;
    const boss = cfg.level.boss && cfg.mode === 'race';
    const playerSlot = cfg.mode === 'timetrial' ? 0 : boss ? 1 : 5;
    this.cars = [];

    const makeCar = (def, physics, customization, slot, isPlayer, name, aiSkill, lane) => {
      const model = buildCar(def, customization, {
        headlights: cfg.level.night && isPlayer,
        underglowLight: isPlayer
      });
      this.scene.add(model.group);
      const controller = new CarController(
        this.physics.world, this.physics.carMat,
        { ...def, physics }, model.dimensions, grid[slot]);
      const progress = this.track.getProgress(controller.position);
      const car = {
        def, model, controller, isPlayer, name,
        ai: isPlayer ? null : new AIController(this.track, aiSkill, lane),
        lap: 1, checkpoint: false,
        lastU: progress.u, progress,
        raceProgress: progress.u - 1,
        lapStart: 0, bestLap: null, lastLapTime: null,
        finished: false, finishTime: null,
        position: slot + 1, wrongWay: false, _input: { steer: 0, throttle: 0, brake: 0, nitro: false }
      };
      this._syncModel(car);
      return car;
    };

    this.player = makeCar(cfg.carDef, cfg.physics, cfg.customization, playerSlot, true, 'You', 0, 0);
    this.cars.push(this.player);
    this.player.controller.onCollision = (strength) => {
      audio.collision(strength);
      this.cameraShake = Math.min(0.7, strength * 0.9);
      if (strength > 0.25) this.vibrate(strength > 0.6 ? 'heavy' : 'medium');
      if (this.mode === 'racing' && strength > 0.08 && this.raceTime - this._lastCrashAt > 0.8) {
        this._lastCrashAt = this.raceTime;
        this._damage = Math.min(100, this._damage + 16 + strength * 22); // 3 hard crashes = game over
        if (this._damage >= 100) this._gameOver('crash');
      }
    };

    if (cfg.mode === 'race') {
      const lanes = [-3.4, 3.2, -1.6, 1.8, 0];
      const neonCycle = ['cyan', 'magenta', 'orange', 'green', 'purple'];
      if (boss) {
        const bossDef = CARS[Math.min(5, cfg.level.aiTier - 1)];
        const bossCar = makeCar(
          bossDef, bossDef.physics,
          { paint: 'carbon', rim: 'neon', neon: cfg.level.world === 'city' ? 'magenta' : cfg.level.world === 'desert' ? 'orange' : 'cyan', spoiler: 'gt' },
          0, false, BOSS_NAMES[cfg.level.world] || 'BOSS', 0.97, 0);
        this.cars.push(bossCar);
      } else {
        let slot = 0;
        for (let i = 0; i < 5; i++) {
          if (slot === playerSlot) slot++;
          const tier = Math.max(1, Math.min(6, cfg.level.aiTier + (i % 3) - 1));
          const def = CARS[tier - 1];
          const skill = 0.45 + (i / 4) * 0.5;
          const customization = {
            paint: 'stock', stockColor: i % 3, rim: 'stock',
            neon: cfg.level.id >= 7 ? neonCycle[i] : 'none',
            spoiler: 'stock'
          };
          this.cars.push(makeCar(def, def.physics, customization, slot, false, AI_NAMES[i], skill, lanes[i]));
          slot++;
        }
      }
    }

    this._updatePositions();
    this.mode = 'countdown';
    this.countdownTime = 3.6;
    this.lastCountdownBeep = 4;
    audio.init();
    audio.startEngine();
    audio.startMusic(cfg.level.world);
    this._snapCameraBehindPlayer();
  }

  restartRace() {
    if (!this.raceConfig) return;
    this.startLevelRace(this.raceConfig);
  }

  pause() {
    if (this.mode === 'racing' || this.mode === 'countdown') {
      this._prePauseMode = this.mode;
      this.mode = 'paused';
      audio.updateEngine(0, 0);
      audio.stopScreech();
    }
  }

  resume() {
    if (this.mode === 'paused') this.mode = this._prePauseMode || 'racing';
  }

  quitToMenu() {
    this.mode = 'menu';
    audio.stopEngine();
    audio.stopScreech();
  }

  toggleCamera() {
    this.cameraMode = this.cameraMode === 'chase' ? 'hood' : 'chase';
    if (this.cameraMode === 'chase') this._snapCameraBehindPlayer();
    return this.cameraMode;
  }

  _computeMinimapBounds() {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const s of this.track.samples) {
      minX = Math.min(minX, s.pos.x); maxX = Math.max(maxX, s.pos.x);
      minZ = Math.min(minZ, s.pos.z); maxZ = Math.max(maxZ, s.pos.z);
    }
    const pad = 14;
    this.minimapBounds = { minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad };
  }

  // ----------------------------------------------------------
  // Weather particles (rain / snow / sandstorm)
  // ----------------------------------------------------------
  _initWeather(type) {
    const count = this.quality === 'low' ? 350 : this.quality === 'medium' ? 650 : 950;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 100;
      positions[i * 3 + 1] = Math.random() * 42;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 100;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const styles = {
      rain: { color: 0xaac8ff, size: 0.16, opacity: 0.6 },
      snow: { color: 0xffffff, size: 0.3, opacity: 0.9 },
      sandstorm: { color: 0xe8b96a, size: 0.22, opacity: 0.75 }
    };
    const st = styles[type] || styles.rain;
    const mat = new THREE.PointsMaterial({
      color: st.color, size: st.size, transparent: true, opacity: st.opacity,
      depthWrite: false, sizeAttenuation: true
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.scene.add(points);
    this.weatherFx = { type, points, count };
  }

  _updateWeather(dt) {
    if (!this.weatherFx || !this.player) return;
    const { type, points, count } = this.weatherFx;
    const pos = points.geometry.attributes.position;
    const center = this.camera.position;
    const vel = type === 'rain' ? { x: -6, y: -38, z: 2 }
      : type === 'snow' ? { x: -2.5, y: -4.5, z: 1.2 }
      : { x: -26, y: -2.5, z: 7 };
    for (let i = 0; i < count; i++) {
      let x = pos.getX(i) + vel.x * dt + (type === 'snow' ? Math.sin(performance.now() / 700 + i) * dt * 2 : 0);
      let y = pos.getY(i) + vel.y * dt;
      let z = pos.getZ(i) + vel.z * dt;
      // Wrap in a box around the camera.
      if (y < 0) y += 42;
      if (x < center.x - 50) x += 100; else if (x > center.x + 50) x -= 100;
      if (z < center.z - 50) z += 100; else if (z > center.z + 50) z -= 100;
      if (y > center.y + 42) y = center.y + 2;
      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
  }

  // ----------------------------------------------------------
  // Particles: tire smoke + nitro flames (sprite pool)
  // ----------------------------------------------------------
  _initParticles() {
    const max = 420;
    this.particleMax = max;
    this.particleData = [];
    const positions = new Float32Array(max * 3);
    const colors = new Float32Array(max * 3);
    const sizes = new Float32Array(max);
    for (let i = 0; i < max; i++) {
      this.particleData.push({ life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0, size: 1, grow: 0, r: 1, g: 1, b: 1 });
      positions[i * 3 + 1] = -50;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, vertexColors: true,
      vertexShader: `
        attribute float size;
        varying vec3 vColor;
        void main() {
          vColor = color;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * (240.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec3 vColor;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          float a = smoothstep(0.5, 0.05, d) * 0.55;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vColor, a);
        }`
    });
    this.particles = new THREE.Points(geo, mat);
    this.particles.frustumCulled = false;
    this.scene.add(this.particles);
    this.particleCursor = 0;
  }

  _spawnParticle(x, y, z, vx, vy, vz, life, size, grow, r, g, b) {
    const i = this.particleCursor;
    this.particleCursor = (this.particleCursor + 1) % this.particleMax;
    const p = this.particleData[i];
    p.life = life; p.maxLife = life;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.size = size; p.grow = grow;
    p.r = r; p.g = g; p.b = b;
    this.particles.geometry.attributes.position.setXYZ(i, x, y, z);
  }

  _updateParticles(dt) {
    const pos = this.particles.geometry.attributes.position;
    const col = this.particles.geometry.attributes.color;
    const siz = this.particles.geometry.attributes.size;
    for (let i = 0; i < this.particleMax; i++) {
      const p = this.particleData[i];
      if (p.life <= 0) { siz.setX(i, 0); continue; }
      p.life -= dt;
      pos.setXYZ(i,
        pos.getX(i) + p.vx * dt,
        Math.max(0.15, pos.getY(i) + p.vy * dt),
        pos.getZ(i) + p.vz * dt);
      p.size += p.grow * dt;
      const fade = Math.max(0, p.life / p.maxLife);
      siz.setX(i, p.size * (0.4 + fade * 0.6));
      col.setXYZ(i, p.r, p.g, p.b);
      if (p.life <= 0) pos.setY(i, -50);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    siz.needsUpdate = true;
  }

  _emitCarParticles(car, dt) {
    const ctrl = car.controller;
    const heading = ctrl.heading;
    const fx = Math.sin(heading), fz = Math.cos(heading);
    const rx = fz, rz = -fx;
    const pos = ctrl.position;
    const qualityScale = this.quality === 'low' ? 0.4 : this.quality === 'medium' ? 0.75 : 1;

    if (ctrl.drifting && Math.random() < qualityScale) {
      for (const side of [-1, 1]) {
        this._spawnParticle(
          pos.x - fx * 1.5 + rx * side * 0.85, 0.35,
          pos.z - fz * 1.5 + rz * side * 0.85,
          -fx * 2 + (Math.random() - 0.5) * 1.6,
          1.1 + Math.random() * 1.2,
          -fz * 2 + (Math.random() - 0.5) * 1.6,
          0.75 + Math.random() * 0.5,
          1.5 + Math.random(), 3.2,
          0.82, 0.82, 0.85
        );
      }
    }
    // Exhaust puffs from the old engine + dust kicked up on dirt
    const speedAbs = Math.abs(ctrl.speed);
    if (car._input.throttle > 0 && Math.random() < 0.55 * qualityScale + 0.15) {
      this._spawnParticle(
        pos.x - fx * 2.55 + rx * 0.5, 0.32,
        pos.z - fz * 2.55 + rz * 0.5,
        -fx * 3.2 + (Math.random() - 0.5), 0.9 + Math.random() * 0.7,
        -fz * 3.2 + (Math.random() - 0.5),
        0.55 + Math.random() * 0.4,
        0.5 + Math.random() * 0.4, 2.6,
        0.62, 0.6, 0.58
      );
    }
    if (speedAbs > 9 && Math.random() < qualityScale * 0.8) {
      const side = Math.random() < 0.5 ? -1 : 1;
      this._spawnParticle(
        pos.x - fx * 1.7 + rx * side * 0.85, 0.3,
        pos.z - fz * 1.7 + rz * side * 0.85,
        -fx * 2.4 + (Math.random() - 0.5) * 1.4, 0.8 + Math.random(),
        -fz * 2.4 + (Math.random() - 0.5) * 1.4,
        0.8 + Math.random() * 0.5,
        1.1 + Math.random() * 0.8, 2.8,
        0.78, 0.66, 0.47
      );
    }
    if (ctrl.nitroActive) {
      for (const side of [-0.42, 0.42]) {
        this._spawnParticle(
          pos.x - fx * 2.45 + rx * side, 0.42,
          pos.z - fz * 2.45 + rz * side,
          -fx * (14 + Math.random() * 8), 0.4, -fz * (14 + Math.random() * 8),
          0.22 + Math.random() * 0.12,
          1.1 + Math.random() * 0.7, -2.4,
          1.0, 0.55, 0.18
        );
      }
    }
  }

  // ----------------------------------------------------------
  // Per-frame update
  // ----------------------------------------------------------
  update(dt) {
    dt = Math.min(dt, 0.05);
    if (this.mode === 'menu') {
      this._updateShowcase(dt);
    } else if (['countdown','racing','finished','gameover'].includes(this.mode)) {
      this._updateRace(dt);
    }
    this._updateParticles(dt);
    this.renderer.render(this.scene, this.camera);
  }

  _syncModel(car) {
    const body = car.controller.body;
    car.model.group.position.set(body.position.x, body.position.y - 0.4, body.position.z);
    car.model.group.quaternion.set(
      body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
  }

  _snapCameraBehindPlayer() {
    if (!this.player) return;
    const pos = this.player.controller.position;
    const heading = this.player.controller.heading;
    this._camHeading = heading;
    this.camera.position.set(
      pos.x - Math.sin(heading) * 8.8, 3.7,
      pos.z - Math.cos(heading) * 8.8
    );
    this.camera.lookAt(pos.x, 1, pos.z);
    this.camera.fov = 66;
    this.camera.updateProjectionMatrix();
  }

  _updateRace(dt) {
    const locked = this.mode === 'countdown';
    const finished = this.mode === 'finished' || this.mode === 'gameover';

    if (locked) {
      this.countdownTime -= dt;
      const shown = Math.ceil(this.countdownTime);
      if (shown !== this.lastCountdownBeep && shown >= 1 && shown <= 3) {
        this.lastCountdownBeep = shown;
        audio.countdownBeep(false);
        if (this.onCountdown) this.onCountdown(shown);
      }
      if (this.countdownTime <= 0) {
        this.mode = 'racing';
        this.raceTime = 0;
        for (const car of this.cars) car.lapStart = 0;
        audio.countdownBeep(true);
        if (this.onCountdown) this.onCountdown('GO');
      }
    } else if (!finished) {
      this.raceTime += dt;
    }

    // --- Inputs ---
    const playerInput = finished
      ? { steer: 0, throttle: 0.55, brake: 0, nitro: false } // victory cruise
      : this.input ? this.input.update(dt) : { steer: 0, throttle: 0, brake: 0, nitro: false };
    this.player._input = playerInput;

    const playerProgressMeters = this.player.raceProgress * this.track.length;
    for (const car of this.cars) {
      if (car.isPlayer) continue;
      if (car.finished || finished) {
        car._input = { steer: 0, throttle: 0, brake: 0.4, nitro: false };
      } else {
        const gap = (car.raceProgress * this.track.length) - playerProgressMeters;
        car._input = car.ai.update(car, this.cars, this.difficulty, gap, dt);
      }
    }

    // --- Physics substeps (fixed 60 Hz) ---
    const steps = Math.max(1, Math.round(dt / (1 / 60)));
    const subDt = dt / steps;
    for (let s = 0; s < steps; s++) {
      for (const car of this.cars) car.controller.update(car._input, subDt, locked);
      this.physics.world.step(subDt);
    }

    // --- Road edge barrier clamp: car can never leave the road ---
    if (!finished) this._clampToRoad();
    // --- Sync visuals, progress, laps ---
    for (const car of this.cars) {
      this._syncModel(car);
      car.model.updateWheels(car.controller.speed, car._input.steer, dt);
      car.model.setBraking(car._input.brake > 0);
      this._emitCarParticles(car, dt);
      if (!finished) this._updateCarProgress(car);
    }
    this._updatePositions();

    // --- Coins ---
    if (this.coinField) {
      const pp = this.player.controller.position;
      this.coinField.update(dt, locked || finished ? null : pp, (event) => {
        if (event.type === 'gem') {
          audio.gem();
          this.vibrate('medium');
        } else {
          audio.coin(this.coinField.comboTier);
          const tier = this.coinField.comboTier;
          if (tier > this._lastComboTier) {
            this._lastComboTier = tier;
            this.vibrate('light');
          }
        }
        if (this.onCoinCollect) {
          const v = new THREE.Vector3(event.x, event.y, event.z).project(this.camera);
          this.onCoinCollect({
            ...event,
            screenX: (v.x * 0.5 + 0.5),
            screenY: (-v.y * 0.5 + 0.5)
          });
        }
      });
      if (this.coinField.comboCount === 0) this._lastComboTier = 0;
    }
    this._updateWeather(dt);
    if (this.track.updateEnvironment) this.track.updateEnvironment(dt);

    // --- Player stats + audio ---
    const pCtrl = this.player.controller;
    if (!locked && !finished) {
      this._raceStats.distanceM += Math.abs(pCtrl.speed) * dt;
      if (pCtrl.drifting && !this._raceStats.wasDrifting) this._raceStats.drifts++;
      this._raceStats.wasDrifting = pCtrl.drifting;
      if (pCtrl.nitroActive && !this._raceStats.wasNitro) this._raceStats.nitroUses++;
      this._raceStats.wasNitro = pCtrl.nitroActive;
    }
    const rpm = Math.min(1, Math.abs(pCtrl.speed) / pCtrl.def.physics.topSpeed);
    audio.updateEngine(locked ? 0.12 + playerInput.throttle * 0.25 : rpm, playerInput.throttle);
    audio.updateScreech(pCtrl.driftAmount);
    if (pCtrl.nitroActive && !this._wasNitro) audio.nitro();
    this._wasNitro = pCtrl.nitroActive;

    // Wrong-way detection.
    const heading = pCtrl.heading;
    const tangent = this.player.progress.sample.tangent;
    const facing = Math.sin(heading) * tangent.x + Math.cos(heading) * tangent.z;
    const wrongWay = facing < -0.35 && Math.abs(pCtrl.speed) > 4 && !locked && !finished;
    if (wrongWay !== this.player.wrongWay) {
      this.player.wrongWay = wrongWay;
      if (this.onWrongWay) this.onWrongWay(wrongWay);
    }

    if (this.mode === 'racing') this._checkGameOver(dt, pCtrl);
    this._updateCamera(dt);
    const pp = pCtrl.position;
    const sd = this._sunDir || new THREE.Vector3(0.5, 1, 0.3);
    this.sun.position.set(pp.x + sd.x * 130, Math.max(28, sd.y * 130), pp.z + sd.z * 130);
    this.sun.target.position.set(pp.x, 0, pp.z);
  }

  _clampToRoad() {
    const ctrl = this.player.controller, body = ctrl.body;
    const prog = this.track.getProgress(body.position);
    const limit = this.track.halfWidth - 0.9;
    if (Math.abs(prog.lateral) <= limit) return;
    const side = Math.sign(prog.lateral), n = prog.sample.normal;
    const excess = Math.abs(prog.lateral) - limit;
    body.position.x -= n.x * side * excess;
    body.position.z -= n.z * side * excess;
    const outward = body.velocity.x * n.x * side + body.velocity.z * n.z * side;
    if (outward > 0) { body.velocity.x -= n.x * side * outward; body.velocity.z -= n.z * side * outward; }
    // Hitting the barrier at speed = crash damage (scraping counts too)
    if (this.mode === 'racing' && Math.abs(ctrl.speed) > 7 && this.raceTime - this._lastCrashAt > 0.8) {
      this._lastCrashAt = this.raceTime;
      const hit = Math.min(1, Math.abs(ctrl.speed) / 28);
      this._damage = Math.min(100, this._damage + 14 + hit * 20);
      this.cameraShake = Math.min(0.7, 0.3 + hit * 0.4);
      audio.collision(0.4 + hit * 0.6); this.vibrate('medium');
      if (this._damage >= 100) this._gameOver('crash');
    }
  }
  _checkGameOver(dt, pCtrl) {
    if (!this._timeLimit) {
      const target = (this.track.length * this.totalLaps) / 18; // generous avg
      this._timeLimit = target * 1.9 + 90;
    }
    if (this.raceTime > this._timeLimit) return this._gameOver('timeout');
    const lateral = Math.abs(this.player.progress ? this.player.progress.lateral : 0);
    if (lateral > this.track.halfWidth + 3.5) {
      this._offTrackTime += dt;
      if (this._offTrackTime > 4) return this._gameOver('offtrack');
    } else this._offTrackTime = 0;
    if (this.raceTime > 12 && Math.abs(pCtrl.speed) < 0.8) {
      this._stuckTime += dt;
      if (this._stuckTime > 15) return this._gameOver('stuck');
    } else this._stuckTime = 0;
  }
  _gameOver(reason) {
    if (this.mode !== 'racing') return;
    this.mode = 'gameover';
    audio.stopScreech(); audio.updateEngine(0, 0);
    this.vibrate('heavy');
    if (this.onGameOver) this.onGameOver({ reason, canRevive: !this._revived, damage: Math.round(this._damage) });
  }
  revive() {
    if (this.mode !== 'gameover' || this._revived) return false;
    this._revived = true;
    this._damage = 0; this._offTrackTime = 0; this._stuckTime = 0;
    this._timeLimit += 120;
    const u = this.player.progress ? this.player.progress.u : 0;
    const pt = this.track.pointAt(u, 0);
    this.player.controller.resetTo({ position: pt.position, heading: pt.heading });
    this._syncModel(this.player);
    this._snapCameraBehindPlayer();
    this.mode = 'racing';
    return true;
  }

  _updateCarProgress(car) {
    const progress = this.track.getProgress(car.controller.position);
    car.progress = progress;
    const u = progress.u;

    if (this.mode === 'racing' && !car.finished) {
      if (u > 0.42 && u < 0.62) car.checkpoint = true;
      if (car.lastU > 0.9 && u < 0.1 && car.checkpoint) {
        car.checkpoint = false;
        const lapTime = this.raceTime - car.lapStart;
        car.lapStart = this.raceTime;
        car.lastLapTime = lapTime;
        const isBest = car.bestLap === null || lapTime < car.bestLap;
        if (isBest) car.bestLap = lapTime;
        car.lap++;
        if (car.isPlayer) {
          const newRecord = recordBestLap(this.level.id, lapTime);
          if (this.coinField && car.lap <= this.totalLaps) this.coinField.resetLap();
          if (this.onLap) this.onLap(car.lap, lapTime, newRecord);
        }
        if (car.lap > this.totalLaps) {
          car.finished = true;
          car.finishTime = this.raceTime;
          if (car.isPlayer) this._finishRace();
        }
      }
      if (car.lastU < 0.1 && u > 0.9) car.checkpoint = false;
    }
    car.lastU = u;
    car.raceProgress = (car.lap - 1) + u;
    if (car.finished) car.raceProgress = this.totalLaps + 1;
  }

  _updatePositions() {
    const sorted = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.raceProgress - a.raceProgress;
    });
    sorted.forEach((car, i) => { car.position = i + 1; });
    this.standings = sorted;
  }

  _finishRace() {
    this.mode = 'finished';
    audio.stopScreech();
    const level = this.level;
    const position = this.player.position;
    const totalTime = this.player.finishTime || this.raceTime;
    const cf = this.coinField;
    const collectedValue = cf ? cf.coinValueEarned : 0;
    const collectedItems = cf ? cf.collectedCoins : 0;
    const gems = cf ? cf.collectedGems : 0;
    const coinPct = cf && cf.totalCoins > 0
      ? collectedItems / (cf.totalCoins * this.totalLaps)
      : 0;
    const targetTime = levelTargetTime(level, this.track.length);

    let positionCoins = 0;
    let stars = null;
    let xp = 0;
    let levelRecord = null;

    if (this.raceMode === 'race') {
      positionCoins = level.boss
        ? (position === 1 ? BOSS_WIN_COINS : BOSS_LOSE_COINS)
        : Math.round((POSITION_COINS[position - 1] || 50) * level.rewardScale);
      const goals = [
        {
          label: level.boss ? 'Beat the boss' : `Finish top ${level.starGoals.position}`,
          done: position <= level.starGoals.position
        },
        {
          label: `Collect ${Math.round(level.starGoals.coinPct * 100)}% of coins`,
          done: coinPct >= level.starGoals.coinPct
        },
        {
          label: `Finish under ${formatTime(targetTime)}`,
          done: totalTime <= targetTime
        }
      ];
      stars = { earned: goals.filter(g => g.done).length, goals };
      const posBonus = [60, 40, 25, 10, 10, 10][position - 1] || 10;
      xp = 40 + level.id * 4 + posBonus + stars.earned * 20 + (level.boss && position === 1 ? 80 : 0);
      levelRecord = recordLevelResult(level.id, stars.earned, totalTime);
      bumpStat('racesFinished');
      if (position === 1) bumpStat('racesWon');
      if (level.boss && position === 1) bumpStat('bossWins');
    } else {
      positionCoins = Math.round(120 * level.rewardScale);
      xp = 30 + this.totalLaps * 10;
      // Completing all time-trial laps also unlocks the next level.
      if (this.player.lap > this.totalLaps) {
        levelRecord = recordLevelResult(level.id, getStars(level.id), totalTime, true);
      }
    }

    const totalCoins = positionCoins + collectedValue;
    addCoins(totalCoins);
    const levelUps = addXP(xp);
    bumpStat('coinsCollected', collectedItems);
    bumpStat('gemsCollected', gems);
    bumpStat('distanceKm', this._raceStats.distanceM / 1000);
    bumpStat('drifts', this._raceStats.drifts);
    bumpStat('nitroUses', this._raceStats.nitroUses);
    if (cf) setStatMax('bestComboTier', cf.bestComboTier);

    const results = {
      level, mode: this.raceMode,
      position, totalCars: this.cars.length,
      totalTime,
      bestLap: this.player.bestLap,
      trackBestLap: getBestLap(level.id),
      stars,
      coins: { position: positionCoins, collected: collectedValue, gems, total: totalCoins },
      coinPct, targetTime,
      xp, levelUps,
      unlockedNext: levelRecord ? levelRecord.unlockedNext : false,
      standings: this.standings.map(c => ({
        name: c.name, isPlayer: c.isPlayer,
        finished: c.finished, time: c.finishTime
      }))
    };
    if (this.onFinish) this.onFinish(results);
  }

  finishTimeTrial() {
    if (this.raceMode !== 'timetrial' || this.mode === 'finished') return;
    this.player.finished = true;
    this.player.finishTime = this.raceTime;
    this._finishRace();
  }

  _updateCamera(dt) {
    const ctrl = this.player.controller;
    const pos = ctrl.position;
    const heading = ctrl.heading;
    const fx = Math.sin(heading), fz = Math.cos(heading);
    const speed = Math.abs(ctrl.speed);
    let targetFov;

    if (this.cameraMode === 'hood') {
      this.camera.position.set(pos.x + fx * 0.6, 1.18, pos.z + fz * 0.6);
      this.camera.lookAt(pos.x + fx * 30, 1.05, pos.z + fz * 30);
      targetFov = 72 + Math.min(12, speed * 0.2) + (ctrl.nitroActive ? 7 : 0);
    } else {
      // Chase camera: rigid offset behind the car with a smoothed
      // heading, so the car always stays in the same place on
      // screen (no positional lag when accelerating) while the
      // view still swings gently through corners.
      if (this._camHeading === undefined) this._camHeading = heading;
      let diff = heading - this._camHeading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this._camHeading += diff * (1 - Math.exp(-5.5 * dt));
      const cfx = Math.sin(this._camHeading), cfz = Math.cos(this._camHeading);
      const dist = 8.8 + Math.min(2.2, speed * 0.03);
      const height = 3.7 + Math.min(0.7, speed * 0.008);
      this.camera.position.set(pos.x - cfx * dist, height, pos.z - cfz * dist);
      if (this.cameraShake > 0.01) {
        this.camera.position.x += (Math.random() - 0.5) * this.cameraShake;
        this.camera.position.y += (Math.random() - 0.5) * this.cameraShake * 0.6;
        this.cameraShake *= Math.exp(-7 * dt);
      }
      this.camera.lookAt(pos.x + cfx * 6.5, 1.05, pos.z + cfz * 6.5);
      targetFov = 66 + Math.min(10, speed * 0.16) + (ctrl.nitroActive ? 6 : 0);
    }
    this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-5 * dt));
    this.camera.updateProjectionMatrix();
  }

  getHudState() {
    if (!this.player) return null;
    const ctrl = this.player.controller;
    const nitroCap = ctrl.def.physics.nitroCapacity || 100;
    const speedKmh = Math.round(Math.abs(ctrl.speed) * 3.6);
    return {
      speedKmh,
      speedFactor: Math.max(0, Math.min(1, (speedKmh - 130) / 130)) + (ctrl.nitroActive ? 0.35 : 0),
      lap: Math.min(this.player.lap, this.totalLaps),
      totalLaps: this.totalLaps,
      position: this.player.position,
      totalCars: this.cars.length,
      raceTime: this.raceTime,
      lapTime: this.mode === 'racing' ? this.raceTime - this.player.lapStart : 0,
      bestLap: this.player.bestLap,
      trackBestLap: this.level ? getBestLap(this.level.id) : null,
      nitro: ctrl.nitroAmount,
      nitroFraction: Math.max(0, Math.min(1, ctrl.nitroAmount / nitroCap)),
      nitroActive: ctrl.nitroActive,
      mode: this.raceMode,
      boss: !!(this.level && this.level.boss && this.raceMode === 'race'),
      coinsCollected: this.coinField ? this.coinField.collectedCoins : 0,
      coinValue: this.coinField ? this.coinField.coinValueEarned : 0,
      gemsCollected: this.coinField ? this.coinField.collectedGems : 0,
      comboCount: this.coinField ? this.coinField.comboCount : 0,
      comboMultiplier: this.coinField ? this.coinField.multiplier : 1,
      damage: Math.round(this._damage || 0),
      comboFraction: this.coinField ? Math.max(0, this.coinField.comboTimer / 1.0) : 0
    };
  }

  drawMinimap(ctx, width, height) {
    if (!this.track || !this.minimapBounds) return;
    const b = this.minimapBounds;
    const scale = Math.min(width / (b.maxX - b.minX), height / (b.maxZ - b.minZ));
    const offsetX = (width - (b.maxX - b.minX) * scale) / 2;
    const offsetZ = (height - (b.maxZ - b.minZ) * scale) / 2;
    const toX = (x) => offsetX + (x - b.minX) * scale;
    const toY = (z) => offsetZ + (z - b.minZ) * scale;

    ctx.clearRect(0, 0, width, height);
    ctx.beginPath();
    const samples = this.track.samples;
    for (let i = 0; i <= samples.length; i += 3) {
      const s = samples[i % samples.length];
      const x = toX(s.pos.x), y = toY(s.pos.z);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(0,229,255,0.9)';
    ctx.lineWidth = Math.max(3, this.track.halfWidth * 2 * scale * 0.55);
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.strokeStyle = 'rgba(10,14,28,0.92)';
    ctx.lineWidth = Math.max(1.5, this.track.halfWidth * 2 * scale * 0.34);
    ctx.stroke();

    const start = samples[0].pos;
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath();
    ctx.arc(toX(start.x), toY(start.z), 3.4, 0, Math.PI * 2);
    ctx.fill();

    for (const car of this.cars) {
      const p = car.controller.position;
      ctx.beginPath();
      ctx.arc(toX(p.x), toY(p.z), car.isPlayer ? 5 : 3.6, 0, Math.PI * 2);
      ctx.fillStyle = car.isPlayer ? '#ffd60a' : '#ff2e63';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }
}
