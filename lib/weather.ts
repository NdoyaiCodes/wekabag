// Server only: each shop's own local weather from Open-Meteo. No key, and nothing about staff or customers is sent.
import "server-only";
import { warningFrom, type Hours, type Warning } from "./warning";

export type Sky = "clear" | "some" | "cloud" | "fog" | "rain" | "storm" | "snow";
export type Weather = { degrees: number; label: string; sky: Sky; wind: number; warning: Warning | null };
type Reading = { current: { temperature_2m: number; weather_code: number; wind_speed_10m: number }; hourly: Hours };
let saved = { good: 0, next: 0, at: new Map<number, Weather>() };

const labels: Record<Sky, string> = { clear: "Clear", some: "Some cloud", cloud: "Cloudy", fog: "Fog", rain: "Rain", storm: "Storm", snow: "Snow" };
const skyOf = (code: number): Sky =>
  code === 0 ? "clear" : code <= 2 ? "some" : code === 3 ? "cloud" : code <= 48 ? "fog" : code >= 95 ? "storm"
  : (code >= 71 && code <= 77) || code === 85 || code === 86 ? "snow" : "rain";

/** Every shop's weather by its id. When the service is slow or down, the last good reading stays for up to 2 hours. */
export async function weather(shops: { id: number; lat: number; lng: number }[]): Promise<Map<number, Weather>> {
  if (Date.now() < saved.next) return saved.at;
  try {
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${shops.map((s) => s.lat)}&longitude=${shops.map((s) => s.lng)}&current=temperature_2m,weather_code,wind_speed_10m&hourly=weather_code,precipitation,wind_gusts_10m&forecast_hours=24&timeformat=unixtime`,
      { signal: AbortSignal.timeout(2500) },
    );
    const readings: Reading[] = [await res.json()].flat(); // one shop comes back alone, several as a list
    const at = new Map(readings.map(({ current, hourly }, i) => {
      const sky = skyOf(current.weather_code);
      return [shops[i].id, {
        degrees: Math.round(current.temperature_2m), label: labels[sky], sky,
        wind: Math.round(current.wind_speed_10m), warning: warningFrom(hourly),
      }];
    }));
    saved = { good: Date.now(), next: Date.now() + 15 * 6e4, at };
  } catch {
    const old = Date.now() - saved.good > 72e5;
    saved = { ...saved, next: Date.now() + 6e4, at: old ? new Map() : saved.at }; // empty shows as "Not available"
  }
  return saved.at;
}
