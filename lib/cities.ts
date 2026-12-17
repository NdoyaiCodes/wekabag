// Which photos each city uses. `grade` colours a photo to stand in for a time of day we have no photo of.
import { hoursText, type Opening } from "./stats";

export type Scene = "day" | "evening" | "night";
type Photo = { file: string; grade: Scene | "none" };
const own = (file: string): Photo => ({ file, grade: "none" });

const cities: Record<string, { card: string; photos: Record<Scene, Photo> }> = {
  Nairobi: {
    card: "nairobi-street",
    photos: { day: own("nairobi-day"), evening: own("nairobi-evening"), night: own("nairobi-night") },
  },
  Mombasa: {
    card: "mombasa-day",
    photos: { day: own("mombasa-day"), evening: own("mombasa-evening"), night: { file: "mombasa-evening", grade: "night" } },
  },
  Kisumu: {
    card: "kisumu-day",
    photos: { day: own("kisumu-day"), evening: own("kisumu-evening"), night: own("kisumu-night") },
  },
  Eldoret: {
    card: "eldoret-day",
    photos: { day: own("eldoret-day"), evening: { file: "eldoret-day", grade: "evening" }, night: { file: "eldoret-day", grade: "night" } },
  },
};

/** A city added to the database before it has a photo falls back to Nairobi's. */
export const cityOf = (name: string) => cities[name] ?? cities.Nairobi;

export const directionsText = (shop: { name: string; city: string; address: string; landmark: string; directions: string } & Opening) =>
  `Wekabag ${shop.name} (demo)\n${shop.address}, ${shop.city}\n\n${shop.directions}\nOpen ${hoursText(shop)}.\n\nMap: ${mapLink(shop)}`;

export const mapLink = (shop: { landmark: string; city: string }) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${shop.landmark}, ${shop.city}, Kenya`)}`;
