// Where each city is (for the weather) and which photo it uses. `grade` colours a photo to stand in for a time of day we have no photo of.
export type Scene = "day" | "evening" | "night";
type Photo = { file: string; grade: Scene | "none" };
const own = (file: string): Photo => ({ file, grade: "none" });

const cities: Record<string, { at: [number, number]; card: string; photos: Record<Scene, Photo> }> = {
  Nairobi: {
    at: [-1.286, 36.817],
    card: "nairobi-street",
    photos: { day: own("nairobi-day"), evening: own("nairobi-evening"), night: own("nairobi-night") },
  },
  Mombasa: {
    at: [-4.05, 39.667],
    card: "mombasa-day",
    photos: { day: own("mombasa-day"), evening: own("mombasa-evening"), night: { file: "mombasa-evening", grade: "night" } },
  },
  Kisumu: {
    at: [-0.102, 34.762],
    card: "kisumu-day",
    photos: { day: own("kisumu-day"), evening: own("kisumu-evening"), night: own("kisumu-night") },
  },
  Eldoret: {
    at: [0.52, 35.27],
    card: "eldoret-day",
    photos: { day: own("eldoret-day"), evening: { file: "eldoret-day", grade: "evening" }, night: { file: "eldoret-day", grade: "night" } },
  },
};

/** A city added to the database before it has a photo falls back to Nairobi's. */
export const cityOf = (name: string) => cities[name] ?? cities.Nairobi;

export const mapLink = (shop: { landmark: string; city: string }) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${shop.landmark}, ${shop.city}, Kenya`)}`;
