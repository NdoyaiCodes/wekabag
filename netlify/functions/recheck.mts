// Netlify runs this on a timer, in case a payment notice never arrived.
export default async () => {
  await fetch(`${process.env.URL}/api/pesapal/recheck`, { method: "POST" });
};

export const config = { schedule: "*/15 * * * *" };
