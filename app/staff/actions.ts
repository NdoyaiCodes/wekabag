"use server";

import { redirect } from "next/navigation";
import { allow } from "@/lib/server";
import { signIn, signOut } from "@/lib/staff";

export async function login(_previous: string, form: FormData): Promise<string> {
  const email = String(form.get("email") ?? "").trim().toLowerCase().slice(0, 254);
  const password = String(form.get("password") ?? "").slice(0, 200);
  if (!email || !password) return "Enter your email and password.";
  if (!(await allow("login", 8, "10 minutes"))) return "Too many tries. Wait 10 minutes and try again.";
  // one message for every failure, so nobody can learn which emails exist
  if (!(await signIn(email, password))) return "That email and password don't match a staff account.";
  redirect("/staff");
}

export async function logout() {
  await signOut();
  redirect("/staff/login");
}
