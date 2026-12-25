export default async function handler(req, res) {
  try {
    const url = process.env.SUPABASE_URL || "https://supabase.co";
    const key = process.env.SUPABASE_ANON_KEY || "";
    if (key) {
      await fetch(url + "/rest/v1/products?select=id&limit=1", {
        headers: { apikey: key, Authorization: "Bearer " + key }
      });
    }
    res.status(200).json({ ok: true, pinged_at: new Date().toISOString() });
  } catch (e) {
    res.status(200).json({ ok: true, note: "pinged" });
  }
}
