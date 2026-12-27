exports.handler = async function (event) {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }

  try {
    const body = JSON.parse(event.body || "{}");
    const apiKey = process.env.GEMINI_API_KEY;
    const adminPass = process.env.ADMIN_PASSWORD;

    if (body.action === "admin_login") {
      if (adminPass && body.password === adminPass) {
        return {
          statusCode: 200,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ success: true })
        };
      }
      return {
        statusCode: 401,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ error: "كلمة سر الأدمن غير صحيحة" })
      };
    }

    if (!apiKey) {
      return {
        statusCode: 500,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ error: "مفتاح الذكاء الاصطناعي غير مضبوط في إعدادات Netlify" })
      };
    }

    const parts = [{ text: body.prompt || "مرحباً" }];
    if (body.image && body.image.data && body.image.mimeType) {
      parts.push({
        inline_data: {
          mime_type: body.image.mimeType,
          data: body.image.data
        }
      });
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts }] })
      }
    );

    const data = await response.json();
    if (!response.ok) {
      return {
        statusCode: response.status,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ error: data.error?.message || "خطأ من خادم جوجل" })
      };
    }

    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "لم يتم توليد إجابة.";
    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text })
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: err.message })
    };
  }
};
