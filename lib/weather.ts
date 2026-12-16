// Server only: the city's weather from Open-Meteo. No key, and nothing about staff or customers is sent.
import "server-only";
import { cityOf } from "./cities";

export type Weather = { degrees: number; label: string; rain: boolean };
const saved = new Map<string, { at: number; value: Weather | null }>();

const label = (code: number) =>
  code === 0 ? "Clear" : code <= 2 ? "Some cloud" : code === 3 ? "Cloudy" : code <= 48 ? "Fog" : code >= 95 ? "Storm" : "Rain";

/** Null when the service is slow or down: the dashboard must never wait for it. */
export async function weather(city: string): Promise<Weather | null> {
  const last = saved.get(city);
  if (last && Date.now() - last.at < (last.value ? 15 : 1) * 6e4) return last.value;
  const [latitude, longitude] = cityOf(city).at;
  let value: Weather | null = null;
  try {
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,weather_code`,
      { signal: AbortSignal.timeout(1500) },
    );
    const { temperature_2m: degrees, weather_code: code } = (await res.json()).current;
    if (Number.isFinite(degrees) && Number.isFinite(code)) value = { degrees: Math.round(degrees), label: label(code), rain: code >= 51 };
  } catch {
    // shown as "Not available"
  }
  saved.set(city, { at: Date.now(), value });
  return value;
}
