import assert from "node:assert/strict";
import test from "node:test";
import { arrange, ink, leaving, lowest, rolls, spins } from "./motion.ts";

const ends = (strip) => [strip.split("\n")[0], strip.split("\n").at(-1)].map(Number);

test("each digit rolls from the old figure to the new one", () => {
  assert.deepEqual(rolls(14, 15), ["", "4\n5"]);
  assert.deepEqual(rolls(19, 20), ["1\n2", "9\n0"]);
  assert.deepEqual(rolls(20, 19), ["1\n2", "9\n0"]); // the same strip, played the other way
  assert.deepEqual(rolls(7, 7), [""]);
  for (const [from, to] of [[1248, 3905], [0, 12640], [3905, 1248], [99, 1000], [0, 0]]) {
    rolls(from, to).forEach((strip, i, all) => {
      const place = all.length - 1 - i, digit = (n) => Math.floor(n / 10 ** place) % 10;
      if (!strip) return assert.equal(digit(from), digit(to));
      assert.deepEqual(ends(strip), to > from ? [digit(from), digit(to)] : [digit(to), digit(from)]);
      assert.ok(strip.split("\n").length <= 21);
    });
  }
});

test("numbers inside words spin on arrival, then only what changed turns over", () => {
  assert.deepEqual(spins(null, "at 20:3"), ["0\n1\n2", "0\n1\n2\n3\n4\n5\n6\n7\n8\n9\n0", "0\n1\n2\n3"]);
  assert.deepEqual(spins("2:59", "2:58"), ["", "", "9\n8"]);
  assert.deepEqual(spins("9 min", "10 min"), ["0\n1", "0\n1\n2\n3\n4\n5\n6\n7\n8\n9\n0"]);
});

test("a saved order survives new, missing and made-up names", () => {
  assert.deepEqual(arrange(["a", "b", "c"], "c.a"), ["c", "a", "b"]);
  assert.deepEqual(arrange(["a", "b"], "x.b.b.<script>"), ["b", "a"]);
  assert.deepEqual(arrange(["a", "b"]), ["a", "b"]);
});

test("a row that leaves keeps its place, a different list does not", () => {
  const list = (s) => [...s].map((key) => ({ key }));
  const keys = (a, b) => leaving(list(a), list(b)).map((r) => r.key).join("");
  assert.equal(keys("abcd", "acd"), "abcd");
  assert.equal(keys("abc", "acx"), "abcx");
  assert.equal(keys("a", ""), "a");
  assert.equal(keys("abc", "xyz"), "xyz");
  assert.equal(keys("abcdef", "a"), "a");
});

test("the ink covers the screen at the end and keeps one shape of path", () => {
  const frames = ink(10, 20, 900);
  const shape = (p) => p.replace(/-?[\d.]+/g, "n");
  assert.ok(frames.every((f) => shape(f) === shape(frames[0])));
  const last = frames.at(-1).match(/Q(\S+) (\S+)/g).map((q) => q.slice(1).split(" ").map(Number));
  assert.ok(last.every(([x, y]) => Math.hypot(x - 10, y - 20) > 900 * 1.1));
});

test("rain lands only on cards with nothing below them", () => {
  const card = (left, right, top, bottom) => ({ left, right, top, bottom });
  const takings = card(0, 100, 0, 40), first = card(0, 48, 50, 90), second = card(52, 100, 50, 90), next = card(110, 200, 0, 90);
  assert.deepEqual(lowest([takings, first, second, next]), [first, second, next]);
});
