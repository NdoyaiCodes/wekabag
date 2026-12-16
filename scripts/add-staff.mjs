// Gives an existing Supabase login a staff role. Usage: npm run add-staff -- owner "Name" [email]
const [role, name, email] = process.argv.slice(2);
if (!["owner", "staff"].includes(role) || !name) throw new Error('Usage: npm run add-staff -- owner "Name" [email]');

const url = process.env.SUPABASE_URL;
const headers = { apikey: process.env.SUPABASE_SECRET_KEY, "Content-Type": "application/json" };
const { users } = await (await fetch(`${url}/auth/v1/admin/users?per_page=100`, { headers })).json();
const matches = email ? users.filter((u) => u.email === email.toLowerCase()) : users;
if (matches.length !== 1) throw new Error(`Found ${matches.length} matching logins; create one in Supabase, or add the email.`);

const res = await fetch(`${url}/rest/v1/staff?on_conflict=user_id`, {
  method: "POST",
  headers: { ...headers, Prefer: "resolution=merge-duplicates" },
  body: JSON.stringify({ user_id: matches[0].id, name, role }),
});
console.log(res.ok ? `Done: ${name} is now ${role}.` : `Failed: ${res.status}`);
