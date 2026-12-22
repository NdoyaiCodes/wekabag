import { cityOf } from "@/lib/cities";
import { db } from "@/lib/server";
import { hourOf, sceneFor } from "@/lib/stats";
import { weather } from "@/lib/weather";
import Front from "../front";
import BookingForm, { type BagSize, type Photo, type Shop, type Sky } from "./form";

export const metadata = { title: "Book: Wekabag" };

export default async function Book({ searchParams }: { searchParams: Promise<{ city?: string; shop?: string }> }) {
  const { city, shop } = await searchParams;
  const [sizes, shops, stored] = await Promise.all([
    db<BagSize[]>("bag_sizes?select=id,name,hourly_price,space,location_id&order=id"),
    db<Omit<Shop, "free">[]>("locations?select=id,name,city,address,landmark,directions,lat,lng,total_space,day_hours,opens_at,closes_at,closed_weekdays&order=id"),
    // only how much room is taken in each shop: nothing about who
    // shortcut: at most 1000 stored bookings across all shops, count in the database past that
    db<{ location_id: number; booking_bags: { bag_sizes: { space: number } }[] }[]>("bookings?status=eq.stored&select=location_id,booking_bags(bag_sizes(space))&limit=1000"),
  ]);
  const used = (id: number) => stored.filter((b) => b.location_id === id).reduce((n, b) => n + b.booking_bags.reduce((m, bag) => m + bag.bag_sizes.space, 0), 0);
  const withRoom: Shop[] = shops.map((s) => ({ ...s, free: Math.max(s.total_space - used(s.id), 0) }));
  const first = withRoom.find((s) => String(s.id) === shop) ?? withRoom.find((s) => s.city === city) ?? withRoom[0];
  // each city's photo for this time of day, and the weather at each shop (never holds up the page)
  const scene = sceneFor(hourOf(Date.now()));
  const photos: Record<string, Photo> = Object.fromEntries([...new Set(shops.map((s) => s.city))].map((c) => [c, { ...cityOf(c).photos[scene], scene }]));
  const skies: Record<number, Sky> = Object.fromEntries([...(await weather(shops).catch(() => new Map()))].map(([id, w]) => [id, { degrees: w.degrees, label: w.label, estimate: !w.measured }]));
  return (
    <Front className="bookpage">
      <BookingForm sizes={sizes} shops={withRoom} first={first.id} photos={photos} skies={skies} />
    </Front>
  );
}
