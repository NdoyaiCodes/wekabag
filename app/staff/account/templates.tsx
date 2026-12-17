"use client";

import { startTransition, useOptimistic, useRef, useState } from "react";
import { fields, fill, steps, type Facts, type Template } from "@/lib/chat";
import { usePop } from "../pop";
import { toast } from "../toast";
import { chooseTemplate, deleteTemplate, saveTemplate, type Saved } from "./actions";
import Save from "./save";

type Words = { name: string; body: string };
const blank: Words = { name: "", body: "Hello {name},\n\n\n{staff}, {branch} branch, Wekabag (demo)" };

/** The messages for each step of the customer's journey: choose one, read and edit it in place, add or delete. */
export default function Templates({ templates, example, editable }: { templates: Template[]; example: Facts; editable: boolean }) {
  const { refresh } = usePop();
  const [step, setStep] = useState<string>(steps[0][0]);
  const [open, setOpen] = useState<string | null>(null); // one at a time
  const [edits, setEdits] = useState<Record<string, Words>>({});
  const [chosen, setChosen] = useOptimistic(Object.fromEntries(templates.filter((t) => t.chosen).map((t) => [t.step, t.id])), (now, t: Template) => ({ ...now, [t.step]: t.id }));
  const here = templates.filter((t) => t.step === step);
  const key = (t: Template) => String(t.id);
  const words = (t: Template): Words => edits[key(t)] ?? t;
  const adding = `new-${step}`;

  function send(action: typeof chooseTemplate, t: Template) {
    const form = new FormData();
    form.set("id", key(t));
    startTransition(async () => {
      if (action === chooseTemplate) setChosen(t);
      const result: Saved = await action({}, form).catch(() => ({ error: "Could not save. Check the connection and try again." }));
      toast(result.error ?? result.done ?? "Saved.", result.error ? { icon: "bell" } : {});
      if (action === deleteTemplate && !result.error) forget(key(t));
      refresh();
    });
  }
  const forget = (id: string) => { setOpen((now) => (now === id ? null : now)); setEdits(({ [id]: _, ...rest }) => rest); };
  const editor = (id: string, value: Words, t?: Template) => (
    <Editor id={id} step={step} template={t} value={value} editable={editable}
      onDelete={t && here.length > 1 ? () => send(deleteTemplate, t) : undefined} onChange={(next) => setEdits((now) => ({ ...now, [id]: next }))} onDone={() => forget(id)} />
  );

  const shown = open === adding ? edits[adding] ?? blank : words(here.find((t) => key(t) === open) ?? here.find((t) => t.id === chosen[step]) ?? here[0]);
  const [, name, hint] = steps.find(([k]) => k === step)!;
  return (
    <>
      <div className="journey">
        <div className="filters tabs" role="group" aria-label="Step in the customer's journey">
          {steps.map(([k, label]) => <button key={k} type="button" aria-pressed={step === k} onClick={() => { setStep(k); setOpen(null); }}>{label}</button>)}
        </div>
        <select className="pickone" aria-label="Step in the customer's journey" value={step} onChange={(e) => { setStep(e.target.value); setOpen(null); }}>
          {steps.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
      </div>
      <div className={open ? "card opened" : "card"}>
        <h2>{name} messages</h2>
        <p className="muted">{hint} {editable ? "The one you choose is filled in when you press Message customer." : "The owner can change these."}</p>
        <ul className="tpls">
          {templates.map((t) => {
            const id = key(t), on = open === id, { name, body } = words(t);
            return (
              <li key={id} className={on ? "tpl on" : "tpl"} hidden={t.step !== step}>
                <div className="tplhead">
                  <label>
                    <input type="radio" name={`use-${t.step}`} checked={chosen[t.step] === t.id} disabled={!editable} onChange={() => send(chooseTemplate, t)} />
                    <span><strong>{name || "No name"}</strong><span className="muted">{fill(body, example).replace(/\s+/g, " ")}</span></span>
                  </label>
                  <button type="button" className="act more" aria-expanded={on} aria-controls={`tpl-${id}`} aria-label={`${on ? "Close" : "Read more of"} ${name}`} onClick={() => setOpen(on ? null : id)}>{on ? "Close" : "Read more"}</button>
                </div>
                <div className="tplbody" id={`tpl-${id}`} inert={!on}><div>{editor(id, { name, body }, t)}</div></div>
              </li>
            );
          })}
          {open === adding && <li className="tpl on"><div className="tplbody"><div>{editor(adding, edits[adding] ?? blank)}</div></div></li>}
        </ul>
        {editable && here.length < 8 && (!open || open === adding) && <button type="button" className="secondary addtpl" aria-expanded={open === adding} onClick={() => setOpen(open === adding ? null : adding)}>{open === adding ? "Cancel" : "+ Add a message"}</button>}
      </div>
      <div className="card preview">
        <h2>What the customer gets</h2>
        <p className="bubble">{fill(shown.body, example) || "Nothing written yet."}</p>
        <p className="muted">An example. Each customer gets their own details, and a line with nothing to show is left out.</p>
      </div>
    </>
  );
}

function Editor({ id, step, template, value, editable, onChange, onDone, onDelete }: {
  id: string; step: string; template?: Template; value: Words; editable: boolean; onChange: (next: Words) => void; onDone: () => void; onDelete?: () => void;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  const [sure, setSure] = useState(false);
  async function save(previous: Saved, form: FormData) {
    const result = await saveTemplate(previous, form);
    if (!result.error) onDone();
    return result;
  }
  function add(field: string) {
    const area = box.current!;
    area.focus();
    area.setRangeText(`{${field}}`, area.selectionStart, area.selectionEnd, "end");
    area.dispatchEvent(new Event("input", { bubbles: true })); // the same as typing it
  }
  if (!editable) return <p className="wording">{value.body}</p>;
  return (
    <Save action={save} label={template ? "Save" : "Add message"} className="editor">
      <input type="hidden" name="step" value={step} />
      {template && <input type="hidden" name="id" value={template.id} />}
      <label className="named">Name<input name="name" required maxLength={40} autoComplete="off" placeholder="Only you see this" value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} /></label>
      <textarea ref={box} id={`body-${id}`} name="body" aria-label="Message" required maxLength={1000} value={value.body} onChange={(e) => onChange({ ...value, body: e.target.value })} />
      <div className="fields" role="group" aria-label="Add a detail to the message">
        {Object.entries(fields).map(([field, label]) => <button key={field} type="button" className="act" onClick={() => add(field)}>+ {label}</button>)}
      </div>
      {onDelete && <button type="button" className="secondary bad" onBlur={() => setSure(false)} onClick={() => (sure ? onDelete() : setSure(true))}>{sure ? "Yes, delete it" : "Delete"}</button>}
    </Save>
  );
}
