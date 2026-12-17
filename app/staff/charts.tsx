import CountUp from "./count-up";

/** Simple bar chart; highlighted bars are coloured, and a dashed line shows a goal. */
export function Bars({ values, labels, mark, label, goal }: { values: number[]; labels: string[]; mark?: (i: number) => boolean; label: string; goal?: number | null }) {
  const max = Math.max(...values, goal ?? 1);
  return (
    <div className="chart" role="img" aria-label={`${label}: ${values.map((v, i) => `${labels[i]} ${v}`).join(", ")}${goal ? `. Goal ${goal} a day` : ""}`}>
      {goal && <em style={{ "--at": goal / max } as React.CSSProperties}><b>Goal <CountUp value={goal} /></b></em>}
      {values.map((v, i) => (
        <span key={i} title={`${labels[i]}: ${v}`}>
          <b>{values.length <= 16 && v ? <CountUp value={v} /> : ""}</b>
          <i className={mark?.(i) ? "f" : ""} style={{ height: `${(v / max) * 100}%` }} />
          <small>{labels[i]}</small>
        </span>
      ))}
    </div>
  );
}

export function Gauge({ percent, label }: { percent: number; label: string }) {
  return (
    <span className="gauge" role="img" aria-label={label}>
      <svg viewBox="0 0 120 70" aria-hidden="true">
        <path d="M12 62a48 48 0 0196 0" className="track" />
        <path d="M12 62a48 48 0 0196 0" className="fill" pathLength={100} strokeDasharray={`${Math.min(percent, 100)} 100`} />
      </svg>
      <b><CountUp value={`${percent}%`} /></b>
    </span>
  );
}
