import { createHmac, timingSafeEqual } from "node:crypto";
import { readNotice } from "@/lib/chat";
import { db } from "@/lib/server";

const same = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b);

/** Meta's one-time check that this address is ours. */
export async function GET(request: Request) {
  const asked = new URL(request.url).searchParams;
  const secret = process.env.WHATSAPP_VERIFY_TOKEN;
  if (!secret || asked.get("hub.mode") !== "subscribe" || !same(Buffer.from(asked.get("hub.verify_token") ?? ""), Buffer.from(secret)))
    return new Response(null, { status: 403 });
  return new Response(asked.get("hub.challenge") ?? "", { headers: { "Content-Type": "text/plain" } });
}

/** New customer messages and delivery news. Nothing is read until Meta's signature has been checked. */
export async function POST(request: Request) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  const us = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const body = await request.text();
  const given = Buffer.from((request.headers.get("x-hub-signature-256") ?? "").replace(/^sha256=/, ""), "hex");
  if (!secret || !us || !same(given, createHmac("sha256", secret).update(body).digest())) return new Response(null, { status: 401 });
  try {
    const { received, news } = readNotice(JSON.parse(body), us);
    for (const m of received) await db("rpc/receive_message", { p_phone: m.phone, p_name: m.name, p_body: m.body, p_wa: m.id });
    for (const n of news) await db("rpc/message_news", { p_wa: n.id, p_status: n.status });
  } catch (error) {
    console.error("WhatsApp notice failed", error instanceof Error ? error.message : "");
    return new Response(null, { status: 500 }); // Meta tries again, and repeats are ignored
  }
  return new Response(null, { status: 200 });
}
