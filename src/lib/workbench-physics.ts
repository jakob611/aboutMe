export type PartBody = {
  x: number; z: number; radius: number; yaw: number;
  vx: number; vz: number; lift: number; vy: number; spin: number;
};

export const benchWidth = 12.4;
export const benchDepth = 7.4;

export function pushPart(part: PartBody, dx: number, dz: number, strength: number) {
  const length = Math.hypot(dx, dz) || 1;
  const impulse = strength / Math.sqrt(part.radius + .35);
  part.vx += dx / length * impulse;
  part.vz += dz / length * impulse;
  part.spin += (dx - dz) / length * impulse * .4;
  part.vy = Math.min(3, part.vy + impulse * .36);
}

export function stepWorkbench(parts: PartBody[], dt: number) {
  const friction = Math.exp(-2.9 * dt);
  for (const part of parts) {
    part.vx *= friction;
    part.vz *= friction;
    part.spin *= friction;
    part.x += part.vx * dt;
    part.z += part.vz * dt;
    part.yaw += part.spin * dt;
    if (part.lift > 0 || part.vy > 0) {
      part.vy -= 14 * dt;
      part.lift += part.vy * dt;
      if (part.lift < 0) {
        part.lift = 0;
        part.vy = part.vy < -.8 ? -.29 * part.vy : 0;
      }
    }
  }

  for (let i = 0; i < parts.length; i++) {
    const a = parts[i];
    for (let j = i + 1; j < parts.length; j++) {
      const b = parts[j];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const distanceSquared = dx * dx + dz * dz;
      const contact = a.radius + b.radius;
      if (distanceSquared >= contact * contact) continue;
      const distance = Math.sqrt(distanceSquared);
      const nx = distance ? dx / distance : 1;
      const nz = distance ? dz / distance : 0;
      const share = b.radius / contact;
      const overlap = contact - distance;
      a.x -= nx * overlap * share;
      a.z -= nz * overlap * share;
      b.x += nx * overlap * (1 - share);
      b.z += nz * overlap * (1 - share);
      const inward = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      if (inward > 0) {
        const bounce = inward * 1.32;
        a.vx -= nx * bounce * share;
        a.vz -= nz * bounce * share;
        b.vx += nx * bounce * (1 - share);
        b.vz += nz * bounce * (1 - share);
      }
    }
  }

  let moving = false;
  for (const part of parts) {
    const maxX = benchWidth / 2 - part.radius - .34;
    const maxZ = benchDepth / 2 - part.radius - .34;
    if (Math.abs(part.x) > maxX) {
      part.x = Math.sign(part.x) * maxX;
      part.vx = -Math.sign(part.x) * Math.abs(part.vx) * .46;
    }
    if (Math.abs(part.z) > maxZ) {
      part.z = Math.sign(part.z) * maxZ;
      part.vz = -Math.sign(part.z) * Math.abs(part.vz) * .46;
    }
    if (Math.abs(part.vx) + Math.abs(part.vz) + Math.abs(part.spin) + part.lift > .04 || part.vy > .05) {
      moving = true;
    } else {
      part.vx = part.vz = part.spin = part.vy = part.lift = 0;
    }
  }
  return moving;
}
