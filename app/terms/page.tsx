import Front from "../front";

export const metadata = { title: "Terms (draft): Wekabag" };

// DRAFT from the decisions in docs/ASSUMPTIONS.md. A lawyer must review it before going live.
export default function Terms() {
  return (
    <Front>
      <p className="hold"><strong>Draft.</strong> Not yet reviewed by a lawyer. These terms are not in force.</p>
      <h1>Terms of storage</h1>
      <h2>Prices</h2>
      <p>Each bag is charged by the hour at the price shown for its size. Every started hour counts, and the minimum charge is one hour. The price you see before paying is the price you pay.</p>
      <h2>Booking and payment</h2>
      <p>Your shelves are held for 10 minutes while you pay. If payment doesn't arrive in that time, the hold ends and the shelves are released. A booking is confirmed only once Wekabag has received the payment.</p>
      <h2>How long bags can stay</h2>
      <p>The longest stay is 7 days. You can collect up to 15 minutes after your pick-up time at no extra cost. After that, each started hour is charged at the normal price.</p>
      <h2>Cancelling</h2>
      <p>Cancel up to 1 hour before drop-off for a full refund. In the last hour before drop-off the refund is the amount paid minus 50 KSh. After the drop-off time, or if you don't arrive, there is no refund.</p>
      <h2>Collecting your bags</h2>
      <p>Show the QR code from your booking. Without it, show the same ID or passport you used at drop-off. Bags are released only to the person who booked, or to someone they name in writing.</p>
      <h2>Items not accepted</h2>
      <p>Cash, valuables, food that spoils, and anything dangerous or illegal. Staff may refuse any bag.</p>
      <h2>Bags not collected</h2>
      <p>After 7 days a bag is marked unclaimed and moved to back storage. Wekabag will try to contact you. [What happens after that: to be written by a lawyer.]</p>
      <h2>Responsibility for bags</h2>
      <p>[Liability, limits and claims: to be written by a lawyer.]</p>
    </Front>
  );
}
