import { sheet, fail } from "./_sheet.js";
import { MCQ, TF, OPEN } from "./_quiz.js";

const questions = () => [
  ...MCQ.map((q) => ({ key: `m_${q.id}`, type: "mcq", q: q.q, opts: q.opts, pts: q.pts })),
  ...TF.map((q) => ({ key: `t_${q.id}`, type: "tf", q: q.q, pts: q.pts })),
  ...OPEN.map((q) => ({ key: `o_${q.kind}_${q.id}`, type: "open", kind: q.kind, q: q.q, pts: q.pts }))
];

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const { action, email, code, role, token, state } = req.body || {};
  if (!["requestCode", "verifyCode", "resume", "save"].includes(action)) {
    return res.status(400).json({ error: "طلب غير معروف." });
  }
  try {
    const data = await sheet(action, { email, code, role, token, state });
    if (action === "verifyCode" || action === "resume") data.questions = questions();
    return res.status(200).json(data);
  } catch (err) {
    return fail(res, err);
  }
}
