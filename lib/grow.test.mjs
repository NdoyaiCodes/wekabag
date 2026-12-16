import assert from "node:assert/strict";
import test from "node:test";
import { spring, travel } from "./grow.ts";

const button = { x: 100, y: 700, w: 120, h: 44, r: 12 }, full = { x: 400, y: 100, w: 620, h: 500, r: 22 };
// what the eye sees: the clipped, scaled outline on the screen
const seen = ({ box }) => {
  const [x, y, s] = box.transform.match(/-?[\d.]+(e-?\d+)?/g).map(Number);
  const [, side, under] = box.clipPath.match(/-?[\d.]+(e-?\d+)?/g).map(Number);
  return [full.x + x + side * s, full.y + y, (full.w - 2 * side) * s, (full.h - under) * s].map(Math.round);
};

test("a pop-up starts exactly on its button, ends exactly in place, and never jumps", () => {
  const steps = travel(button, full, 0, 1);
  assert.deepEqual(seen(steps[0]), [100, 700, 120, 44]);
  assert.deepEqual(seen(steps.at(-1)), [400, 100, 620, 500]);
  for (let i = 1; i < steps.length; i++) assert.ok(steps[i].p >= steps[i - 1].p && steps[i].p - steps[i - 1].p < 0.1);
  // closing half way through opening starts from where it is
  assert.equal(travel(button, full, 0.5, 0)[0].p, 0.5);
  assert.ok(Math.abs(spring(1) - 1) < 1e-9);
});
