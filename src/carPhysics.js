// ============================================================
// Turbo Racing — arcade car physics on top of cannon-es.
// cannon-es handles rigid bodies and collisions (walls, other
// cars); driving forces (engine, brake, steering, lateral
// grip/drift, nitro) are applied here for an arcade feel.
// Local convention: +Z forward, +X right, +Y up.
// ============================================================

import * as CANNON from 'cannon-es';
import { NITRO } from './config.js';

export function createPhysicsWorld(track) {
  const world = new CANNON.World({
    gravity: new CANNON.Vec3(0, -18, 0) // slightly stronger than real for a planted feel
  });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.allowSleep = false;
  world.defaultContactMaterial.friction = 0.4;
  world.defaultContactMaterial.restitution = 0.15;

  const groundMat = new CANNON.Material('ground');
  const carMat = new CANNON.Material('car');
  const wallMat = new CANNON.Material('wall');

  // Ground contact is frictionless: tire grip, engine, braking and
  // drag are all simulated by CarController. Friction here would
  // glue the chassis box to the ground and fight the engine.
  world.addContactMaterial(new CANNON.ContactMaterial(groundMat, carMat, {
    friction: 0.0, restitution: 0.0
  }));
  world.addContactMaterial(new CANNON.ContactMaterial(wallMat, carMat, {
    friction: 0.08, restitution: 0.35
  }));
  world.addContactMaterial(new CANNON.ContactMaterial(carMat, carMat, {
    friction: 0.15, restitution: 0.4
  }));

  // Ground plane.
  const ground = new CANNON.Body({ mass: 0, material: groundMat });
  ground.addShape(new CANNON.Plane());
  ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(ground);

  // Track barriers (static boxes along both edges).
  for (const b of track.barriers) {
    const body = new CANNON.Body({ mass: 0, material: wallMat });
    body.addShape(new CANNON.Box(new CANNON.Vec3(
      b.halfExtents.x, b.halfExtents.y, b.halfExtents.z)));
    body.position.set(b.position.x, b.position.y, b.position.z);
    body.quaternion.setFromEuler(0, b.heading, 0);
    world.addBody(body);
  }

  return { world, carMat };
}

const _forward = new CANNON.Vec3();
const _right = new CANNON.Vec3();
const _vel = new CANNON.Vec3();
const _force = new CANNON.Vec3();

export class CarController {
  constructor(world, carMat, carDef, dimensions, spawn) {
    this.def = carDef;
    this.phys = carDef.physics;
    this.nitroAmount = NITRO.startAmount;
    this.nitroActive = false;
    this.speed = 0;          // signed forward speed m/s
    this.lateralSpeed = 0;
    this.drifting = false;
    this.driftAmount = 0;    // 0..1 for smoke/screech
    this.onCollision = null; // (strength 0..1) => void

    const half = new CANNON.Vec3(
      dimensions.width / 2 - 0.06,
      0.4,
      dimensions.length / 2 - 0.05
    );
    this.body = new CANNON.Body({
      mass: this.phys.mass,
      material: carMat,
      shape: new CANNON.Box(half),
      position: new CANNON.Vec3(spawn.position.x, 0.55, spawn.position.z),
      linearDamping: 0.015,
      angularDamping: 0.55
    });
    this.body.quaternion.setFromEuler(0, spawn.heading, 0);
    // Only yaw rotation — the car can never flip over (arcade stability).
    this.body.angularFactor.set(0, 1, 0);
    world.addBody(this.body);

    this.body.addEventListener('collide', (e) => {
      if (!this.onCollision) return;
      const impact = Math.abs(e.contact.getImpactVelocityAlongNormal());
      if (impact > 2.2) {
        this.onCollision(Math.min(1, (impact - 2.2) / 14));
      }
    });
  }

  resetTo(spawn) {
    this.body.position.set(spawn.position.x, 0.55, spawn.position.z);
    this.body.quaternion.setFromEuler(0, spawn.heading, 0);
    this.body.velocity.setZero();
    this.body.angularVelocity.setZero();
    this.body.force.setZero();
    this.body.torque.setZero();
    this.speed = 0;
    this.lateralSpeed = 0;
    this.nitroAmount = NITRO.startAmount;
    this.nitroActive = false;
  }

