import { cache } from "react";
import { db } from "@/lib/server";
import Badge from "./badge";

// shown in two menus, asked for once
const unread = cache(() => db<unknown[]>("messages?incoming=is.true&read_at=is.null&select=id&limit=99").catch(() => []));

/** How many customer messages nobody has opened yet. Never holds up or breaks the page around it. */
export default async function Unread() {
  return <Badge count={(await unread()).length} />;
}
