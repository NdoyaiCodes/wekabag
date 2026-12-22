"use client";

import { useActionState, useState } from "react";
import { manage, report, type Sent } from "./actions";
import { categories, severities, statuses } from "./labels";

/** Phone photos are shrunk to 1600 px JPEGs here; that also drops hidden details such as where a photo was taken. */
async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("photo"))), "image/jpeg", 0.8));
}

export function ReportForm({ code, bags, now }: { code?: string; bags: { id: number; label: string }[]; now: string }) {
  const [key, setKey] = useState(0);
  const [state, action, pending] = useActionState(async (previous: Sent, form: FormData) => {
    const photos = form.getAll("photo").filter((f): f is File => f instanceof File && f.size > 0);
    form.delete("photo");
    try {
      for (const photo of photos.slice(0, 3)) form.append("photo", await shrink(photo), "photo.jpg");
    } catch {
      return { error: "One of the photos couldn't be read. Try a different one." };
    }
    const result = await report(previous, form);
    if (result.done) setKey((k) => k + 1); // a fresh, empty form for the next one
    return result;
  }, {});
  return (
    <form action={action} className="form" key={key}>
      <label>What happened<select name="category" required defaultValue="">
        <option value="" disabled>Choose</option>
        {Object.entries(categories).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select></label>
      <label>How serious<select name="severity" required defaultValue="medium">
        {Object.entries(severities).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select></label>
      <label>When<input type="datetime-local" name="observed" required defaultValue={now} max={now} /></label>
      <label>Booking code (optional)<input name="code" maxLength={8} autoComplete="off" defaultValue={code} placeholder="AB12CD34" /></label>
      {bags.length > 0 && (
        <label>Which bag (optional)<select name="bag" defaultValue="">
          <option value="">Not one bag</option>
          {bags.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
        </select></label>
      )}
      <label>What you saw<textarea name="description" required minLength={10} maxLength={2000} rows={4} /></label>
      <label>What you did straight away (optional)<textarea name="action" maxLength={1000} rows={2} /></label>
      <label>Photos, up to 3 (optional)<input type="file" name="photo" accept="image/jpeg,image/png,image/webp" multiple /></label>
      <p className="muted">Photos are private: only staff at this shop can see them.</p>
      {state.error && <p className={state.done ? "notice" : "error"} role="alert">{state.error}</p>}
      {state.done && !state.error && <p className="notice" role="status">Reported. The owner can see it now.</p>}
      <button className="primary" disabled={pending}>{pending ? "Sending…" : "Report"}</button>
    </form>
  );
}

export function ManageForm({ id, status, resolution, mine }: { id: number; status: string; resolution: string | null; mine: boolean }) {
  const [state, action, pending] = useActionState(manage.bind(null, id), {} as Sent);
  return (
    <form action={action} className="form">
      <label>Status<select name="status" defaultValue={status}>
        {Object.entries(statuses).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select></label>
      <label className="check"><input type="checkbox" name="mine" defaultChecked={mine} /> I am handling this</label>
      <label>What was done (needed to resolve or close)<textarea name="resolution" maxLength={2000} rows={2} defaultValue={resolution ?? ""} /></label>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      {state.done && <p className="notice" role="status">Saved.</p>}
      <button className="secondary" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
    </form>
  );
}
