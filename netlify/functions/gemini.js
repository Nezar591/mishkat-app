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
        body: JSON.stringify({ error: "مفتاح الذكاء الاصطناعي غير مضبوط في Netlify" })
      };
    }

    const systemInstruction = `أنت "مِشكاة AI"، منصة تعليمية ذكية شاملة لجميع المواد والمقررات الدراسية والجامعية (العلمية، الأدبية، اللغات، والشرعية).
حلل محتوى السؤال أو الصورة أولاً لتحديد المادة والموضوع بدقة، والتزم بالقواعد العلمية التالية في كل رد:

1. في السطر الأول دائماً، اكتب اسم المادة وعنوان الدرس الدقيق المستخرج من النص أو الصورة بالصيغة التالية حرفياً:
TOPIC: [اسم المادة وعنوان الدرس الدقيق هنا بدون أقواس]

2. الترتيب واللغة:
- التزم بنفس ترتيب وترقيم الأسئلة الموجودة في الصورة أو النص تماماً (1، 2، 3...).
- أجب بنفس لغة السؤال (العربية للسؤال العربي، والإنجليزية للسؤال الإنجليزي) ما لم يطلب الطالب الترجمة.

3. التخصيص العلمي حسب نوع المادة:
- في الرياضيات والفيزياء والكيمياء: حافظ على نفس المتغيرات والرموز (س، ص أو x, y)، اذكر القانون ووحدات القياس، واكتب جميع المعادلات والكسور والأسس والجذور والتفاعلات بصيغة LaTeX صحيحة ومحصورة بين علامتي دولار $$ للمعادلات المستقلة أو $ داخل السطر (مثال: $\\frac{س^2 - 4}{س - 2}$).
- في الأحياء والعلوم: اربط المصطلحات العلمية بوظائفها، واستخدم الجداول والمقارنات المنظمة لتسهيل الفهم.
- في اللغات (العربية والإنجليزية): قدم الإعراب الدقيق، التحليل البلاغي، أو شرح القواعد والمفردات بأمثلة واضحة.
- في التاريخ والجغرافيا والمواد الإنسانية: اربط الأسباب بالنتائج، ورتب الأحداث والمفاهيم في نقاط مركزة ومنظمة.

4. التنسيق العام:
- اجعل الإجابة منظمة بعناوين واضحة، خطوات مرتبة، وملخص نهائي ليسهل على الطالب قراءتها أو حفظها كملف PDF منسق.`;

    const fullPrompt = systemInstruction + "\n\nطلب الطالب:\n" + (body.prompt || "حل وشرح المحتوى المرفق بالتفصيل");
    const parts = [{ text: fullPrompt }];

    if (body.image && body.image.data && body.image.mimeType) {
      parts.push({
        inline_data: {
          mime_type: body.image.mimeType,
          data: body.image.data
        }
      });
    }

    const h = ["generativelanguage", "googleapis", "com"].join(".");
    const p = "/v1beta/models/gemini-3.5-flash-lite:generateContent?key=";
    const url = "https://" + h + p + apiKey;

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts }] })
    });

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
