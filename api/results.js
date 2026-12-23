export default async function handler(req, res) {
  const webhookUrl = process.env.RESULTS_WEBHOOK_URL;
  const adminPin = process.env.ADMIN_PIN;

  if (!webhookUrl) {
    return res.status(500).json({ error: "Webhook not configured" });
  }

  try {
    if (req.method === "GET") {
      const email = (req.query.email || "").trim().toLowerCase();
      if (email) {
        const r = await fetch(`${webhookUrl}?email=${encodeURIComponent(email)}`);
        const data = await r.json();
        return res.status(200).json(data);
      }

      const pin = req.query.adminPin || "";
      if (!adminPin || pin !== adminPin) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const r = await fetch(webhookUrl);
      const data = await r.json();
      return res.status(200).json(data);
    }

    if (req.method === "POST") {
      const body = req.body || {};
      const r = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "submit", ...body })
      });
      const data = await r.json();
      return res.status(200).json(data);
    }

    if (req.method === "PATCH") {
      const body = req.body || {};
      if (!adminPin || body.adminPin !== adminPin) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      const r = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "unlock", email: body.email })
      });
      const data = await r.json();
      return res.status(200).json(data);
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    return res.status(500).json({ error: "Results service error" });
  }
}
