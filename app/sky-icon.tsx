import type { Sky } from "@/lib/metar";

/** A small moving weather picture: a turning sun, the sun behind a cloud, or rain falling from one. */
export default function SkyIcon({ sky }: { sky: Sky }) {
  const cloud = <path className="cloud" d="M7 18h10.5a3.5 3.5 0 0 0 .4-7 5 5 0 0 0-9.6-1.2A3.8 3.8 0 0 0 7 18Z" />;
  const sun = (x: number, y: number, r: number) => (
    <g className="sun" style={{ transformOrigin: `${x}px ${y}px` }}>
      <circle cx={x} cy={y} r={r} />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <line key={a} x1={x} y1={y - r - 1.6} x2={x} y2={y - r - 3.2} transform={`rotate(${a} ${x} ${y})`} />
      ))}
    </g>
  );
  return (
    <svg className={`skyicon ${sky}`} viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {sky === "clear" && sun(12, 12, 4.2)}
      {(sky === "some" || sky === "cloud") && <>{sun(9, 8, 3)}{cloud}</>}
      {sky === "fog" && <>{cloud}<path className="mist" d="M5 21h11M8 23h10" /></>}
      {(sky === "rain" || sky === "storm" || sky === "snow") && (
        <>
          <path className="cloud" d="M7 14h10.5a3.5 3.5 0 0 0 .4-7 5 5 0 0 0-9.6-1.2A3.8 3.8 0 0 0 7 14Z" />
          {[8, 12, 16].map((x, i) => <line key={x} className="drop" x1={x} y1="17" x2={x - 1} y2="19.5" style={{ animationDelay: `${i * 0.35}s` }} />)}
          {sky === "storm" && <path className="bolt" d="M12.5 15 10.5 19h3l-2 4" />}
        </>
      )}
    </svg>
  );
}
