/** Done: the ring closes, the tick is drawn, then one soft ripple. */
export default function Tick() {
  return (
    <svg className="tick" viewBox="0 0 48 48" aria-hidden="true">
      <circle className="halo" cx="24" cy="24" r="20" />
      <circle cx="24" cy="24" r="20" pathLength={1} />
      <path d="M15 25l6.5 6.5L33.5 18" pathLength={1} />
    </svg>
  );
}
