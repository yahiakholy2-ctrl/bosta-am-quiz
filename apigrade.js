export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { question, modelAnswer, traineeAnswer, maxPts } = req.body || {};
    const apiKey = process.env.GROQ_API_KEY;

    if (!apiKey) {
      return res.status(500).json({ error: "Missing GROQ_API_KEY" });
    }

    const prompt = `قيّم إجابة المتدرب التالية في امتحان مديري حسابات بوسطة من ${maxPts} درجات.
السؤال: ${question}
الإجابة النموذجية: ${modelAnswer}
إجابة المتدرب: ${traineeAnswer || "(فارغة)"}
أرجع JSON فقط بالشكل: {"score": رقم_من_0_الى_${maxPts}, "comment": "ملاحظة مختصرة ومفيدة بالعربية"}`;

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
          { role: "system", content: "أنت مصحح اختبارات عادل ومحترف باللغة العربية. أرجع JSON صالح فقط." },
          { role: "user", content: prompt }
        ]
      })
    });

    if (!response.ok) {
      return res.status(502).json({ error: "Groq API failed" });
    }

    const data = await response.json();
    const text = data?.choices?.[0]?.message?.content || "{}";
    const parsed = JSON.parse(text);
    const score = Math.max(0, Math.min(Number(maxPts) || 10, Number(parsed.score) || 0));

    return res.status(200).json({
      score,
      comment: parsed.comment || "تم التقييم بواسطة Groq."
    });
  } catch (err) {
    return res.status(500).json({ error: "Server error" });
  }
}
