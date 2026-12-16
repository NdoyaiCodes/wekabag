const sizes = [
  { name: "Small", example: "Backpack or laptop bag", price: 200 },
  { name: "Medium", example: "Cabin suitcase", price: 350 },
  { name: "Large", example: "Check-in suitcase or big box", price: 500 },
];

export default function Home() {
  return (
    <>
      <p className="banner">Demo only. No real bookings or payments.</p>
      <main>
        <p className="logo">wekabag</p>
        <h1>Drop your bags. Enjoy your day.</h1>
        <p className="muted">Luggage storage in Nairobi, open 07:00 to 22:00. Online booking is coming soon.</p>
        <h2>Price per bag, per 24 hours</h2>
        <ul>
          {sizes.map((size) => (
            <li key={size.name}>
              <span>
                <strong>{size.name}</strong>
                <span className="muted">{size.example}</span>
              </span>
              <span className="price">KSh {size.price}</span>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
