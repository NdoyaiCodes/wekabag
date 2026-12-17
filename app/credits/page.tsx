import Front from "../front";

export const metadata = { title: "Photo credits: Wekabag" };

const photos = [
  ["Nairobi city skyline at dawn 2025", "Clinton Nyabuto", "CC BY-SA 4.0"],
  ["Nairobi City County Skyline", "Antony Trivet", "CC BY-SA 4.0"],
  ["Nairobi night skyline at dusk", "Nbi101", "CC BY-SA 4.0"],
  ["Nairobi City tour", "Francis Akuka for the Wikimedia Foundation", "CC0"],
  ["Mombasa sea port, Kenya", "Erasmus Kamugisha", "CC BY-SA 4.0"],
  ["Mombasa Sunset", "safaritravelplus", "CC0"],
  ["Kisumu City view", "Victor Ochieng", "CC BY-SA 2.0"],
  ["Fisherman returning at sunset on Lake Victoria, Kisumu", "Josep M. Gracia", "CC BY-SA 4.0"],
  ["Kisumu Night", "Victor Ochieng", "CC BY-SA 2.0"],
  ["Kerio valley (near Eldoret)", "Mekami", "CC BY-SA 4.0"],
];

export default function Credits() {
  return (
    <Front>
      <h1>Photo credits</h1>
      <p className="muted">From Wikimedia Commons, resized, then darkened and coloured on screen.</p>
      <ul>
        {photos.map(([name, by, licence]) => (
          <li key={name}><span><strong>{name}</strong><span className="muted">{by}</span></span><span>{licence}</span></li>
        ))}
      </ul>
      <p>Weather measured at the nearest airport, from the <a href="https://aviationweather.gov/">US Aviation Weather Center</a>. Estimates and forecasts by <a href="https://open-meteo.com/">Open-Meteo</a> (CC BY 4.0).</p>
      <p><a href="https://creativecommons.org/licenses/by-sa/4.0/">Read the CC BY-SA 4.0 licence</a>{" "}
        and <a href="https://creativecommons.org/licenses/by-sa/2.0/">the 2.0 licence</a></p>
    </Front>
  );
}
