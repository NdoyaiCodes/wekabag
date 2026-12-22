"use client";

import { calm, ink } from "@/lib/motion";
import Icon from "./icons";

/** Changes the whole screen's look with a soft cross-fade. */
export function blend(change: () => void) {
  if (document.startViewTransition) document.startViewTransition(change);
  else change();
}

let wipes = 0;
/** The new colours spill out of the control that was pressed, like ink. */
export function setTheme(theme: "dark" | "light", from: Element) {
  const root = document.documentElement;
  const change = () => { root.classList.toggle("light", theme === "light"); };
  if (!document.startViewTransition || calm()) blend(change);
  else {
    const { x, y, width, height } = from.getBoundingClientRect();
    const [cx, cy] = [x + width / 2, y + height / 2];
    const frames = ink(cx, cy, Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy)));
    const mine = ++wipes;
    root.classList.add("wiping");
    const show = document.startViewTransition(change);
    show.ready.then(() => root.animate({ clipPath: frames }, { duration: 950, pseudoElement: "::view-transition-new(root)" })).catch(() => {}); // pressed again: the next wipe takes over
    show.finished.finally(() => { if (mine === wipes) root.classList.remove("wiping"); });
  }
  document.cookie = `theme=${theme}; path=/; max-age=31536000; samesite=lax`;
}

export default function ThemeButton() {
  return (
    <button
      type="button"
      className="icon theme"
      aria-label="Switch between light and dark"
      onClick={(e) => setTheme(document.documentElement.classList.contains("light") ? "dark" : "light", e.currentTarget)}
    >
      <span className="sun"><Icon name="sun" /></span><span className="moon"><Icon name="moon" /></span>
    </button>
  );
}
