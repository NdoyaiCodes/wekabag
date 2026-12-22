"use server";

import { redirect } from "next/navigation";
import { normalisePhone } from "@/lib/booking";
import { checkPassword, codeHash, currentCustomer, endSession, hashPassword, newCode, sendCode, startSession } from "@/lib/customer";
import { allow, db, linkToken } from "@/lib/server";

export type Step = { error?: string; phone?: string; sent?: boolean; done?: string; code?: string };

/** Step 1 sends a code; step 2 checks it. Or phone and password in one go. */
export async function signIn(_previous: Step, form: FormData): Promise<Step> {
  const phone = normalisePhone(String(form.get("phone") ?? ""));
  if (!phone) return { error: "Enter your phone number, for example 0712 345 678." };
  const code = String(form.get("code") ?? "").replace(/\D/g, "");
  const password = String(form.get("password") ?? "");

  if (password) {
    // per visitor and per phone, so nobody can try many passwords on one account
    if (!(await allow("customer_password", 10, "15 minutes")) || !(await db<boolean>("rpc/allow_hit", { p_key: `password:${phone}`, p_max: 5, p_window: "15 minutes" }))) {
      return { error: "Too many tries. Wait 15 minutes, or sign in with a code." };
    }
    const [row] = await db<{ id: string; password_hash: string | null; session_version: number }[]>(`customers?phone=eq.${encodeURIComponent(phone)}&select=id,password_hash,session_version`);
    if (!row || !(await checkPassword(password, row.password_hash))) return { error: "That phone number and password don't match." };
    await startSession(row.id, row.session_version);
    redirect("/account");
  }

  if (!code) {
    if (!(await allow("customer_code", 6, "15 minutes"))) return { error: "Too many codes asked for. Wait 15 minutes." };
    const fresh = newCode();
    const started = await db<{ ok?: boolean; error?: string }>("rpc/start_code", { p_phone: phone, p_hash: codeHash(phone, fresh) });
    if (!started.ok) return { error: "Too many codes for this number. Wait 15 minutes." };
    if (!(await sendCode(phone, fresh))) return { error: "We couldn't send a code to that number yet. Sign-in by code is still being set up." };
    return { phone: String(form.get("phone")), sent: true };
  }

  if (!(await allow("customer_try", 20, "15 minutes"))) return { error: "Too many tries. Wait 15 minutes.", phone: String(form.get("phone")), sent: true };
  const result = await db<{ id?: string; version?: number; error?: string }>("rpc/use_code", { p_phone: phone, p_hash: codeHash(phone, code) });
  if (!result.id) return { phone: String(form.get("phone")), sent: result.error === "wrong", error: result.error === "wrong" ? "That code is not right. Check the WhatsApp message." : "That code has ended. Ask for a new one." };
  await startSession(result.id, result.version!);
  redirect("/account");
}

/** A Google or Apple account confirms a phone with a WhatsApp code, so its bookings can be shown. */
export async function linkPhone(_previous: Step, form: FormData): Promise<Step> {
  const me = await currentCustomer();
  if (!me) redirect("/account");
  const typed = String(form.get("phone") ?? "");
  const phone = normalisePhone(typed);
  if (!phone) return { error: "Enter your phone number, for example 0712 345 678." };
  const code = String(form.get("code") ?? "").replace(/\D/g, "");
  if (!code) {
    if (!(await allow("customer_code", 6, "15 minutes"))) return { error: "Too many codes asked for. Wait 15 minutes." };
    const fresh = newCode();
    const started = await db<{ ok?: boolean }>("rpc/start_code", { p_phone: phone, p_hash: codeHash(phone, fresh) });
    if (!started.ok) return { error: "Too many codes for this number. Wait 15 minutes." };
    if (!(await sendCode(phone, fresh))) return { error: "We couldn't send a code to that number yet. Sign-in by code is still being set up." };
    return { phone: typed, sent: true };
  }
  if (!(await allow("customer_try", 20, "15 minutes"))) return { error: "Too many tries. Wait 15 minutes.", phone: typed, sent: true };
  const result = await db<{ id?: string; version?: number; error?: string }>("rpc/link_phone", { p_customer: me.id, p_phone: phone, p_hash: codeHash(phone, code) });
  if (!result.id) return { phone: typed, sent: result.error === "wrong", error: result.error === "wrong" ? "That code is not right. Check the WhatsApp message." : "That code has ended. Ask for a new one." };
  await startSession(result.id, result.version!);
  redirect("/account");
}

export async function saveDetails(_previous: Step, form: FormData): Promise<Step> {
  const me = await currentCustomer();
  if (!me) redirect("/account");
  await db("rpc/save_customer", { p_customer: me.id, p_name: String(form.get("name") ?? ""), p_id_type: String(form.get("id_type") ?? "") });
  return { done: "Saved." };
}

export async function savePassword(_previous: Step, form: FormData): Promise<Step> {
  const me = await currentCustomer();
  if (!me) redirect("/account");
  const password = String(form.get("password") ?? "");
  if (form.get("remove") === "on") {
    await startSession(me.id, await db<number>("rpc/set_customer_password", { p_customer: me.id, p_hash: null }));
    return { done: "Password removed. Sign in with a WhatsApp code." };
  }
  if (password.length < 10 || password.length > 200) return { error: "Use at least 10 characters." };
  // other devices are signed out; this one stays in
  await startSession(me.id, await db<number>("rpc/set_customer_password", { p_customer: me.id, p_hash: await hashPassword(password) }));
  return { done: "Password saved. Other devices were signed out." };
}

export async function signOut(everywhere: boolean) {
  const me = await currentCustomer();
  if (me && everywhere) await db("rpc/sign_out_customer", { p_customer: me.id });
  await endSession();
  redirect("/account");
}

export async function deleteAccount() {
  const me = await currentCustomer();
  if (me) await db("rpc/delete_customer", { p_customer: me.id });
  await endSession();
  redirect("/account?deleted=1");
}

/** Find a booking with its code and the phone it was made with; both must match. */
export async function findBooking(_previous: Step, form: FormData): Promise<Step> {
  if (!(await allow("find", 10, "15 minutes"))) return { error: "Too many tries. Wait 15 minutes." };
  const code = String(form.get("code") ?? "").trim().toUpperCase();
  const phone = normalisePhone(String(form.get("phone") ?? ""));
  const typed = { code, phone: String(form.get("phone") ?? "") }; // shown again, so a typo is quick to fix
  if (!/^[0-9A-F]{8}$/.test(code) || !phone) return { ...typed, error: "Enter the 8-character booking code and the phone number you booked with." };
  const [row] = await db<{ id: string; link_version: number }[]>(`bookings?code=eq.${code}&phone=eq.${encodeURIComponent(phone)}&select=id,link_version`);
  if (!row) return { ...typed, error: "No booking matches that code and phone number." };
  redirect(`/booking/${linkToken(row.id, row.link_version)}`);
}
