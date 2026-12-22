import { readPhoto } from "@/lib/photos";
import { db } from "@/lib/server";
import { currentStaff, worksAt } from "@/lib/staff";

/** A photo is only ever sent to signed-in staff of that shop, and never cached. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await currentStaff();
  const { id } = await params;
  const none = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!staff || staff.needsTwoStep || !/^\d{1,15}$/.test(id)) return none();
  const [photo] = await db<{ path: string; mime: string; incidents: { location_id: number } }[]>(
    `incident_photos?id=eq.${id}&select=path,mime,incidents(location_id)`);
  if (!photo || !worksAt(staff, photo.incidents.location_id)) return none();
  const bytes = await readPhoto(photo.path);
  if (!bytes) return none();
  return new Response(bytes, { headers: {
    "Content-Type": photo.mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'", "Content-Disposition": "inline",
  } });
}
