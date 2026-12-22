import Front from "../front";

export const metadata = { title: "Privacy (draft): Wekabag" };

// DRAFT from the decisions in docs/ASSUMPTIONS.md. A lawyer must review it before going live.
export default function Privacy() {
  return (
    <Front>
      <p className="hold"><strong>Draft.</strong> Not yet reviewed by a lawyer. This notice is not in force.</p>
      <h1>Privacy notice</h1>
      <h2>What Wekabag keeps</h2>
      <ul>
        <li>Your name, phone number and, if you give it, your email.</li>
        <li>Your booking: times, bags, tags, payments and messages about it.</li>
        <li>If you collect without your QR code: which ID type you showed and its last 3 characters. Never the full number.</li>
        <li>Payment references from the payment provider. Never card numbers or M-Pesa PINs.</li>
      </ul>
      <h2>Why</h2>
      <p>To store and return your bags, take payment, send booking messages, and keep records the law requires. Marketing messages only if you agree to them separately.</p>
      <h2>Who else handles it</h2>
      <p>Payment providers (Pesapal, Paystack), WhatsApp (Meta) for messages, Supabase for the database and Netlify for the website. Each handles only what its job needs.</p>
      <h2>How long</h2>
      <p>Contact details: 12 months after you collect. Payment records: 7 years. Incident photos: 12 months after the case is closed.</p>
      <h2>Your account, if you make one</h2>
      <p>Your phone number, name if you add it, which type of ID you show at the shop (never its number), and your password stored only as a scrambled hash. Sign-in codes are kept for one day. You can delete your account at any time from the Account page: your account details go at once, while your bookings and payment records stay for the times above.</p>
      <h2>Your rights</h2>
      <p>Under Kenya's Data Protection Act 2019 you can ask to see, correct or delete your data. [Contact details and the Data Protection Commissioner registration number: to be added.]</p>
    </Front>
  );
}
