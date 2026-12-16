"use client";

/** Slides open to show more, then brings the whole card into view. Opening one closes any other with the same name. */
export default function Reveal({ name, label, children }: { name: string; label: string; children: React.ReactNode }) {
  return (
    <details name={name} onToggle={(e) => {
      const { currentTarget: box } = e;
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (box.open) setTimeout(() => box.closest(".card")?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" }), calm ? 0 : 420);
    }}>
      <summary>{label}</summary>
      {children}
    </details>
  );
}
