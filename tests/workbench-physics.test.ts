import assert from "node:assert/strict";
import { test } from "node:test";
import { benchDepth, benchWidth, pushPart, stepWorkbench, type PartBody } from "../src/lib/workbench-physics";

function body(x: number, z: number): PartBody {
  return { x, z, radius: .5, yaw: 0, vx: 0, vz: 0, lift: 0, vy: 0, spin: 0 };
}

test("a push transfers motion to another part and the tray keeps parts inside its edges", () => {
  const parts = [body(-1.4, 0), body(-.25, 0)];
  pushPart(parts[0], 1, 0, 9);
  for (let frame = 0; frame < 300; frame++) stepWorkbench(parts, 1/60);
  assert.ok(parts[1].x > 0);
  for (const part of parts) {
    assert.ok(Math.abs(part.x) + part.radius < benchWidth/2);
    assert.ok(Math.abs(part.z) + part.radius < benchDepth/2);
    assert.equal(part.lift, 0);
  }
  assert.equal(stepWorkbench(parts, 1/60), false);
});

test("coincident parts separate without producing invalid motion", () => {
  const parts = [body(0, 0), body(0, 0)];
  stepWorkbench(parts, 1/60);
  assert.ok(Math.hypot(parts[0].x-parts[1].x, parts[0].z-parts[1].z) >= 1);
  assert.ok(parts.every(part => Object.values(part).every(Number.isFinite)));
});
