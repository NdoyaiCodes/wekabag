"use server";

import type { Chat, Message } from "@/lib/chat";
import { allow, db, env } from "@/lib/server";
import { requireStaff } from "@/lib/staff";
import { ready, type Ready } from "./ready";

const isPhone = (phone: unknown): phone is string => typeof phone === "string" && /^\+[1-9]\d{7,14}$/.test(phone);

export type Desk = { chats: Chat[]; thread: Message[] };

/** The chat list and one open chat. Actions, not links, so phone numbers stay out of web addresses. */
export async function look(phone: string | null): Promise<Desk> {
  await requireStaff();
  if (!isPhone(phone)) return { chats: await db<Chat[]>("rpc/inbox", {}), thread: [] };
  await db("rpc/read_chat", { p_phone: phone });
  const [chats, newest] = await Promise.all([
    db<Chat[]>("rpc/inbox", {}),
    db<Message[]>(`messages?phone=eq.${encodeURIComponent(phone)}&select=id,body,incoming,status,created_at&order=id.desc&limit=100`),
  ]);
  return { chats, thread: newest.reverse() };
}

/** The ready-made messages for the booking behind an open chat. */
export async function drafts(code: string): Promise<Ready | null> {
  const found = await ready(String(code), await requireStaff());
  return found && { step: found.step, messages: found.messages };
}

const problems: Record<string, string> = {
  closed: "WhatsApp only allows replies within 24 hours of the customer's last message.",
  no_consent: "This customer has not agreed to messages.",
};

export async function reply(phone: string, text: string): Promise<{ error?: string }> {
  const staff = await requireStaff();
  const body = String(text).trim();
  if (!isPhone(phone) || !body) return { error: "Write a message first." };
  if (body.length > 4096) return { error: "That message is too long for WhatsApp." };
  if (!(await allow("chat", 30, "1 minute"))) return { error: "Too many messages at once. Wait a minute." };

  // demo rule: a real message only ever goes to the one approved test number; the rest are saved and marked "Not sent (demo)"
  const real = isTest(phone);
  const saved = await db<{ id?: number; error?: string }>("rpc/add_reply", { p_phone: phone, p_staff: staff.user_id, p_body: body, p_send: real });
  if (!saved.id) return { error: problems[saved.error ?? ""] ?? "The message could not be saved." };
  if (!real) return {};

  const sent = await send(phone, body);
  await db("rpc/reply_sent", { p_id: saved.id, p_wa: sent });
  return sent ? {} : { error: "WhatsApp did not accept the message. It is marked as not sent." };
}

/** Sends one WhatsApp text; WhatsApp's id for it, or null if it was refused or unreachable. */
async function send(phone: string, body: string): Promise<string | null> {
  let sent: string | null = null;
  try {
    const res = await fetch(`https://graph.facebook.com/v27.0/${env("WHATSAPP_PHONE_NUMBER_ID")}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env("WHATSAPP_ACCESS_TOKEN")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: phone.slice(1), type: "text", text: { body } }),
      signal: AbortSignal.timeout(10_000),
    });
    const answer = await res.json();
    sent = answer.messages?.[0]?.id ?? null;
    if (!sent) console.error("WhatsApp refused a message", answer.error?.code);
  } catch {
    console.error("WhatsApp could not be reached");
  }
  return sent;
}

const isTest = (phone: string) => phone.slice(1) === process.env.WHATSAPP_TEST_TO?.replace(/\D/g, "");

/** Owner only: send a failed message again. In the demo only the test number gets real messages. */
export async function retry(id: number): Promise<{ error?: string }> {
  const staff = await requireStaff();
  if (staff.role !== "owner" || !Number.isSafeInteger(id) || id < 1) return { error: "Only the owner can do this." };
  if (!(await allow("retry", 20, "1 minute"))) return { error: "Too many tries at once. Wait a minute." };
  const r = await db<{ ok?: boolean; phone?: string; body?: string; error?: string }>("rpc/retry_message", { p_staff: staff.user_id, p_id: id });
  if (!r.ok || !r.phone || !r.body) return { error: r.error === "too_many" ? "Tried 5 times already. Call the customer instead." : "That message can't be sent again." };
  const sent = isTest(r.phone) ? await send(r.phone, r.body) : null;
  await db("rpc/reply_sent", { p_id: id, p_wa: sent });
  return sent ? {} : { error: isTest(r.phone) ? "WhatsApp refused it again." : "Demo: only the test number gets real messages, so it stays not sent." };
}
