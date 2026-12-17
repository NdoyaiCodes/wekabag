"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { blend, setTheme } from "../theme-button";

/** One choice out of a few, remembered on this device. */
export default function Choice({ name, title, hint, options, initial, children }: {
  name: "theme" | "motion" | "glass" | "sky" | "fx" | "warn"; title: string; hint: string; options: [string, string][]; initial: string; children?: React.ReactNode;
}) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  function pick(next: string, from: Element) {
    setValue(next);
    if (name === "theme") return setTheme(next as "dark" | "light", from);
    document.cookie = `${name}=${next}; path=/; max-age=31536000; samesite=lax`;
    if (name === "glass") blend(() => options.forEach(([key]) => document.documentElement.classList.toggle(key, key === next)));
    else {
      if (name === "motion") document.documentElement.classList.toggle("still", next === "off");
      router.refresh(); // the page behind a pop-up changes at once
    }
  }
  return (
    <fieldset className="card choice">
      <legend>{title}</legend>
      <p className="muted">{hint}</p>
      <div className="filters">
        {options.map(([key, label]) => (
          <label key={key}><input type="radio" name={name} checked={value === key} onChange={(e) => pick(key, e.currentTarget.parentElement!)} />{label}</label>
        ))}
      </div>
      {children}
    </fieldset>
  );
}
