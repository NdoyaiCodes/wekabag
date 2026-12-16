import LoginForm from "./form";

export const metadata = { title: "Staff sign in: Wekabag", robots: { index: false } };

export default function Login() {
  return (
    <main>
      <p className="logo">wekabag</p>
      <h1>Staff sign in</h1>
      <LoginForm />
    </main>
  );
}
