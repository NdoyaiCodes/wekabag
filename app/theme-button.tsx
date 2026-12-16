"use client";

import Icon from "./icons";

export function setTheme(theme: "dark" | "light") {
  document.documentElement.classList.toggle("light", theme === "light");
  document.cookie = `theme=${theme}; path=/; max-age=31536000; samesite=lax`;
}

export default function ThemeButton({ label }: { label?: boolean }) {
  return (
    <button
      type="button"
      className={label ? "secondary" : "icon"}
      aria-label={label ? undefined : "Switch between light and dark"}
      onClick={() => setTheme(document.documentElement.classList.contains("light") ? "dark" : "light")}
    >
      {label ? "Switch light or dark" : <Icon name="sun" />}
    </button>
  );
}
