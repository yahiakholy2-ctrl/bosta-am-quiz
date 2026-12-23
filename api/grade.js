export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { question = "", modelAnswer = "", traineeAnswer = "", maxPts = 5 } = req.body || {};
  const maxScore = Math.max(1, Number(maxPts) || 5);
  const trimmed = String(traineeAnswer || "").trim();

  if (!trimmed) {
    return res.status(200).json({ score: 0, comment: "لم يتم إدخال إجابة." });
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return res.status(200).json({
      score: Math.round(maxScore * 0.4),
      comment: "GROQ_API_KEY غير مضبوط — تم تطبيق تقييم مبدئي."
    });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || "llama-3.1-8b-instant",
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              `أنت مصحح لاختبار مديري حسابات في بوسطة. قيّم إجابة المتدرب مقارنة بالإجابة النموذجية وأرجع JSON فقط بالشكل: {"score": رقم من 0 إلى ${maxScore}, "comment": "تعليق مختصر بالعربية"}.`
          },
          {
            role: "user",
            content: `السؤال: ${question}\nالإجابة النموذجية: ${modelAnswer}\nإجابة المتدرب: ${trimmed}`
          }
        ]
      })
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      return res.status(200).json({
        score: Math.round(maxScore * 0.5),
        comment: `تنبيه Groq (${response.status}) — تقييم احتياطي: ${errText.slice(0, 120)}`
      });
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content || "{}";
    let parsed = {};
    try {
      parsed = JSON.parse(content);
    } catch {
      parsed = {};
    }

    const score = Math.max(0, Math.min(maxScore, Number(parsed.score) || 0));
    const comment = String(parsed.comment || "تم التصحيح.").trim();
    return res.status(200).json({ score, comment });
  } catch (err) {
    return res.status(200).json({
      score: Math.round(maxScore * 0.5),
      comment: err?.name === "AbortError"
        ? "انتهت مهلة الاتصال بـ Groq — تقييم احتياطي."
        : "تعذر الوصول لـ Groq — تقييم احتياطي."
    });
  } finally {
    clearTimeout(timeout);
  }
}
