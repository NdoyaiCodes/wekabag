"use client";

import { useRef, useState } from "react";
import Decode from "./decode";
import { useGrow } from "./pop";
import Tick from "./tick";

/** Sends a shop's directions from the staff member's own WhatsApp or email app. Nothing is sent until they press send there. */
export default function Share({ name, text }: { name: string; text: string }) {
  const { inner, show, hide, props } = useGrow();
  const button = useRef<HTMLButtonElement>(null);
  const [copied, setCopied] = useState(false);
  return (
    <>
      <button ref={button} type="button" className="act" aria-label={`Share directions to ${name}`} onClick={() => { setCopied(false); show(button.current); }}>Share</button>
      <dialog {...props} className="pop share" aria-label={`Share directions to ${name}`}>
        <div ref={inner}>
          <button type="button" className="icon shut" aria-label="Close" onClick={hide}>
            <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
          <h1><Decode>Share directions</Decode></h1>
          <p className="notice">{text}</p>
          <div className="shareways">
            <a className="primary" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
            <a className="secondary" href={`mailto:?subject=${encodeURIComponent(`How to find ${name}`)}&body=${encodeURIComponent(text)}`}>Email</a>
            <button type="button" className="secondary" onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}><span className="saved" role="status">{copied ? <><Tick /> Copied</> : "Copy"}</span></button>
          </div>
          <p className="muted">You choose the customer in WhatsApp or your email app.</p>
        </div>
      </dialog>
    </>
  );
}
