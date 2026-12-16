export default async function handler(req, res) {
  try {
    const r = await fetch('https://cxxedkygdbciakkkvlqh.supabase.co/rest/v1/rpc/mart_daily_cleanup', {
      method: 'POST',
      headers: {
        apikey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN4eGVka3lnZGJjaWFra2t2bHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcwNjYzMDMsImV4cCI6MjExMjY0MjMwM30.T1IAQyAhDSjh7TjRXMQ7BESEduV0XLyy_OkODxWF3KQ',
        Authorization: 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN4eGVka3lnZGJjaWFra2t2bHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcwNjYzMDMsImV4cCI6MjExMjY0MjMwM30.T1IAQyAhDSjh7TjRXMQ7BESEduV0XLyy_OkODxWF3KQ',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    });
    return res.status(200).json({ ok: true, status: r.status, ranAt: new Date().toISOString() });
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e?.message || e) });
  }
}
