import assert from "node:assert/strict";
import test from "node:test";
import { nearest, readReport } from "./metar.ts";

test("airport reports are read as written", () => {
  const sky = (raw) => { const r = readReport(raw); return r && `${r.sky} ${r.amount} ${r.degrees}`; };
  assert.deepEqual(readReport("METAR HKJK 162100Z 03005KT 9999 BKN017 20/16 Q1023 NOSIG"), { degrees: 20, sky: "cloud", amount: 2, wind: 9 });
  assert.equal(sky("METAR HKKI 161800Z 35003KT CAVOK 24/18 Q1018"), "clear 2 24");
  assert.equal(sky("METAR HKKI 161400Z COR 24017KT 9999 FEW028CB 29/17 Q1014"), "some 2 29");
  assert.equal(sky("METAR HKMO 161400Z 24017KT 6000 -RA SCT020 25/24 Q1012"), "rain 1 25");
  assert.equal(sky("METAR HKMO 161400Z 24017KT 2000 +SHRA BKN020 25/24 Q1012"), "rain 3 25");
  assert.equal(sky("METAR HKEL 161400Z 24017G30KT 3000 TSRA BKN018CB 18/17 Q1025"), "storm 2 18");
  assert.equal(sky("METAR HKEL 161400Z 24017KT 9999 VCSH RERA SCT018 18/17 Q1025"), "some 2 18"); // nearby or over: not raining here
  assert.equal(sky("METAR HKJK 161400Z 24017KT 9999 SCT018 18/17 Q1025 TEMPO RA"), "some 2 18"); // only expected
  assert.equal(sky("METAR HKJK 160300Z 00000KT 0400 FG VV001 M02/M03 Q1025"), "fog 2 -2");
  assert.equal(sky("METAR HKJK 160300Z NIL"), null);
});

test("the closest fresh station wins", () => {
  const now = Date.parse("2026-12-17T10:00Z"), at = (min) => now / 1000 - min * 60;
  const wilson = { lat: -1.322, lon: 36.815, rawOb: "HKNW 00000KT CAVOK 21/14" }, jkia = { lat: -1.319, lon: 36.928, rawOb: "HKJK 00000KT 9999 BKN017 20/16" };
  const town = { lat: -1.285, lng: 36.826 };
  assert.equal(nearest(town, [{ ...jkia, obsTime: at(10) }, { ...wilson, obsTime: at(70) }, { ...wilson, obsTime: at(20), rawOb: "HKNW 9999 FEW020 22/14" }], now).degrees, 22);
  assert.equal(nearest(town, [{ ...jkia, obsTime: at(10) }, { ...wilson, obsTime: at(91) }], now).degrees, 20);
  assert.equal(nearest({ lat: 0.5, lng: 35.2 }, [{ ...jkia, obsTime: at(10) }], now), null);
});
