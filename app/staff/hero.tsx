"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { hourOf, sceneFor } from "@/lib/stats";

const choices = ["auto", "day", "evening", "night"];
const title = (s: string) => s[0].toUpperCase() + s.slice(1);

/** The city photo. Auto follows Nairobi time; the person can pin one instead. */
export default function Hero({ initial, hour, children }: { initial: string; hour: number; children: React.ReactNode }) {
  const [choice, setChoice] = useState(choices.includes(initial) ? initial : "auto");
  const [now, setNow] = useState(hour);
  const router = useRouter();
  useEffect(() => {
    const tick = setInterval(() => {
      setNow(hourOf(Date.now()));
      if (!document.hidden) router.refresh(); // new bookings and check-ins appear by themselves
    }, 60_000);
    return () => clearInterval(tick);
  }, [router]);
  const scene = choice === "auto" ? sceneFor(now) : choice;

  function pick(next: string) {
    setChoice(next);
    document.cookie = `scene=${next}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <section className="hero">
      {["day", "evening", "night"].map((s) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={s} src={`/photos/${s}.jpg`} alt="" className={s === scene ? "on" : ""} />
      ))}
      {children}
      <div className="scenes" role="group" aria-label="Time of day in the picture">
        {choices.map((c) => (
          <button key={c} type="button" aria-pressed={choice === c} onClick={() => pick(c)}>
            {title(c)}{c === "auto" && choice === "auto" ? ` · ${title(scene)}` : ""}
          </button>
        ))}
      </div>
    </section>
  );
}
