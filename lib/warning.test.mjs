import { test } from "node:test";
import assert from "node:assert/strict";
import { warningFrom } from "./warning.ts";

test("severe weather ahead", () => {
  const calm = { time: [0, 3600, 7200], weather_code: [0, 61, 3], precipitation: [0, 2, 0], wind_gusts_10m: [10, 30, 61] };
  assert.equal(warningFrom(calm), null);
  assert.deepEqual(warningFrom({ ...calm, precipitation: [0, 8, 9] }), { kind: "Heavy rain", at: "1970-01-01T01:00:00.000Z" });
  assert.equal(warningFrom({ ...calm, wind_gusts_10m: [0, 0, 62] }).kind, "Strong wind");
  assert.equal(warningFrom({ ...calm, precipitation: [9, 0, 0], weather_code: [0, 0, 95] }).kind, "Thunderstorm");
});
