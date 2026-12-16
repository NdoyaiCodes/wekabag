export const metadata = { title: "Photo credits: Wekabag" };

const photos = [
  ["Nairobi city skyline at dawn 2025", "Clinton Nyabuto", "CC BY-SA 4.0"],
  ["Nairobi City County Skyline", "Antony Trivet", "CC BY-SA 4.0"],
  ["Nairobi night skyline at dusk", "Nbi101", "CC BY-SA 4.0"],
  ["Nairobi City tour", "Francis Akuka for the Wikimedia Foundation", "CC0"],
];

export default function Credits() {
  return (
    <main>
      <h1>Photo credits</h1>
      <p className="muted">From Wikimedia Commons, resized and darkened on screen.</p>
      <ul>
        {photos.map(([name, by, licence]) => (
          <li key={name}><span><strong>{name}</strong><span className="muted">{by}</span></span><span>{licence}</span></li>
        ))}
      </ul>
      <p><a href="https://creativecommons.org/licenses/by-sa/4.0/">Read the CC BY-SA 4.0 licence</a></p>
    </main>
  );
}
