"use server";

import { redirect } from "next/navigation";
import { allow } from "@/lib/server";
import { confirmCode, signIn, signOut } from "@/lib/staff";

/** code: the password was right and the authenticator code comes next. */
export type LoginState = { error: string; code?: boolean };

export async function login(_previous: LoginState, form: FormData): Promise<LoginState> {
  if (form.has("code")) {
    const code = String(form.get("code")).replace(/\s/g, "").slice(0, 6);
    if (!(await allow("login", 8, "10 minutes"))) return { error: "Too many tries. Wait 10 minutes and try again.", code: true };
    if (!(await confirmCode(code))) return { error: "That code didn't work. Type the newest one, or start again if it's been more than 5 minutes.", code: true };
    redirect("/staff");
  }
  const email = String(form.get("email") ?? "").trim().toLowerCase().slice(0, 254);
  const password = String(form.get("password") ?? "").slice(0, 200);
  if (!email || !password) return { error: "Enter your email and password." };
  if (!(await allow("login", 8, "10 minutes"))) return { error: "Too many tries. Wait 10 minutes and try again." };
  const result = await signIn(email, password);
  // one message for every failure, so nobody can learn which emails exist
  if (!result) return { error: "That email and password don't match a staff account." };
  if (result === "code") return { error: "", code: true };
  redirect("/staff");
}

export async function logout() {
  await signOut();
  redirect("/staff/login");
}
