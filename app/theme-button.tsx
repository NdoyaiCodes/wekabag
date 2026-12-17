"use client";

import Icon from "./icons";

/** Changes the whole screen's look with a soft cross-fade. */
export function blend(change: () => void) {
  if (document.startViewTransition) document.startViewTransition(change);
  else change();
}

export function setTheme(theme: "dark" | "light") {
  blend(() => document.documentElement.classList.toggle("light", theme === "light"));
  document.cookie = `theme=${theme}; path=/; max-age=31536000; samesite=lax`;
}

export default function ThemeButton() {
  return (
    <button
      type="button"
      className="icon"
      aria-label="Switch between light and dark"
      onClick={() => setTheme(document.documentElement.classList.contains("light") ? "dark" : "light")}
    >
      <Icon name="sun" />
    </button>
  );
}
