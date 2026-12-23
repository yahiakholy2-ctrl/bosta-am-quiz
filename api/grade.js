export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { question, modelAnswer, traineeAnswer, maxPts } = req.body || {};
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: "Service not configured" });
    }

    const prompt = `أنت مصحح اختبارات مهني لمديري حسابات في شركة شحن.
قيّم إجابة المتقدم بناءً على الفهم والمعنى والربط العملي الصحيح، حتى لو صاغها بأسلوب مختلف تماماً عن النموذج الاسترشادي. لا تشترط تطابق الكلمات.
الدرجة القصوى: ${maxPts}
السؤال: ${question}
النموذج الاسترشادي: ${modelAnswer}
إجابة المتقدم: ${traineeAnswer || "(لم يجب)"}

أرجع JSON فقط بالشكل:
{"score": رقم_من_0_الى_${maxPts}, "comment": "ملاحظة مختصرة ومفيدة بالعربية"}`;

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: "قيّم بالمعنى والمنطق العملي وأرجع JSON صالح فقط." },
          { role: "user", content: prompt }
        ]
      })
    });

    if (!response.ok) {
      return res.status(502).json({ error: "Grading failed" });
    }

    const data = await response.json();
    const raw = data?.choices?.[0]?.message?.content || "{}";
    const parsed = JSON.parse(raw);
    const maxNum = Number(maxPts) || 10;
    const score = Math.max(0, Math.min(maxNum, Number(parsed.score) || 0));

    return res.status(200).json({
      score,
      comment: parsed.comment || "تم التقييم."
    });
  } catch (err) {
    return res.status(500).json({ error: "Server error" });
  }
}
