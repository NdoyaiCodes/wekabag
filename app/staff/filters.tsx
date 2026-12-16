"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

/** Tabs on larger screens, a dropdown on phones. */
export default function Filters({ label, base, options, active }: { label: string; base: string; options: Record<string, string>; active: string | null }) {
  const router = useRouter();
  return (
    <>
      <nav className="filters tabs" aria-label={label}>
        {Object.entries(options).map(([key, name]) => (
          <Link key={key} href={`${base}?view=${key}`} aria-current={active === key ? "page" : undefined}>{name}</Link>
        ))}
      </nav>
      <select className="pickone" aria-label={label} value={active ?? ""} onChange={(e) => router.push(`${base}?view=${e.target.value}`)}>
        {active === null && <option value="" disabled>Choose a list</option>}
        {Object.entries(options).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
    </>
  );
}
