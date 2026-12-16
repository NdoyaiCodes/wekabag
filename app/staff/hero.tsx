"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useState, useTransition } from "react";
import { cityOf, type Scene } from "@/lib/cities";
import { hourOf, sceneFor } from "@/lib/stats";
import type { Sky } from "@/lib/weather";
import { switchShop } from "./places";
import SkyView from "./sky";

const choices = ["auto", "day", "evening", "night"];
const title = (s: string) => s[0].toUpperCase() + s.slice(1);
const remember = (name: string, value: string) => {
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`;
};

type Place = { id: number; city: string; name: string };

/** The city photo. Auto follows Nairobi time (all of Kenya shares it); the person can pin one instead. */
export default function Hero({ initial, hour, sky, wind, still, places, current, children }: {
  initial: string; hour: number; sky: Sky | null; wind: number; still: boolean; places: Place[]; current: number; children: React.ReactNode;
}) {
  const [choice, setChoice] = useState(choices.includes(initial) ? initial : "auto");
  const [now, setNow] = useState(hour);
  const [paused, setPaused] = useState(still);
  const [shop, setShop] = useOptimistic(current); // the picture moves at once, the numbers follow
  const [, start] = useTransition();
  const router = useRouter();
  useEffect(() => {
    const tick = setInterval(() => {
      setNow(hourOf(Date.now()));
      if (!document.hidden) router.refresh(); // new bookings and check-ins appear by themselves
    }, 60_000);
    return () => clearInterval(tick);
  }, [router]);

  const scene = (choice === "auto" ? sceneFor(now) : choice) as Scene;
  const city = places.find((p) => p.id === shop)!.city;
  const { file, grade } = cityOf(city).photos[scene];

  // the old photo stays underneath until the new one has loaded and played in
  const [reel, setReel] = useState([{ n: 0, city, file, grade }]);
  const top = reel[reel.length - 1];
  if (top.city !== city || top.file !== file) setReel([...reel.slice(-2), { n: top.n + 1, city, file, grade }]);
  else if (top.grade !== grade) setReel([...reel.slice(0, -1), { ...top, grade }]);
  const before = reel[reel.length - 2];

  function pick(next: string) {
    setChoice(next);
    remember("scene", next);
  }
  function move(id: number) {
    start(async () => {
      setShop(id);
      await switchShop(id);
    });
  }
  function pause() {
    document.documentElement.classList.toggle("still", !paused);
    remember("motion", paused ? "on" : "off");
    setPaused(!paused);
  }

  return (
    <section className="hero">
      {reel.map((p) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={p.n} src={`/photos/${p.file}.jpg`} alt="" data-grade={p.grade} className={p.n === 0 ? "on" : ""}
          onLoad={(e) => p.n > 0 && e.currentTarget.classList.add("cut")} />
      ))}
      {/* never the old shop's weather over the new photo */}
      {sky && shop === current && <SkyView sky={sky} wind={wind} scene={scene} paused={paused} />}
      {children}
      <div className="place big">
        <select aria-label="City" value={city} onChange={(e) => move(places.find((p) => p.city === e.target.value)!.id)}>
          {[...new Set(places.map((p) => p.city))].map((c) => <option key={c}>{c}</option>)}
        </select>
        <select aria-label="Location" value={shop} onChange={(e) => move(Number(e.target.value))}>
          {places.filter((p) => p.city === city).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <Link href="/staff/locations">Directions</Link>
      </div>
      <div className="scenes" role="group" aria-label="Picture">
        {/* a dropdown on larger screens, buttons on phones */}
        <select aria-label="Time of day in the picture" value={choice} onChange={(e) => pick(e.target.value)}>
          {choices.map((c) => <option key={c} value={c}>{c === "auto" ? `Auto (${sceneFor(now)} now)` : title(c)}</option>)}
        </select>
        {choices.map((c) => (
          <button key={c} type="button" className="time" aria-pressed={choice === c} onClick={() => pick(c)}>
            {title(c)}{c === "auto" && choice === "auto" ? ` · ${title(scene)}` : ""}
          </button>
        ))}
        <button type="button" className="big" onClick={pause}>{paused ? "Play motion" : "Pause motion"}</button>
      </div>
      {before && before.city !== top.city && <div key={top.n} className="titlecard" aria-hidden="true"><span>{top.city}</span></div>}
    </section>
  );
}
