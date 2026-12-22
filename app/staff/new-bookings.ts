"use server";
// Server only. New online bookings for every shop, for the bell and the Alerts page.
import { db } from "@/lib/server";
import { ownShops, requireStaff } from "@/lib/staff";
import type { Booking } from "@/lib/stats";
import { SELECT } from "./data";

export type Fresh = Booking & { created_at: string; locations: { name: string } };

/** Bookings customers made on the website in the last 24 hours, newest first. Holds that were never paid are left out. */
export async function newBookings(): Promise<Fresh[]> {
  const staff = await requireStaff();
  const since = new Date(Date.now() - 864e5).toISOString();
  return db<Fresh[]>(
    `bookings?source=in.(web,mobile)&status=in.(confirmed,stored,collected)&created_at=gte.${since}${ownShops(staff)}&${SELECT},locations(name)&order=created_at.desc&limit=50`,
  );
}
