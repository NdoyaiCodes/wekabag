/** Cards side by side, in a fixed order. */
export default function Sort({ className, items }: { name?: string; className: string; items: ({ id: string; label: string; node: React.ReactNode } | false)[] }) {
  return <div className={className}>{items.map((p) => p && <div key={p.id} className="slot" aria-label={p.label}>{p.node}</div>)}</div>;
}
