// ============================================================
// Turbo Racing — AI opponents.
// Each AI follows the racing line (track spline) with a
// speed-based lookahead, brakes for corners using curvature,
// avoids cars ahead, and makes skill-based mistakes.
// It produces the same input shape as the player controls.
// ============================================================

import * as THREE from 'three';

const _toTarget = new THREE.Vector3();
const _forward = new THREE.Vector3();

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class AIController {
  // skill: 0..1 (higher = faster, cleaner). laneOffset: preferred
  // lateral offset from the centre line in metres.
  constructor(track, skill, laneOffset) {
    this.track = track;
    this.skill = skill;
    this.baseLane = laneOffset;
    this.lane = laneOffset;
    this.mistakeTimer = 0;
    this.mistakeCooldown = 4 + Math.random() * 8;
    this.overtakeSide = 0;
    this.nitroCooldown = 6 + Math.random() * 10;
    this.stuckTimer = 0;
    this.recoveryTimer = 0;
  }

  // car: { controller, progress } ; others: array of same for avoidance.
  // difficulty: { aiSpeed, aiSkill, aiMistake }
  // playerGap: metres ahead of player (negative = behind) for rubber-banding.
  update(car, others, difficulty, playerGap, dt) {
    const ctrl = car.controller;
    const pos = ctrl.position;
    const speed = Math.abs(ctrl.speed);
    const u = car.progress.u;

    // --- Mistakes: brief lift / run wide, more often on Easy ---
    this.mistakeCooldown -= dt;
    if (this.mistakeTimer > 0) this.mistakeTimer -= dt;
    if (this.mistakeCooldown <= 0) {
      this.mistakeCooldown = 5 + Math.random() * 9;
      if (Math.random() < difficulty.aiMistake * 22 * (1.15 - this.skill)) {
        this.mistakeTimer = 0.7 + Math.random() * 0.9;
      }
    }
    const makingMistake = this.mistakeTimer > 0;

    // --- Avoid / overtake cars ahead ---
    let targetLane = this.baseLane;
    let liftThrottle = 1;
    for (const other of others) {
      if (other === car) continue;
      const op = other.controller.position;
      const dx = op.x - pos.x;
      const dz = op.z - pos.z;
      const distSq = dx * dx + dz * dz;
      if (distSq > 26 * 26) continue;
      // Is the other car ahead of us?
      const heading = ctrl.heading;
      _forward.set(Math.sin(heading), 0, Math.cos(heading));
      const ahead = dx * _forward.x + dz * _forward.z;
      const side = dx * _forward.z - dz * _forward.x;
      if (ahead > 2 && ahead < 24 && Math.abs(side) < 3.2) {
        // Steer to the emptier side to pass; lift if very close.
        const passSide = side > 0 ? -1 : 1;
        targetLane = THREE.MathUtils.clamp(
          other.progress.lateral + passSide * 3.6,
          -this.track.halfWidth + 2.2,
          this.track.halfWidth - 2.2
        );
        if (ahead < 9 && speed > Math.abs(other.controller.speed) + 2) {
          liftThrottle = 0.35;
        }
      }
    }
    // Smooth lane changes.
    this.lane += (targetLane - this.lane) * Math.min(1, dt * 1.6);

    // --- Steering toward a lookahead point on the racing line ---
    const lookAhead = 11 + speed * 0.85;
    const targetU = u + lookAhead / this.track.length;
    const target = this.track.pointAt(targetU, this.lane);
    _toTarget.set(
      target.position.x - pos.x, 0, target.position.z - pos.z);
    const targetHeading = Math.atan2(_toTarget.x, _toTarget.z);
    const angleDiff = wrapAngle(targetHeading - ctrl.heading);
    // Positive angleDiff = target is to the left of heading in our
    // convention (heading measured from +Z toward +X), so steer is
    // the negative of the normalised angle. Tuned gain by skill.
    let steer = THREE.MathUtils.clamp(-angleDiff * (1.9 + this.skill * 0.7), -1, 1);
    if (makingMistake) steer *= 0.55;

    // --- Throttle / brake from corner curvature ahead ---
    const cornerLook = 16 + speed * 1.15;
    const curvature = this.track.curvatureAhead(u, cornerLook);
    // Map curvature (radians of direction change) to a target speed.
    const skillPace = difficulty.aiSpeed * (0.9 + this.skill * 0.16);
    // Subtle rubber-banding keeps the pack near the player.
    let rubber = 1;
    if (playerGap > 130) rubber = 0.94;        // AI far ahead: ease off
    else if (playerGap < -130) rubber = 1.05;  // AI far behind: push
    const topPace = ctrl.def.physics.topSpeed * skillPace * rubber;

    let cornerSpeed;
    if (curvature < 0.12) cornerSpeed = topPace;
    else if (curvature < 0.3) cornerSpeed = topPace * 0.9;
    else if (curvature < 0.55) cornerSpeed = topPace * 0.74;
    else if (curvature < 0.85) cornerSpeed = topPace * 0.6;
    else cornerSpeed = topPace * 0.47;
    if (makingMistake) cornerSpeed *= 0.82;

    let throttle = 0;
    let brake = 0;
    if (speed < cornerSpeed - 1) {
      throttle = 1;
    } else if (speed > cornerSpeed + 2.5) {
      brake = Math.min(1, (speed - cornerSpeed) / 7);
      throttle = 0;
    } else {
      throttle = 0.72; // maintenance throttle through the corner
    }
    throttle *= liftThrottle;
    if (Math.abs(angleDiff) > 1.15 && speed > 12) {
      // Pointing the wrong way (spun / hit wall): brake and recover.
      throttle = 0;
      brake = 0.7;
    }

    // --- Stuck recovery: reverse and turn back toward the line ---
    if (this.recoveryTimer > 0) {
      this.recoveryTimer -= dt;
      return {
        steer: angleDiff > 0 ? 1 : -1, // reversed steering while backing up
        throttle: 0,
        brake: 1, // brake input at standstill = reverse
        nitro: false
      };
    }
    if (speed < 1.6 && throttle > 0) {
      this.stuckTimer += dt;
      if (this.stuckTimer > 1.1) {
        this.stuckTimer = 0;
        this.recoveryTimer = 1.15;
      }
    } else {
      this.stuckTimer = 0;
    }

    // --- Nitro on straights ---
    this.nitroCooldown -= dt;
    let nitro = false;
    if (curvature < 0.1 && speed > 24 && ctrl.nitroAmount > 55 &&
        this.nitroCooldown <= 0 && !makingMistake) {
      nitro = true;
      if (ctrl.nitroAmount < 18) this.nitroCooldown = 9 + Math.random() * 9;
    }

    return { steer, throttle, brake, nitro };
  }
}
