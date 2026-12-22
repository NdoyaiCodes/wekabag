"use client";

import { useState } from "react";

/** A system notification, where this browser allows one. Phones only allow them for installed apps. */
export function tell(text: string) {
  try {
    if (Notification.permission === "granted") return !!new Notification("Wekabag", { body: text });
  } catch {
    // not supported here: the message on the page is enough
  }
  return false;
}

/** Asks this browser for permission, then shows what a notice looks like. */
export function NotifyButton() {
  const [message, setMessage] = useState("");
  async function ask() {
    const allowed = "Notification" in window && (await Notification.requestPermission()) === "granted";
    setMessage(
      allowed && tell("Example: Amina K. is 30 minutes late to pick up 2 bags.") ? "On. An example was just sent."
      : "This browser does not allow them. Notices still show inside the dashboard.",
    );
  }
  return (
    <div>
      <button type="button" className="act" onClick={ask}>Also notify me on this computer</button>
      <p className="muted" role="status">{message}</p>
    </div>
  );
}
