import { db } from "@/lib/server";
import { requireStaff } from "@/lib/staff";
import type { Chat } from "@/lib/chat";
import Shell from "../shell";
import Desk from "./desk";

export const metadata = { title: "Messages: Wekabag", robots: { index: false } };

export default async function Messages({ searchParams }: { searchParams: Promise<{ b?: string }> }) {
  const staff = await requireStaff();
  const code = String((await searchParams).b ?? "");
  const [chats, asked] = await Promise.all([
    db<Chat[]>("rpc/inbox", {}),
    // "Message customer" on a booking opens that person's chat, even when it is still empty
    /^[0-9A-F]{8}$/.test(code) ? db<{ phone: string; customer_name: string }[]>(`bookings?code=eq.${code}&message_consent=is.true&select=phone,customer_name`) : [],
  ]);
  const start = asked[0] && (chats.find((c) => c.phone === asked[0].phone) ?? {
    phone: asked[0].phone, name: asked[0].customer_name, code, body: "", incoming: false, status: "", at: "", last_in: null, unread: 0,
  });
  return <Shell staff={staff} active="messages"><Desk key={code} first={chats} start={start ?? null} /></Shell>;
}
