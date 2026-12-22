import Link from "next/link";
import { cityOf } from "@/lib/cities";
import { db } from "@/lib/server";
import { hourOf, sceneFor } from "@/lib/stats";
import Front from "./front";

export default async function Home() {
  const shops = await db<{ id: number; city: string }[]>("locations?select=id,city&order=id");
  const cities = [...new Set(shops.map((s) => s.city))];
  const photo = cityOf(cities[0]).photos[sceneFor(hourOf(Date.now()))];
  return (
    <Front className="home">
      <section className="hero">
        {/* eslint-disable-next-line @next/next/no-img-element -- already sized for the screen */}
        <img className="on" src={`/photos/${photo.file}.jpg`} data-grade={photo.grade} alt="" />
        <h1>Drop your bags. Enjoy your day.</h1>
        <Link className="btn main" href="/book">Book a space</Link>
        <p className="chips"><span>Pay by the hour</span><span>Never more than the daily maximum</span><span>Cancel free before drop-off</span></p>
      </section>
      <nav className="towns" aria-label="Choose a city">
        {cities.map((city) => {
          const count = shops.filter((s) => s.city === city).length;
          return (
            <Link key={city} href={`/book?city=${encodeURIComponent(city)}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- already sized for the screen */}
              <img src={`/photos/${cityOf(city).card}.jpg`} alt="" loading="lazy" />
              <h2>{city}</h2><p>{count} {count === 1 ? "shop" : "shops"}</p>
            </Link>
          );
        })}
      </nav>
    </Front>
  );
}
