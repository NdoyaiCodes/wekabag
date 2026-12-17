"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import { usePop } from "../pop";
import { toast } from "../toast";
import type { Saved } from "./actions";

/** A settings form: says what happened, and warns before a pop-up with unsaved changes is closed. */
export default function Save({ action, label, quiet, clear, className, children }: {
  action: (previous: Saved, form: FormData) => Promise<Saved>; label: string; quiet?: boolean; clear?: boolean; className?: string; children?: React.ReactNode;
}) {
  const box = useRef<HTMLFormElement>(null);
  const { refresh } = usePop();
  const [touched, setTouched] = useState(false);
  const [{ error }, run, pending] = useActionState(async (previous: Saved, form: FormData) => {
    const result = await action(previous, form).catch(() => ({ error: "Could not save. Check the connection and try again." }) as Saved);
    if (!result.error) {
      setTouched(false);
      toast(result.done ?? "Saved.");
      if (clear) box.current?.reset();
      refresh(); // a pop-up shows what was just saved
    }
    return result;
  }, {});
  return (
    // sent by hand, because a plain form action empties the fields when something has to be corrected
    <form ref={box} className={className} onInput={() => setTouched(true)} data-unsaved={touched ? "" : undefined} onSubmit={(e) => { e.preventDefault(); const form = new FormData(e.currentTarget); startTransition(() => run(form)); }}>
      {children}
      <button className={quiet ? "secondary" : "primary"} disabled={pending}>{pending ? "Saving…" : label}</button>
      <p className={error ? "error" : "muted"} role="status">{error}</p>
    </form>
  );
}
