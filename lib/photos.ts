// Incident photos live in a private Supabase Storage bucket. Only the server, with the secret key, reads or writes them.
import "server-only";
import { randomUUID } from "node:crypto";
import { env } from "./server";

const BUCKET = "incident-photos";
export const MAX_BYTES = 1024 * 1024;
const kinds = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;

/** What the file really is, from its first bytes; the name and stated type are never trusted. */
export function sniff(bytes: Uint8Array): keyof typeof kinds | null {
  const at = (i: number, ...b: number[]) => b.every((v, k) => bytes[i + k] === v);
  if (at(0, 0xff, 0xd8, 0xff)) return "jpg";
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "png";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "webp";
  return null;
}

const url = (path: string) => `${env("SUPABASE_URL")}/storage/v1/object/${BUCKET}/${path}`;
const key = () => ({ apikey: env("SUPABASE_SECRET_KEY") });

/** Stores one photo under a random name. Returns its path and type, or null when it isn't an allowed image. */
export async function savePhoto(incident: number, bytes: Uint8Array): Promise<{ path: string; mime: string } | null> {
  const ext = bytes.length <= MAX_BYTES ? sniff(bytes) : null;
  if (!ext || !Number.isSafeInteger(incident)) return null;
  const path = `${incident}/${randomUUID()}.${ext}`;
  const res = await fetch(url(path), {
    method: "POST", headers: { ...key(), "Content-Type": kinds[ext], "x-upsert": "false" }, body: Buffer.from(bytes), signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Photo upload failed: ${res.status}`);
  return { path, mime: kinds[ext] };
}

export async function readPhoto(path: string): Promise<ArrayBuffer | null> {
  if (!/^\d+\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(path)) return null;
  const res = await fetch(url(path), { headers: key(), cache: "no-store", signal: AbortSignal.timeout(20_000) });
  return res.ok ? res.arrayBuffer() : null;
}
