import { redirect } from "next/navigation";
import { currentStaff } from "@/lib/staff";
import LoginForm from "./form";

export const metadata = { title: "Staff sign in: Wekabag", robots: { index: false } };

export default async function Login() {
  if (await currentStaff()) redirect("/staff");
  return (
    <main>
      <a className="logo" href="/">wekabag</a>
      <h1>Staff sign in</h1>
      <LoginForm />
    </main>
  );
}
