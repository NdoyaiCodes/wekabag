"use client";

import { useState } from "react";
import Icon from "../icons";
import Decode from "./decode";
import Tick from "./tick";

/** Copies a short text with one tap. */
export default function Copy({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<"" | "Copied" | "Could not copy">("");
  async function copy() {
    setState(await navigator.clipboard.writeText(text).then(() => "Copied" as const, () => "Could not copy" as const));
    setTimeout(() => setState(""), 2000);
  }
  return (
    <button type="button" className="copy" aria-label={`Copy ${label} ${text}`} onClick={copy}>
      <strong><Decode>{text}</Decode></strong>{state === "Copied" ? <Tick /> : <Icon name="copy" />}<span role="status">{state}</span>
    </button>
  );
}
