import { db } from "@/lib/server";
import { requireStaff } from "@/lib/staff";
import type { Chat } from "@/lib/chat";
import Shell from "../shell";
import Desk from "./desk";
import { ready } from "./ready";

export const metadata = { title: "Messages: Wekabag", robots: { index: false } };

export default async function Messages({ searchParams }: { searchParams: Promise<{ b?: string }> }) {
  const staff = await requireStaff();
  const code = String((await searchParams).b ?? "");
  const [chats, found] = await Promise.all([db<Chat[]>("rpc/inbox", {}), ready(code, staff)]);
  // "Message customer" on a booking opens that person's chat, even when it is still empty
  const asked = found?.asked.message_consent ? found.asked : null;
  const start = asked && (chats.find((c) => c.phone === asked.phone) ?? {
    phone: asked.phone, name: asked.customer_name, code, body: "", incoming: false, status: "", at: "", last_in: null, unread: 0,
  });
  return (
    <Shell staff={staff} active="messages">
      <Desk key={code} first={chats} start={start} given={asked && found && { step: found.step, messages: found.messages }} />
    </Shell>
  );
}
