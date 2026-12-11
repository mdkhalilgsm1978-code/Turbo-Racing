// ============================================================
// Turbo Racing — core game: scene, cameras, race logic,
// laps/positions, particles, minimap and HUD data.
// ============================================================

import * as THREE from 'three';
import { buildCar } from './carModel.js';
import { buildTrack } from './trackBuilder.js';
import { createPhysicsWorld, CarController } from './carPhysics.js';
import { AIController } from './ai.js';
import { audio } from './audio.js';
import { CARS, DIFFICULTIES, RACE_LAPS, AI_COUNT, COIN_REWARDS } from './config.js';
import { recordBestLap, getBestLap } from './save.js';

const AI_NAMES = ['Rex', 'Maya', 'Kaito', 'Zara', 'Leo', 'Nina', 'Omar'];
const AI_COLORS = [0, 1, 2, 0, 1, 2, 0];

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
    this.cameraMode = 'chase'; // chase | hood
    this.track = null;
    this.trackDef = null;
    this.physics = null;
    this.cars = [];
    this.player = null;
    this.input = null;
    this.raceTime = 0;
    this.countdownTime = 0;
    this.lastCountdownBeep = 4;
    this.cameraShake = 0;
    this.showcaseCar = null;
    this.showcaseAngle = 0;
    this.minimapBounds = null;
    this.raceConfig = null;

    // Callbacks assigned by the UI layer.
    this.onCountdown = null;   // (value: 3|2|1|'GO') => void
    this.onFinish = null;      // (results) => void
    this.onLap = null;         // (lap, lapTime, isBest) => void
    this.onWrongWay = null;    // (bool) => void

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

  // ----------------------------------------------------------
  // Scene setup shared by menu showcase and races.
  // ----------------------------------------------------------
  _loadTrackScene(trackDef) {
    // Clear previous track/cars.
    if (this.track) {
      this.scene.remove(this.track.group);
      this._disposeGroup(this.track.group);
      this.track = null;
    }
    for (const car of this.cars) {
      this.scene.remove(car.model.group);
      this._disposeGroup(car.model.group);
    }
    this.cars = [];
    this.player = null;
    if (this.showcaseCar) {
      this.scene.remove(this.showcaseCar.group);
      this._disposeGroup(this.showcaseCar.group);
      this.showcaseCar = null;
    }

    this.trackDef = trackDef;
    this.scene.background = new THREE.Color(trackDef.sky);
    this.scene.fog = new THREE.Fog(trackDef.fog, trackDef.fogNear, trackDef.fogFar);
    this.sun.color.setHex(trackDef.sunColor);
    this.sun.intensity = trackDef.sunIntensity;
    this.hemi.intensity = trackDef.ambientIntensity;

    this.track = buildTrack(trackDef, this.quality);
    this.scene.add(this.track.group);
    this._computeMinimapBounds();
  }

  _disposeGroup(group) {
    group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m.map) m.map.dispose();
          m.dispose();
        }
      }
    });
  }

  _computeMinimapBounds() {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const s of this.track.samples) {
      minX = Math.min(minX, s.pos.x); maxX = Math.max(maxX, s.pos.x);
      minZ = Math.min(minZ, s.pos.z); maxZ = Math.max(maxZ, s.pos.z);
    }
    const pad = 14;
    this.minimapBounds = {
      minX: minX - pad, maxX: maxX + pad,
      minZ: minZ - pad, maxZ: maxZ + pad
    };
  }

  // Menu background: selected car slowly rotating at the start line.
  showShowcase(carDef, colorIndex, trackDef) {
    this.mode = 'menu';
    this._loadTrackScene(trackDef);
    this.showcaseCar = buildCar(carDef, colorIndex);
    const start = this.track.pointAt(0.004, 0);
    this.showcaseCar.group.position.set(start.position.x, 0, start.position.z);
    this.scene.add(this.showcaseCar.group);
    this.showcaseCenter = start.position.clone();
    audio.stopEngine();
  }

  updateShowcaseCar(carDef, colorIndex) {
    if (!this.showcaseCar) return;
    const pos = this.showcaseCar.group.position.clone();
    const rot = this.showcaseCar.group.rotation.y;
    this.scene.remove(this.showcaseCar.group);
    this._disposeGroup(this.showcaseCar.group);
    this.showcaseCar = buildCar(carDef, colorIndex);
    this.showcaseCar.group.position.copy(pos);
    this.showcaseCar.group.rotation.y = rot;
    this.scene.add(this.showcaseCar.group);
  }

  // ----------------------------------------------------------
  // Race setup
  // ----------------------------------------------------------
  startRace({ carDef, colorIndex, trackDef, mode, difficulty, input }) {
    this.raceConfig = { carDef, colorIndex, trackDef, mode, difficulty };
    this.input = input;
    this._loadTrackScene(trackDef);
    this.physics = createPhysicsWorld(this.track);
    this.raceMode = mode; // 'race' | 'timetrial'
    this.difficulty = DIFFICULTIES[difficulty] || DIFFICULTIES.medium;
    this.totalLaps = RACE_LAPS;
    this.raceTime = 0;
    this.cameraMode = 'chase';

    const grid = this.track.gridSlots;
    // Player starts at the back of the grid in race mode (slot 5),
    // pole position in time trial.
    const playerSlot = mode === 'race' ? 5 : 0;
    this.cars = [];

    const makeCar = (def, colorIdx, slot, isPlayer, name, aiSkill, lane) => {
      const model = buildCar(def, colorIdx);
      this.scene.add(model.group);
      const controller = new CarController(
        this.physics.world, this.physics.carMat, def, model.dimensions, grid[slot]);
      const car = {
        def, model, controller, isPlayer, name,
        ai: isPlayer ? null : new AIController(this.track, aiSkill, lane),
        lap: 1,
        checkpoint: false,
        lastU: this.track.getProgress(controller.position).u,
        progress: this.track.getProgress(controller.position),
        raceProgress: 0,
        lapStart: 0,
        bestLap: null,
        lastLapTime: null,
        finished: false,
        finishTime: null,
        position: slot + 1,
        wrongWay: false
      };
      car.raceProgress = car.progress.u - 1; // behind start line = negative
      this._syncModel(car);
      return car;
    };

    this.player = makeCar(carDef, colorIndex, playerSlot, true, 'You', 0, 0);
    this.cars.push(this.player);
    this.player.controller.onCollision = (strength) => {
      audio.collision(strength);
      this.cameraShake = Math.min(0.7, strength * 0.9);
    };

    if (mode === 'race') {
      const lanes = [-3.4, 3.2, -1.6, 1.8, 0];
      let slot = 0;
      for (let i = 0; i < AI_COUNT; i++) {
        if (slot === playerSlot) slot++;
        const def = CARS[i % CARS.length];
        const skill = 0.45 + (i / (AI_COUNT - 1)) * 0.5; // spread of talent
        const aiCar = makeCar(
          def, AI_COLORS[i], slot, false, AI_NAMES[i], skill, lanes[i]);
        this.cars.push(aiCar);
        slot++;
      }
    }

    this._updatePositions();
    this.mode = 'countdown';
    this.countdownTime = 3.6;
    this.lastCountdownBeep = 4;
    audio.init();
    audio.startEngine();
    this._snapCameraBehindPlayer();
  }

  restartRace() {
    if (!this.raceConfig) return;
    const cfg = this.raceConfig;
    this.startRace({ ...cfg, input: this.input });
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
    if (this.mode === 'paused') {
      this.mode = this._prePauseMode || 'racing';
    }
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
      this.particleData.push({
        life: 0, maxLife: 1,
        vx: 0, vy: 0, vz: 0,
        size: 1, grow: 0,
        r: 1, g: 1, b: 1, alpha: 0
      });
      positions[i * 3 + 1] = -50;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexColors: true,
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
    const pos = this.particles.geometry.attributes.position;
    pos.setXYZ(i, x, y, z);
  }

  _updateParticles(dt) {
    const pos = this.particles.geometry.attributes.position;
    const col = this.particles.geometry.attributes.color;
    const siz = this.particles.geometry.attributes.size;
    for (let i = 0; i < this.particleMax; i++) {
      const p = this.particleData[i];
      if (p.life <= 0) { siz.setX(i, 0); continue; }
      p.life -= dt;
      const x = pos.getX(i) + p.vx * dt;
      const y = pos.getY(i) + p.vy * dt;
      const z = pos.getZ(i) + p.vz * dt;
      pos.setXYZ(i, x, Math.max(0.15, y), z);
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

    // Tire smoke while drifting or launching hard.
    if ((ctrl.drifting || (Math.abs(ctrl.speed) < 9 && car._input && car._input.throttle > 0 && car._input.brake > 0)) &&
        Math.random() < qualityScale) {
      for (const side of [-1, 1]) {
        const wx = pos.x - fx * 1.5 + rx * side * 0.85;
        const wz = pos.z - fz * 1.5 + rz * side * 0.85;
        this._spawnParticle(
          wx, 0.35, wz,
          -fx * 2 + (Math.random() - 0.5) * 1.6,
          1.1 + Math.random() * 1.2,
          -fz * 2 + (Math.random() - 0.5) * 1.6,
          0.75 + Math.random() * 0.5,
          1.5 + Math.random(), 3.2,
          0.82, 0.82, 0.85
        );
      }
    }
    // Nitro flames from the exhausts.
    if (ctrl.nitroActive) {
      for (const side of [-0.42, 0.42]) {
        const ex = pos.x - fx * 2.45 + rx * side;
        const ez = pos.z - fz * 2.45 + rz * side;
        this._spawnParticle(
          ex, 0.42, ez,
          -fx * (14 + Math.random() * 8), 0.4, -fz * (14 + Math.random() * 8),
          0.22 + Math.random() * 0.12,
          1.1 + Math.random() * 0.7, -2.4,
          0.25, 0.65, 1.0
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
    } else if (this.mode === 'countdown' || this.mode === 'racing') {
      this._updateRace(dt);
    }
    this._updateParticles(dt);
    this.renderer.render(this.scene, this.camera);
  }

  _updateShowcase(dt) {
    if (!this.showcaseCar || !this.showcaseCenter) return;
    this.showcaseAngle += dt * 0.45;
    const c = this.showcaseCenter;
    const radius = 9.5;
    this.camera.position.set(
      c.x + Math.sin(this.showcaseAngle) * radius,
      3.1,
      c.z + Math.cos(this.showcaseAngle) * radius
    );
    this.camera.lookAt(c.x, 0.8, c.z);
    this.showcaseCar.group.rotation.y += dt * 0.25;
    this.sun.position.set(c.x + 60, 90, c.z + 40);
    this.sun.target.position.copy(c);
  }

  _syncModel(car) {
    const body = car.controller.body;
    car.model.group.position.set(
      body.position.x, body.position.y - 0.4, body.position.z);
    car.model.group.quaternion.set(
      body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
  }

  _snapCameraBehindPlayer() {
    if (!this.player) return;
    const pos = this.player.controller.position;
    const heading = this.player.controller.heading;
    this.camera.position.set(
      pos.x - Math.sin(heading) * 9.5,
      3.6,
      pos.z - Math.cos(heading) * 9.5
    );
    this.camera.lookAt(pos.x, 1, pos.z);
  }

  _updateRace(dt) {
    const locked = this.mode === 'countdown';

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
    } else {
      this.raceTime += dt;
    }

    // --- Inputs ---
    const playerInput = this.input ? this.input.update(dt) : { steer: 0, throttle: 0, brake: 0, nitro: false };
    this.player._input = playerInput;

    const playerProgressMeters = this.player.raceProgress * this.track.length;
    for (const car of this.cars) {
      if (car.finished && !car.isPlayer) {
        // Finished AI cruises slowly to a stop off the racing line.
        car._input = { steer: 0, throttle: 0, brake: 0.4, nitro: false };
      } else if (!car.isPlayer) {
        const gap = (car.raceProgress * this.track.length) - playerProgressMeters;
        car._input = car.ai.update(car, this.cars, this.difficulty, gap, dt);
      }
    }

    // --- Physics substeps (fixed 60 Hz) ---
    const steps = Math.max(1, Math.round(dt / (1 / 60)));
    const subDt = dt / steps;
    for (let s = 0; s < steps; s++) {
      for (const car of this.cars) {
        car.controller.update(car._input, subDt, locked);
      }
      this.physics.world.step(subDt);
    }

    // --- Sync visuals, progress, laps ---
    for (const car of this.cars) {
      this._syncModel(car);
      car.model.updateWheels(car.controller.speed, car._input.steer, dt);
      car.model.setBraking(car._input.brake > 0);
      this._emitCarParticles(car, dt);
      this._updateCarProgress(car);
    }
    this._updatePositions();

    // --- Player audio ---
    const pCtrl = this.player.controller;
    const rpm = Math.min(1, Math.abs(pCtrl.speed) / pCtrl.def.physics.topSpeed);
    audio.updateEngine(locked ? 0.12 + playerInput.throttle * 0.25 : rpm, playerInput.throttle);
    audio.updateScreech(pCtrl.driftAmount);
    if (pCtrl.nitroActive && !this._wasNitro) audio.nitro();
    this._wasNitro = pCtrl.nitroActive;

    // Wrong-way detection for the player.
    const heading = pCtrl.heading;
    const tangent = this.player.progress.sample.tangent;
    const facing = Math.sin(heading) * tangent.x + Math.cos(heading) * tangent.z;
    const wrongWay = facing < -0.35 && Math.abs(pCtrl.speed) > 4 && !locked;
    if (wrongWay !== this.player.wrongWay) {
      this.player.wrongWay = wrongWay;
      if (this.onWrongWay) this.onWrongWay(wrongWay);
    }

    this._updateCamera(dt);

    // Sun shadow follows the player.
    const pp = pCtrl.position;
    this.sun.position.set(pp.x + 70, 110, pp.z + 45);
    this.sun.target.position.set(pp.x, 0, pp.z);
  }

  _updateCarProgress(car) {
    const progress = this.track.getProgress(car.controller.position);
    car.progress = progress;
    const u = progress.u;

    if (this.mode === 'racing' && !car.finished) {
      // Mid-track checkpoint prevents start-line cheating.
      if (u > 0.42 && u < 0.62) car.checkpoint = true;
      // Crossed the start line forwards.
      if (car.lastU > 0.9 && u < 0.1 && car.checkpoint) {
        car.checkpoint = false;
        const lapTime = this.raceTime - car.lapStart;
        car.lapStart = this.raceTime;
        car.lastLapTime = lapTime;
        const isBest = car.bestLap === null || lapTime < car.bestLap;
        if (isBest) car.bestLap = lapTime;
        car.lap++;
        if (car.isPlayer) {
          const newRecord = recordBestLap(this.trackDef.id, lapTime);
          if (this.onLap) this.onLap(car.lap, lapTime, newRecord);
        }
        if (this.raceMode === 'race' && car.lap > this.totalLaps) {
          car.finished = true;
          car.finishTime = this.raceTime;
          if (car.isPlayer) this._finishRace();
        }
      }
      // Crossed backwards over the line: undo checkpoint credit.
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
    const position = this.player.position;
    const coins = this.raceMode === 'race'
      ? (COIN_REWARDS[position - 1] || 100)
      : 150;
    const results = {
      mode: this.raceMode,
      position,
      totalCars: this.cars.length,
      totalTime: this.player.finishTime || this.raceTime,
      bestLap: this.player.bestLap,
      trackBestLap: getBestLap(this.trackDef.id),
      coins,
      standings: this.standings.map(c => ({
        name: c.name,
        isPlayer: c.isPlayer,
        finished: c.finished,
        time: c.finishTime
      }))
    };
    if (this.onFinish) this.onFinish(results);
  }

  // Time-trial manual finish (from pause menu).
  finishTimeTrial() {
    if (this.raceMode !== 'timetrial') return;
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

    if (this.cameraMode === 'hood') {
      this.camera.position.set(
        pos.x + fx * 0.6, 1.18, pos.z + fz * 0.6);
      this.camera.lookAt(pos.x + fx * 30, 1.05, pos.z + fz * 30);
      this.camera.fov = 72 + Math.min(10, speed * 0.16) + (ctrl.nitroActive ? 6 : 0);
    } else {
      const dist = 9.2 + speed * 0.055;
      const height = 3.4 + speed * 0.012;
      const targetX = pos.x - fx * dist;
      const targetZ = pos.z - fz * dist;
      const lerp = 1 - Math.exp(-4.2 * dt);
      this.camera.position.x += (targetX - this.camera.position.x) * lerp;
      this.camera.position.z += (targetZ - this.camera.position.z) * lerp;
      this.camera.position.y += (height - this.camera.position.y) * (1 - Math.exp(-6 * dt));
      // Camera shake on collisions.
      if (this.cameraShake > 0.01) {
        this.camera.position.x += (Math.random() - 0.5) * this.cameraShake;
        this.camera.position.y += (Math.random() - 0.5) * this.cameraShake * 0.6;
        this.cameraShake *= Math.exp(-7 * dt);
      }
      this.camera.lookAt(pos.x + fx * 7, 1.1, pos.z + fz * 7);
      this.camera.fov = 66 + Math.min(12, speed * 0.18) + (ctrl.nitroActive ? 7 : 0);
    }
    this.camera.updateProjectionMatrix();
  }

  // Data the HUD needs each frame.
  getHudState() {
    if (!this.player) return null;
    const ctrl = this.player.controller;
    return {
      speedKmh: Math.round(Math.abs(ctrl.speed) * 3.6),
      lap: Math.min(this.player.lap, this.totalLaps),
      totalLaps: this.totalLaps,
      position: this.player.position,
      totalCars: this.cars.length,
      raceTime: this.raceTime,
      lapTime: this.mode === 'racing' ? this.raceTime - this.player.lapStart : 0,
      bestLap: this.player.bestLap,
      trackBestLap: getBestLap(this.trackDef.id),
      nitro: ctrl.nitroAmount,
      nitroActive: ctrl.nitroActive,
      mode: this.raceMode
    };
  }

  // Draw the minimap (track outline + car dots) on a 2D canvas.
  drawMinimap(ctx, width, height) {
    if (!this.track || !this.minimapBounds) return;
    const b = this.minimapBounds;
    const scaleX = width / (b.maxX - b.minX);
    const scaleZ = height / (b.maxZ - b.minZ);
    const scale = Math.min(scaleX, scaleZ);
    const offsetX = (width - (b.maxX - b.minX) * scale) / 2;
    const offsetZ = (height - (b.maxZ - b.minZ) * scale) / 2;
    const toX = (x) => offsetX + (x - b.minX) * scale;
    const toY = (z) => offsetZ + (z - b.minZ) * scale;

    ctx.clearRect(0, 0, width, height);
    // Track outline.
    ctx.beginPath();
    const samples = this.track.samples;
    for (let i = 0; i <= samples.length; i += 3) {
      const s = samples[i % samples.length];
      const x = toX(s.pos.x), y = toY(s.pos.z);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = Math.max(3, this.track.halfWidth * 2 * scale * 0.55);
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.strokeStyle = 'rgba(20,24,34,0.9)';
    ctx.lineWidth = Math.max(1.5, this.track.halfWidth * 2 * scale * 0.34);
    ctx.stroke();

    // Start marker.
    const start = samples[0].pos;
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath();
    ctx.arc(toX(start.x), toY(start.z), 3.4, 0, Math.PI * 2);
    ctx.fill();

    // Cars.
    for (const car of this.cars) {
      const p = car.controller.position;
      ctx.beginPath();
      ctx.arc(toX(p.x), toY(p.z), car.isPlayer ? 5 : 3.6, 0, Math.PI * 2);
      ctx.fillStyle = car.isPlayer ? '#ffd60a' : '#ff5964';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }
}
