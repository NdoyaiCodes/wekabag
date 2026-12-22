"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { allow, db, env } from "@/lib/server";
import { currentStaff } from "@/lib/staff";
import { matchStep, newSecret, seal, TWO_STEP_PENDING, unseal } from "@/lib/totp";

const PENDING = TWO_STEP_PENDING;

async function ownerWithout() {
  const staff = await currentStaff();
  if (!staff) redirect("/staff/login");
  if (!staff.needsTwoStep) redirect("/staff");
  return staff;
}

/** Makes a new secret and keeps it, sealed, in a 10-minute cookie until a first code proves the app has it. */
export async function startTwoStep() {
  await ownerWithout();
  (await cookies()).set(PENDING, seal(newSecret(), env("LINK_SIGNING_KEY")), {
    httpOnly: true, secure: true, sameSite: "strict", path: "/staff/two-step", maxAge: 600,
  });
  redirect("/staff/two-step");
}

export async function confirmTwoStep(_previous: string, form: FormData): Promise<string> {
  const staff = await ownerWithout();
  if (!(await allow("two_step_setup", 10, "10 minutes"))) return "Too many tries. Wait 10 minutes and try again.";
  const jar = await cookies();
  const sealed = jar.get(PENDING)?.value;
  const secret = sealed ? unseal(sealed, env("LINK_SIGNING_KEY")) : null;
  if (!secret) return "This set-up ran out of time. Press Start again.";
  const step = matchStep(secret, String(form.get("code") ?? "").replace(/\s/g, ""));
  if (step === null) return "That code didn't match. Check the app shows Wekabag, then type the newest code.";
  if (!(await db<boolean>("rpc/set_two_step", { p_staff: staff.user_id, p_sealed: seal(secret, env("LINK_SIGNING_KEY")), p_step: step }))) {
    return "Two-step sign-in could not be turned on. Sign in again and retry.";
  }
  jar.delete({ name: PENDING, path: "/staff/two-step" });
  redirect("/staff");
}
