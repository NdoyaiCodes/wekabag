import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { env } from "@/lib/server";
import { currentStaff } from "@/lib/staff";
import { appLink, TWO_STEP_PENDING as PENDING, unseal } from "@/lib/totp";
import Qr from "../../qr";
import { startTwoStep } from "./actions";
import ConfirmForm from "./form";

export const metadata = { title: "Two-step sign-in: Wekabag", robots: { index: false } };

/** Owners see money and settings, so they turn on two-step sign-in before anything else. */
export default async function TwoStep() {
  const staff = await currentStaff(); // not requireStaff: that sends owners here
  if (!staff) redirect("/staff/login");
  if (!staff.needsTwoStep) redirect("/staff");
  const sealed = (await cookies()).get(PENDING)?.value;
  const secret = sealed ? unseal(sealed, env("LINK_SIGNING_KEY")) : null;
  return (
    <main>
      <a className="logo" href="/">wekabag</a>
      <h1>Turn on two-step sign-in</h1>
      <p className="muted">You see money and settings, so signing in takes your password and a code from your phone. Use an authenticator app such as Google Authenticator, Microsoft Authenticator or 1Password.</p>
      {secret ? (
        <>
          <ol className="steps">
            <li>In the app, add an account and scan this code.</li>
            <li>Then type the 6 digits it shows.</li>
          </ol>
          <Qr text={appLink(secret, staff.name)} label="Code to scan with your authenticator app" />
          <p className="muted">Can&apos;t scan? Type this key into the app instead: <code>{secret.match(/.{1,4}/g)!.join(" ")}</code></p>
          <ConfirmForm />
        </>
      ) : (
        <form action={startTwoStep}><button className="primary">Start</button></form>
      )}
    </main>
  );
}
