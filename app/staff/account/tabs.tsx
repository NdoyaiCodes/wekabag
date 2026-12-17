"use client";

import { useState } from "react";

/** One group of settings at a time. The others stay in place, so half-typed changes are not lost. */
export default function Tabs({ groups }: { groups: [string, React.ReactNode][] }) {
  const [open, setOpen] = useState(groups[0][0]);
  return (
    <>
      <div className="filters tabs" role="group" aria-label="Settings">
        {groups.map(([name]) => <button key={name} type="button" aria-pressed={open === name} onClick={() => setOpen(name)}>{name}</button>)}
      </div>
      <select className="pickone" aria-label="Settings" value={open} onChange={(e) => setOpen(e.target.value)}>
        {groups.map(([name]) => <option key={name}>{name}</option>)}
      </select>
      <div className="panels">
        {groups.map(([name, content]) => <section key={name} className="pair" aria-label={name} hidden={open !== name}>{content}</section>)}
      </div>
    </>
  );
}
