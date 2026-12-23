import { sheet, fail } from "./_sheet.js";

export default async function handler(req, res) {
  const pin = req.method === "GET" ? req.headers["x-admin-pin"] : req.body?.adminPin;
  if (!process.env.ADMIN_PIN || pin !== process.env.ADMIN_PIN) return res.status(401).json({ error: "Unauthorized" });
  try {
    if (req.method === "GET") return res.status(200).json(await sheet("records"));
    if (req.method === "PATCH") return res.status(200).json(await sheet("unlock", { email: req.body.email }));
    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    return fail(res, err);
  }
}
