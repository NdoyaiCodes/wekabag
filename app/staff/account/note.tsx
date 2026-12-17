"use client";

import { useState } from "react";
import { saveNote } from "./actions";
import Save from "./save";

/** The personal line in the thank-you message, with the whole message as the customer will see it. */
export default function Note({ shop, note, example, editable }: { shop: number; note: string; example: string; editable: boolean }) {
  const [text, setText] = useState(note);
  return (
    <>
      <div className="card">
        <h2>Thank-you note</h2>
        <p className="muted">After you check bags in, Message customer opens with this written for you. You can still change it before sending.</p>
        {editable ? (
          <Save action={saveNote} label="Save note">
            <input type="hidden" name="shop" value={shop} />
            <label>Your own line<textarea name="note" rows={3} required maxLength={300} value={text} onChange={(e) => setText(e.target.value)} /></label>
          </Save>
        ) : <p className="muted">The owner can change the wording.</p>}
      </div>
      <div className="card">
        <h2>What the customer gets</h2>
        <p className="bubble">{example.replace("{note}", () => text)}</p>
      </div>
    </>
  );
}
