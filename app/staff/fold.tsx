"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import Icon from "../icons";

const frame = () => document.querySelector(".app");

/** Folds the side menu to icons and opens it again. Each device remembers the choice. */
export function Fold() {
  function toggle() {
    const app = frame();
    if (!app) return;
    const folded = app.classList.contains("folded") || (matchMedia("(max-width: 1279px)").matches && !app.classList.contains("unfolded"));
    app.classList.toggle("folded", !folded);
    app.classList.toggle("unfolded", folded);
    document.cookie = `menu=${folded ? "open" : "folded"}; path=/; max-age=31536000; samesite=lax`;
  }
  return <button type="button" className="fold" aria-label="Fold or open the menu" onClick={toggle}><Icon name="left" /></button>;
}

/** Phones: the Menu button slides the whole menu in from the left. */
export function MenuButton() {
  return <button type="button" className="icon onphone" aria-label="Menu" onClick={() => frame()?.classList.add("sheet")}><Icon name="menu" /></button>;
}

/** The dark layer behind the phone menu: a tap on it, Escape or moving to another page closes the menu. */
export function Scrim() {
  const path = usePathname();
  useEffect(() => { frame()?.classList.remove("sheet"); }, [path]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") frame()?.classList.remove("sheet"); };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  return <div className="scrim" aria-hidden="true" onClick={() => frame()?.classList.remove("sheet")} />;
}
