export type Hours = { time: number[]; weather_code: number[]; precipitation: number[]; wind_gusts_10m: number[] };
export type Warning = { kind: string; at: string };

/** The first severe hour in the forecast, if any. Thunder matters most, then rain, then wind. */
export function warningFrom(hours: Hours): Warning | null {
  const first = (severe: (i: number) => boolean) => hours.time.findIndex((_, i) => severe(i));
  for (const [kind, severe] of [
    ["Thunderstorm", (i: number) => hours.weather_code[i] >= 95],
    ["Heavy rain", (i: number) => hours.precipitation[i] >= 7.6], // mm in an hour
    ["Strong wind", (i: number) => hours.wind_gusts_10m[i] >= 62], // km/h, where gale force begins
  ] as const) {
    const i = first(severe);
    if (i >= 0) return { kind, at: new Date(hours.time[i] * 1000).toISOString() };
  }
  return null;
}