  // input: { steer -1..1, throttle 0..1, brake 0..1, nitro bool }
  // locked: during countdown the car cannot move.
  update(input, dt, locked = false) {
    const body = this.body;
    const p = this.phys;

    // Forward / right vectors from the body orientation.
    body.quaternion.vmult(new CANNON.Vec3(0, 0, 1), _forward);
    _forward.y = 0;
    _forward.normalize();
    body.quaternion.vmult(new CANNON.Vec3(1, 0, 0), _right);
    _right.y = 0;
    _right.normalize();

    _vel.copy(body.velocity);
    const forwardSpeed = _vel.dot(_forward);
    const lateralSpeed = _vel.dot(_right);
    this.speed = forwardSpeed;
    this.lateralSpeed = lateralSpeed;

    if (locked) {
      body.velocity.set(0, body.velocity.y, 0);
      body.angularVelocity.set(0, 0, 0);
      this.drifting = false;
      this.driftAmount = 0;
      return;
    }

    const steer = input.steer || 0;
    const throttle = input.throttle || 0;
    const brake = input.brake || 0;

    // ---- Nitro ----
    const nitroCap = p.nitroCapacity ?? NITRO.capacity;
    this.nitroActive = false;
    if (input.nitro && this.nitroAmount > 0 && throttle > 0 && forwardSpeed > 2) {
      this.nitroActive = true;
      this.nitroAmount = Math.max(0, this.nitroAmount - NITRO.drainPerSecond * dt);
    } else {
      this.nitroAmount = Math.min(nitroCap, this.nitroAmount + NITRO.refillPerSecond * dt);
    }

    // ---- Engine / brake / reverse ----
    const topSpeed = p.topSpeed * (this.nitroActive ? 1.22 : 1);
    if (throttle > 0 && forwardSpeed < topSpeed) {
      // Power tapers near top speed for a natural curve.
      const taper = 1 - Math.max(0, forwardSpeed) / (topSpeed * 1.55);
      const power = p.enginePower * throttle * taper +
        (this.nitroActive ? p.nitroPower : 0);
      _force.set(_forward.x * power, 0, _forward.z * power);
      body.applyForce(_force);
    }
    if (brake > 0) {
      if (forwardSpeed > 0.6) {
        _force.set(-_forward.x * p.brakePower * brake, 0, -_forward.z * p.brakePower * brake);
        body.applyForce(_force);
      } else if (forwardSpeed > -p.reverseSpeed) {
        const power = p.enginePower * 0.55 * brake;
        _force.set(-_forward.x * power, 0, -_forward.z * power);
        body.applyForce(_force);
      }
    }

    // ---- Steering (yaw rate target) ----
    // Less steering at crawling speed and at very high speed; flipped in reverse.
    const speedAbs = Math.abs(forwardSpeed);
    const lowSpeedFactor = Math.min(1, speedAbs / 7);
    const highSpeedFactor = 1 - Math.min(0.42, Math.max(0, speedAbs - 26) / 90);
    const direction = forwardSpeed < -0.4 ? -1 : 1;
    const targetYaw = -steer * p.steerRate * lowSpeedFactor * highSpeedFactor * direction;
    // Smoothly approach the target yaw rate.
    const yawLerp = 1 - Math.exp(-10 * dt);
    body.angularVelocity.y += (targetYaw - body.angularVelocity.y) * yawLerp;

    // ---- Lateral grip / drifting ----
    // Kill sideways velocity to simulate tire grip. Hard steering at
    // speed (or braking while turning) reduces grip -> drift.
    const hardTurn = Math.abs(steer) > 0.72 && speedAbs > 17;
    const brakeTurn = brake > 0 && Math.abs(steer) > 0.45 && speedAbs > 14;
    const gripFactor = (hardTurn || brakeTurn) ? p.grip * 0.34 : p.grip;
    // Impulse opposing lateral velocity, scaled by dt for stability.
    const lateralImpulse = -lateralSpeed * gripFactor * p.mass * dt;
    body.applyImpulse(new CANNON.Vec3(
      _right.x * lateralImpulse, 0, _right.z * lateralImpulse));

    this.driftAmount = THREE_clamp(
      (Math.abs(lateralSpeed) - 2.2) / 7, 0, 1) * (speedAbs > 9 ? 1 : 0);
    this.drifting = this.driftAmount > 0.12;
    if (this.drifting) {
      // Drifting refills nitro a little faster — rewards skill.
      this.nitroAmount = Math.min(p.nitroCapacity ?? NITRO.capacity, this.nitroAmount + 6 * dt);
    }

    // ---- Drag + rolling resistance ----
    const drag = 0.32 * speedAbs + 14;
    _force.set(-_vel.x * drag, 0, -_vel.z * drag);
    body.applyForce(_force);

    // Keep the car planted; cancel any upward pop from collisions.
    if (body.velocity.y > 2.5) body.velocity.y = 2.5;
    if (body.position.y > 1.1) body.position.y = 1.1;
  }

  get position() {
    return this.body.position;
  }

  get heading() {
    // Yaw angle from quaternion.
    const q = this.body.quaternion;
    const siny = 2 * (q.w * q.y + q.x * q.z);
    const cosy = 1 - 2 * (q.y * q.y + q.z * q.z);
    return Math.atan2(siny, cosy);
  }
}

function THREE_clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
