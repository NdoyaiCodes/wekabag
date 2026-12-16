/** Simple bar chart; highlighted bars are lime. */
export function Bars({ values, labels, mark, label }: { values: number[]; labels: string[]; mark?: (i: number) => boolean; label: string }) {
  const max = Math.max(...values, 1);
  return (
    <div className="chart" role="img" aria-label={`${label}: ${values.map((v, i) => `${labels[i]} ${v}`).join(", ")}`}>
      {values.map((v, i) => (
        <span key={i} title={`${labels[i]}: ${v}`}>
          <b>{values.length <= 16 && v ? v : ""}</b>
          <i className={mark?.(i) ? "f" : ""} style={{ height: `${(v / max) * 100}%` }} />
          <small>{labels[i]}</small>
        </span>
      ))}
    </div>
  );
}

export function Gauge({ percent, label }: { percent: number; label: string }) {
  return (
    <svg className="gauge" viewBox="0 0 120 70" role="img" aria-label={label}>
      <path d="M12 62a48 48 0 0196 0" className="track" />
      <path d="M12 62a48 48 0 0196 0" className="fill" pathLength={100} strokeDasharray={`${Math.min(percent, 100)} 100`} />
      <text x="60" y="62" textAnchor="middle">{percent}%</text>
    </svg>
  );
}
