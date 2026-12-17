import { cache } from "react";
import { db } from "@/lib/server";

// shown in two menus, asked for once
const unread = cache(() => db<unknown[]>("messages?incoming=is.true&read_at=is.null&select=id&limit=99").catch(() => []));

/** How many customer messages nobody has opened yet. Never holds up or breaks the page around it. */
export default async function Unread() {
  const rows = await unread();
  return rows.length > 0 && <b className="badge" aria-label={`${rows.length} unread`}>{rows.length}</b>;
}
