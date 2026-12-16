export { airAt } from './soar-air.js';

const G = 16;
const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(n, hi));
const number = (n, fallback = 0) => (Number.isFinite(n) ? n : fallback);
const smooth = (a, b, rate, h) => a + (b - a) * (1 - Math.exp(-rate * h));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const yawOf = (x, z) => Math.atan2(-x, -z);

function launch(p, yaw, load) {
  // One assisted launch per visit to solid footing. Folding and reopening
  // in free flight cannot inject another impulse.
  if (p.grounded || p.spring) {
    const speed = Math.max(Math.hypot(p.vx, p.vz), 16.5 - load);
    p.vx = -Math.sin(yaw) * speed;
    p.vz = -Math.cos(yaw) * speed;
    p.vy = Math.max(p.vy, 10 - 1.4 * load);
    p.facing = yaw;
  }
  p.grounded = false;
  p.gliding = true;
  p.spring = false;
}

function sail(p, cmd, h, air, load, support) {
  const ax = p.vx - air.x,
    az = p.vz - air.z,
    ay = p.vy - air.y;
  const flat = Math.hypot(ax, az),
    speed = Math.hypot(flat, ay);
  const course = flat > 0.1 ? yawOf(ax, az) : p.facing;
  const delta = wrap(cmd.yaw - 1.13 * cmd.right - course);
  const agility = (0.65 + 0.35 * p.wings) * (1 - 0.19 * load) * clamp(20 / Math.max(1, speed), 0.58, 1.25);
  const steer = clamp(3.6 * delta, -2.1 * agility, 2.1 * agility);
  p.bank = smooth(p.bank, (0.88 * steer) / (2.1 * agility), 7, h);
  p.facing = wrap(course + steer * h);

  // Resolve lift perpendicular to the airstream. Rotation changes direction,
  // not speed. Gravity along the new path pays for climbs, and drag removes
  // energy even during a steep dive. A heavy wing needs more air to pull up.
  const reserve = clamp((speed - 11 - 3 * load) / 11);
  const stall = clamp((11 + 2 * load - speed) / 8);
  const brake = cmd.brake;
  const dive = brake ? 0 : cmd.dive;
  const pull = cmd.climb * reserve * p.wings;
  const trim = -0.083 - 0.039 * load - 0.04 * Math.max(0, cmd.forward) - 0.066 * p.bank * p.bank;
  // Airbrakes steepen the approach above a landing, then flare into
  // ground effect within the last two metres. No attraction to a deck.
  const clearance = brake ? p.y - support(p.x, p.z, p.y) : Infinity;
  const flare = clamp((2.5 - clearance) / 2);
  const target = brake
    ? -0.69 + 0.45 * reserve + 0.47 * flare
    : trim - 0.9 * dive + 0.55 * pull - 0.68 * stall;
  const path = Math.atan2(ay, flat);
  const authority = (0.45 + 0.55 * p.wings) * (brake ? 2.8 : 1.56) * (1 - 0.16 * load);
  const pitch = path + clamp((target - path) * (1 - Math.exp(-4 * h)), -authority * h, authority * h);
  const drag =
    ((p.sail ? .00245 : .003) + 0.0011 * p.wings + 0.0006 * load + 0.0014 * p.bank * p.bank) * speed * speed +
    (brake ? (0.84 + 0.036 * speed) * speed : 0);
  const next = Math.max(0.01, speed - h * (G * Math.sin(pitch) + drag));
  const along = next * Math.cos(pitch);
  p.vx = air.x - along * Math.sin(p.facing);
  p.vz = air.z - along * Math.cos(p.facing);
  p.vy = air.y + next * Math.sin(pitch);
  p.tilt = smooth(p.tilt, clamp(pitch + (brake ? 0.64 : 0.07), -1.15, 0.72), 7, h);
}

function walk(p, cmd, h, load) {
  const c = Math.cos(cmd.yaw),
    s = Math.sin(cmd.yaw);
  const x = c * cmd.right - s * cmd.forward,
    z = -s * cmd.right - c * cmd.forward;
  const length = Math.hypot(x, z);
  if (length > 0.05) p.facing = wrap(p.facing + smooth(0, wrap(yawOf(x, z) - p.facing), 16, h));
  const speed = ((cmd.run ? (p.runner ? 12.4 : 10.6) : 5.4) * (1 - 0.16 * load)) / Math.max(1, length);
  // Let a jump carry run momentum and a folded dive retain its horizontal speed.
  const response = p.grounded ? 15 : length ? 1.4 : 0.18;
  p.vx = smooth(p.vx, x * speed, response, h);
  p.vz = smooth(p.vz, z * speed, response, h);
  p.vy = p.grounded ? 0 : Math.max(-48, p.vy - G * h);
  p.bank = smooth(p.bank, 0, 9, h);
  p.tilt = smooth(p.tilt, 0, 9, h);
}

