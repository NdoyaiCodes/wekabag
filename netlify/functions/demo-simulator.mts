// The simulator can write only to the isolated Deploy Preview database.
export default async () => {
  const site = process.env.URL ?? "";
  if (process.env.NEXT_PUBLIC_DEMO_PREVIEW !== "1" || !/^https:\/\/deploy-preview-\d+--/i.test(site)) return;

  const database = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!database || !key) throw new Error("Deploy Preview demo simulation needs its Supabase settings.");

  const response = await fetch(`${database}/rest/v1/rpc/demo_simulator_tick`, {
    method: "POST",
    headers: { apikey: key, "Content-Type": "application/json" },
    body: "{}",
  });
  if (!response.ok) throw new Error(`Demo simulation failed: Supabase returned ${response.status}.`);
};

export const config = { schedule: "*/15 * * * *" };
