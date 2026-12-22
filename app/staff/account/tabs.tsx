"use client";

import { useEffect, useState } from "react";

/** One group of settings at a time. The others stay in place, so half-typed changes are not lost. */
export default function Tabs({ groups }: { groups: [string, React.ReactNode][] }) {
  const [open, setOpen] = useState(groups[0][0]);
  // a link such as /staff/account#Team opens that group
  useEffect(() => {
    const asked = decodeURIComponent(location.hash.slice(1));
    if (groups.some(([name]) => name === asked)) setOpen(asked); // eslint-disable-line react-hooks/set-state-in-effect -- the address is only readable in the browser
  }, [groups]);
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