function advance(p, cmd, h, air, support, load) {
  // Leave a little span for steering. Braking always opens the wings.
  const span = cmd.brake ? 1 : 1 - 0.88 * cmd.dive;
  p.wings = smooth(p.wings, p.gliding ? span : 0, p.gliding ? 9 : 7, h);
  // Visual channels use the same fixed step as the wing hinges. Neither feeds lift.
  p.brace = smooth(number(p.brace), p.gliding && cmd.brake ? 1 : 0, 10, h);
  p.harness = smooth(number(p.harness), p.gliding ? 1 : 0, 9, h);
  if (p.gliding) sail(p, cmd, h, air, load, support);
  else walk(p, cmd, h, load);

  const y0 = p.y;
  p.x += p.vx * h;
  p.z += p.vz * h;
  p.y += p.vy * h;
  const floor = support(p.x, p.z, y0 + (p.grounded ? 0.42 : 0.04));
  // Sweep one-way decks at the feet. A short downhill step follows a ramp,
  // while a real drop leaves the pilot airborne without snapping to a floor.
  if (Number.isFinite(floor) && p.vy <= 0 && p.y <= floor + (p.grounded ? 0.52 : 0)) {
    if (!p.grounded) {
      p.impact = -p.vy;
      // Absorb the landing through a short run-out, even after a fast dive.
      const factor = Math.min(1, (cmd.run ? 10 : 6) / Math.max(0.1, Math.hypot(p.vx, p.vz)));
      p.vx *= factor;
      p.vz *= factor;
    }
    p.y = floor;
    p.vy = 0;
    p.grounded = true;
    p.gliding = false;
    p.spring = false;
    p.spaceFlight = false;
    p.holdTime = 0;
  } else p.grounded = false;
  p.airspeed = Math.hypot(p.vx - air.x, p.vy - air.y, p.vz - air.z);
  const lens = p.gliding
    ? 75 + 25 * clamp((p.airspeed - 11) / 28)
    : 70 + 4 * clamp(Math.hypot(p.vx, p.vz) / 10);
  p.fov = smooth(p.fov, lens, 4, h);
}

/**
 * Mutates and returns the pilot. World metres, seconds, camera yaw 0 north
 * (-Z), positive pitch up. jump/glide are pulses, all other inputs held.
 * support(x,z,ceiling) gives the highest one-way floor below the ceiling.
 * Sample airAt at the pilot's position before each step. load is 0..1.
 */
export function stepPilot(p, input, dt, air, support, load = 0) {
  if (
    !p ||
    ![p.x, p.y, p.z, dt, air?.x, air?.y, air?.z].every(Number.isFinite) ||
    typeof support !== 'function'
  )
    throw new TypeError('stepPilot needs position, elapsed seconds, wind velocity and support.');
  if (dt <= 0) return p;
  load = clamp(number(load));
  const yaw = number(input.yaw, number(p.facing));
  const pitch = number(input.pitch);
  const forward = clamp(number(input.forward), -1, 1);
  const cmd = {
    yaw,
    forward,
    right: clamp(number(input.right), -1, 1),
    run: !!input.run,
    brake: !!input.brake || forward < -0.25,
    dive: input.dive ? 1 : input.climb ? 0 : clamp((-pitch - 0.30) / 1.05),
    climb: input.climb ? 1 : input.dive ? 0 : clamp((pitch - 0.14) * 1.3),
  };
  p.vx = number(p.vx);
  p.vy = number(p.vy);
  p.vz = number(p.vz);
  p.facing = number(p.facing, yaw);
  p.tilt = number(p.tilt);
  p.bank = number(p.bank);
  p.wings = clamp(number(p.wings));
  p.fov = clamp(number(p.fov, 70), 70, 100);
  p.gliding = !!p.gliding && !p.grounded;
  p.impact = 0;
  // Space owns a flight only after a fresh press. A landing consumes
  // the hold. G and touch toggles keep their own latched behavior.
  if (input.glide || !input.space) {
    if (p.spaceFlight && !input.glide) p.gliding = false;
    p.spaceFlight = false;
    p.holdTime = 0;
  } else if (input.jump && !p.grounded) {
    p.spaceFlight = true;
  } else if (input.jump || p.holdTime > 0) {
    p.holdTime = (input.jump ? 0 : p.holdTime) + Math.min(dt, 0.25);
    if (!p.grounded && p.holdTime >= 0.15) {
      p.holdTime = 0;
      p.spaceFlight = true;
      launch(p, yaw, load);
    }
  }
  if (input.glide && p.gliding) p.gliding = false;
  else if (input.glide || (input.jump && input.space !== false && !p.grounded && !p.gliding)) launch(p, yaw, load);
  else if (input.jump && p.grounded) {
    p.grounded = false;
    p.spring = true;
    p.vy = 7.6 - 1.2 * load;
  }
  const elapsed = Math.min(0.25, dt),
    steps = Math.ceil(elapsed * 60);
  for (let i = 0; i < steps; i++) advance(p, cmd, elapsed / steps, air, support, load);
  return p;
}
