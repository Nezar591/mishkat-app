exports.handler = async function (event) {
  if (event.httpMethod !== "POST") return { statusCode: 405, body: "Method Not Allowed" };
  const headers = { "Content-Type": "application/json" };

  try {
    const body = JSON.parse(event.body || "{}");
    const apiKey = process.env.GEMINI_API_KEY;
    const adminPass = process.env.ADMIN_PASSWORD;
    const ghToken = process.env.GITHUB_TOKEN;

    const apiHost = ["api", "github", "com"].join(".");
    const ghHeaders = ghToken ? {
      Authorization: `Bearer ${ghToken}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "Mishkat-App"
    } : null;

    async function updateStats(incVisit, incSolved) {
      if (!ghHeaders) return { visits: 0, solved: 0 };
      const statsUrl = `https://${apiHost}/repos/Nezar591/mishkat-app/contents/stats.json`;
      let sha = undefined;
      let stats = { visits: 0, solved: 0 };

      try {
        const res = await fetch(statsUrl, { headers: ghHeaders });
        if (res.ok) {
          const data = await res.json();
          sha = data.sha;
          stats = JSON.parse(Buffer.from(data.content, "base64").toString("utf8"));
        }
      } catch (e) {}

      if (incVisit || incSolved) {
        if (incVisit) stats.visits = (stats.visits || 0) + 1;
        if (incSolved) stats.solved = (stats.solved || 0) + 1;
        const contentBase64 = Buffer.from(JSON.stringify(stats, null, 2), "utf8").toString("base64");
        await fetch(statsUrl, {
          method: "PUT",
          headers: ghHeaders,
          body: JSON.stringify({ message: "Update stats", content: contentBase64, sha })
        }).catch(() => {});
      }
      return stats;
    }

    if (body.action === "track_visit") {
      const stats = await updateStats(true, false);
      return { statusCode: 200, headers, body: JSON.stringify({ success: true, stats }) };
    }

    if (body.action === "admin_login") {
      if (adminPass && body.password === adminPass) {
        const stats = await updateStats(false, false);
        return { statusCode: 200, headers, body: JSON.stringify({ success: true, stats }) };
      }
      return { statusCode: 401, headers, body: JSON.stringify({ error: "كلمة سر الأدمن غير صحيحة" }) };
    }

    if (body.action === "save_ads") {
      if (!adminPass || body.password !== adminPass) {
        return { statusCode: 401, headers, body: JSON.stringify({ error: "غير مصرح لك" }) };
      }
      if (!ghHeaders) {
        return { statusCode: 500, headers, body: JSON.stringify({ error: "مفتاح GITHUB_TOKEN غير مضبوط في Netlify" }) };
      }

      const fileUrl = `https://${apiHost}/repos/Nezar591/mishkat-app/contents/ads.json`;
      let sha = undefined;
      const checkRes = await fetch(fileUrl, { headers: ghHeaders });
      if (checkRes.ok) {
        const existing = await checkRes.json();
        sha = existing.sha;
      }

      const contentBase64 = Buffer.from(JSON.stringify(body.ads || [], null, 2), "utf8").toString("base64");
      const putRes = await fetch(fileUrl, {
        method: "PUT",
        headers: ghHeaders,
        body: JSON.stringify({
          message: "Update ads from Admin Panel",
          content: contentBase64,
          sha
        })
      });

      if (!putRes.ok) {
        const errData = await putRes.json();
        return { statusCode: putRes.status, headers, body: JSON.stringify({ error: errData.message || "فشل حفظ الإعلانات" }) };
      }
      return { statusCode: 200, headers, body: JSON.stringify({ success: true }) };
    }

    if (!apiKey) {
      return { statusCode: 500, headers, body: JSON.stringify({ error: "مفتاح الذكاء الاصطناعي غير مضبوط" }) };
    }

    const systemInstruction = `أنت "منصة مشكاة التعليمية"، مساعد دراسي ذكي شامل لجميع المواد والمقررات المدرسية والجامعية.
1. في السطر الأول دائماً، اكتب اسم المادة وعنوان الدرس الدقيق بالصيغة التالية:
TOPIC: [اسم المادة وعنوان الدرس الدقيق]
2. التزم بنفس ترتيب وترقيم الأسئلة الموجودة في الصورة أو النص (1، 2، 3...) وبنفس لغة السؤال.
3. في الرياضيات والفيزياء والكيمياء: حافظ على نفس المتغيرات (س، ص أو x, y)، واكتب المعادلات والكسور بصيغة LaTeX محصورة بين $$ أو $ لتظهر بوضوح كالكتاب المدرسي.
4. في المواد الأدبية واللغات والعلوم: قدم شرحاً علمياً منظماً ومبسطاً جاهزاً للحفظ كملف PDF.`;

    const parts = [{ text: systemInstruction + "\n\nطلب الطالب:\n" + (body.prompt || "اشرح وحل المحتوى المرفق") }];
    if (body.image && body.image.data && body.image.mimeType) {
      parts.push({ inline_data: { mime_type: body.image.mimeType, data: body.image.data } });
    }

    const h = ["generativelanguage", "googleapis", "com"].join(".");
    const url = `https://${h}/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`;

    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({ contents: [{ parts }] })
    });

    const data = await response.json();
    if (!response.ok) {
      return { statusCode: response.status, headers, body: JSON.stringify({ error: data.error?.message || "خطأ من جوجل" }) };
    }

    await updateStats(false, true);

    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "لم يتم توليد إجابة.";
    return { statusCode: 200, headers, body: JSON.stringify({ text }) };
  } catch (err) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: err.message }) };
  }
};
