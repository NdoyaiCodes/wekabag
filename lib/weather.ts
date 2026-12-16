// Server only: what the nearest airport measured, or Open-Meteo's estimate when there is no fresh report.
// No keys, and nothing about staff or customers is sent.
import "server-only";
import { nearest, type Report, type Sky } from "./metar";
import { warningFrom, type Hours, type Warning } from "./warning";

export type { Sky };
/** measured: when the airport saw it; null means it is an estimate. */
export type Weather = { degrees: number; label: string; sky: Sky; amount: 1 | 2 | 3; wind: number; warning: Warning | null; measured: string | null };
const stations = "HKJK,HKNW,HKMO,HKKI,HKEL"; // the airports of Nairobi (two), Mombasa, Kisumu and Eldoret
type Reading = { current: { temperature_2m: number; weather_code: number; wind_speed_10m: number }; hourly: Hours };
let reports: Report[] = []; // the last good answer; this service drops out for a moment now and then
let saved = { good: 0, next: 0, at: new Map<number, Weather>() };

const labels: Record<Sky, string> = { clear: "Clear", some: "Some cloud", cloud: "Cloudy", fog: "Fog", rain: "Rain", storm: "Storm", snow: "Snow" };
const skyOf = (code: number): Sky =>
  code === 0 ? "clear" : code <= 2 ? "some" : code === 3 ? "cloud" : code <= 48 ? "fog" : code >= 95 ? "storm"
  : (code >= 71 && code <= 77) || code === 85 || code === 86 ? "snow" : "rain";

/** Every shop's weather by its id. When the service is slow or down, the last good reading stays for up to 2 hours. */
export async function weather(shops: { id: number; lat: number; lng: number }[]): Promise<Map<number, Weather>> {
  if (Date.now() < saved.next) return saved.at;
  // kept by the framework for 5 minutes, then renewed in the background, so nobody waits for it
  const seen: Promise<Report[] | null> = fetch(`https://aviationweather.gov/api/data/metar?ids=${stations}&format=json&hours=2`, { signal: AbortSignal.timeout(4000), next: { revalidate: 300 } })
    .then((res) => (res.status === 200 ? res.json() : null)).catch(() => null);
  try {
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${shops.map((s) => s.lat)}&longitude=${shops.map((s) => s.lng)}&current=temperature_2m,weather_code,wind_speed_10m&hourly=weather_code,precipitation,wind_gusts_10m&forecast_hours=24&timeformat=unixtime`,
      { signal: AbortSignal.timeout(2500) },
    );
    const readings: Reading[] = [await res.json()].flat(); // one shop comes back alone, several as a list
    const fresh = await seen;
    reports = fresh ?? reports;
    const at = new Map(readings.map(({ current, hourly }, i): [number, Weather] => {
      const code = current.weather_code;
      const { at: measured, ...now } = nearest(shops[i], reports, Date.now()) ?? {
        at: null, degrees: Math.round(current.temperature_2m), sky: skyOf(code), wind: Math.round(current.wind_speed_10m),
        amount: [65, 67, 82, 99].includes(code) ? 3 as const : code <= 61 || code === 80 ? 1 as const : 2 as const,
      };
      const label = now.sky === "rain" ? ["Light rain", "Rain", "Heavy rain"][now.amount - 1] : labels[now.sky];
      return [shops[i].id, {
        ...now, label, measured, warning: warningFrom(hourly),
      }];
    }));
    saved = { good: Date.now(), next: Date.now() + (fresh ? 5 : 1) * 6e4, at };
  } catch {
    const old = Date.now() - saved.good > 72e5;
    saved = { ...saved, next: Date.now() + 6e4, at: old ? new Map() : saved.at }; // empty shows as "Not available"
  }
  return saved.at;
}
