const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = process.env.PORT || 3000;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

app.use(cors());
app.use(express.json({ limit: "1mb" }));

// Sirve la aplicación web ProyectaLab en la ruta principal
app.get("/", (req, res) => {
  const htmlPath = path.join(__dirname, "index.html");
  if (!fs.existsSync(htmlPath)) {
    return res.status(404).send("Falta index.html en la carpeta del servidor.");
  }
  return res.sendFile(htmlPath);
});

app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    service: "ProyectaLab Web + AI Server",
    aiConfigured: Boolean(OPENAI_API_KEY)
  });
});

app.post("/api/generar-preguntas", async (req, res) => {
  try {
    const role = String(req.body?.role || "Atención al Cliente").slice(0, 80);
    const count = Math.max(1, Math.min(12, Number(req.body?.count) || 8));

    if (!OPENAI_API_KEY) {
      return res.status(503).json({ error: "Falta OPENAI_API_KEY en el servidor" });
    }

    const prompt = `Genera ${count} preguntas situacionales reales y variadas para evaluar a un candidato al rol "${role}".
Devuelve ÚNICAMENTE un objeto JSON válido con esta estructura exacta:
{
  "questions": [
    {
      "q": "Enunciado del escenario y qué debe responder el candidato",
      "good": "Criterio de respuesta sólida",
      "bad": "Señales de respuesta deficiente"
    }
  ]
}`;

    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        input: prompt
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(502).json({ error: "Error de proveedor IA", detail: errText });
    }

    const data = await response.json();
    const rawText = data.output_text || "";
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    const parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : { questions: [] };

    return res.json({ questions: Array.isArray(parsed.questions) ? parsed.questions : [] });
  } catch (err) {
    return res.status(500).json({ error: "Error interno al generar preguntas" });
  }
});

app.post("/api/evaluar-respuesta", async (req, res) => {
  try {
    const { role, question, goodCriteria, badCriteria, answer } = req.body || {};
    if (!question || !answer) {
      return res.status(400).json({ error: "Faltan question o answer" });
    }
    if (!OPENAI_API_KEY) {
      return res.status(503).json({ error: "Falta OPENAI_API_KEY en el servidor" });
    }

    const prompt = `Evalúa la respuesta de un candidato para el rol "${role || "General"}".
Pregunta: ${question}
Criterio sólido esperado: ${goodCriteria || "Respuesta clara, empática y resolutiva"}
Criterio deficiente: ${badCriteria || "Evasión, falta de criterio o tono inadecuado"}
Respuesta del candidato: "${answer}"

Devuelve ÚNICAMENTE un JSON válido con esta estructura:
{
  "score": 0,
  "feedback": "Análisis breve y concreto para el evaluador",
  "strengths": ["fortaleza 1"],
  "gaps": ["aspecto a mejorar 1"]
}`;

    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        input: prompt
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(502).json({ error: "Error al evaluar con IA", detail: errText });
    }

    const data = await response.json();
    const rawText = data.output_text || "";
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    const parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : { score: 50, feedback: rawText, strengths: [], gaps: [] };

    return res.json(parsed);
  } catch (err) {
    return res.status(500).json({ error: "Error interno al evaluar respuesta" });
  }
});

app.listen(PORT, () => {
  console.log(`ProyectaLab Web + AI Server escuchando en http://localhost:${PORT}`);
});
