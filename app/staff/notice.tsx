"use client";

import { useEffect, useState } from "react";

/** A system notification, where this browser allows one. Phones only allow them for installed apps. */
export function tell(text: string) {
  try {
    if (Notification.permission === "granted") return !!new Notification("Wekabag", { body: text });
  } catch {
    // not supported here: the message on the page is enough
  }
  return false;
}

/** Slides in once per warning on this device, then eases away. The bell keeps its dot. */
export default function Notice({ id, text }: { id: string; text: string }) {
  const [state, setState] = useState<"" | "in" | "out">("");
  useEffect(() => {
    if (localStorage.getItem("told") === id) return;
    localStorage.setItem("told", id);
    tell(text);
    setState("in");
    const away = setTimeout(() => setState("out"), 12_000);
    return () => clearTimeout(away);
  }, [id, text]);
  return (
    <>
      <i className="warnflag" hidden />
      {state && (
        <div className={`toast ${state}`} role="alert" onAnimationEnd={() => state === "out" && setState("")}>
          <span><strong>{text}</strong><small>From the forecast, not an official warning.</small></span>
          <button type="button" className="act" onClick={() => setState("out")}>Close</button>
        </div>
      )}
    </>
  );
}

/** Asks this browser for permission, then shows what a warning looks like. */
export function NotifyButton() {
  const [message, setMessage] = useState("");
  async function ask() {
    const allowed = "Notification" in window && (await Notification.requestPermission()) === "granted";
    setMessage(
      allowed && tell("Example: Thunderstorm expected today around 16:00.") ? "On. An example was just sent."
      : "This browser does not allow them. Warnings will still show inside the dashboard.",
    );
  }
  return (
    <div>
      <button type="button" className="act" onClick={ask}>Also notify me on this computer</button>
      <p className="muted" role="status">{message}</p>
    </div>
  );
}
