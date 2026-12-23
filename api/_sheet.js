export async function sheet(action, payload = {}) {
  const r = await fetch(process.env.RESULTS_WEBHOOK_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...payload, action, secret: process.env.WEBHOOK_SECRET })
  });
  const text = await r.text();
  let data;
  try { data = JSON.parse(text); }
  catch { throw new Error(`Apps Script returned non-JSON (${r.status}): ${text.slice(0, 300)}`); }
  if (data.error) throw Object.assign(new Error(data.error), { status: data.auth === false ? 401 : 400, shown: true });
  return data;
}

export function fail(res, err) {
  console.error(err);
  return res.status(err.status || 503).json({ error: err.shown ? err.message : "تعذر الاتصال، حاول مرة أخرى." });
}
