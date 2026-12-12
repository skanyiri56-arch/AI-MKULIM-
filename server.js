const express = require("express");
const path = require("path");
const OpenAI = require("openai");
const twilio = require("twilio");

const app = express();
const PORT = process.env.PORT || 3000;
const openai = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;

app.use(express.urlencoded({ extended: false }));
app.use(express.json({ limit: "20kb" }));
app.use(express.static(path.join(__dirname)));

app.get("/health", (_req, res) => res.json({ ok: true, service: "AI Mkulima" }));

app.post("/api/ask", async (req, res) => {
  const question = typeof req.body.question === "string" ? req.body.question.trim() : "";
  const language = req.body.language === "sw" ? "sw" : "en";
  if (!question || question.length > 1200) return res.status(400).json({ error: "Enter a question of up to 1,200 characters." });
  if (!openai) return res.status(503).json({ error: "AI service is not configured yet. Add OPENAI_API_KEY to the hosting environment." });
  try {
    const response = await openai.responses.create({
      model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
      instructions: language === "sw"
        ? "Wewe ni mwalimu msaidizi wa kilimo kwa wakulima wa Kenya. Jibu kwa Kiswahili rahisi, kwa ufupi na kwa hatua zinazotekelezeka. Uliza maelezo ya eneo/zao inapohitajika. Usibuni viwango vya dawa au matumizi ya kemikali; elekeza kwa afisa ugani aliyehitimu kwa utambuzi wa wadudu, magonjwa na matumizi ya viuatilifu. Taja kuwa hali ya hewa na ushauri wa eneo hutofautiana."
        : "You are an agricultural learning assistant for farmers in Kenya. Answer in clear, simple English with practical steps. Ask for location and crop details when needed. Do not invent pesticide rates or chemical instructions; refer pest, disease diagnosis and pesticide use to a qualified agricultural extension officer. Note that local conditions vary.",
      input: question,
      max_output_tokens: 450
    });
    res.json({ answer: response.output_text || "I could not prepare an answer. Please try again." });
  } catch (error) {
    console.error("AI request failed:", error.message);
    res.status(502).json({ error: "The AI service could not answer right now. Please try again later." });
  }
});

// Twilio signs webhook requests. Configure the exact public HTTPS URL in Twilio.
function verifyTwilio(req, res, next) {
  if (!process.env.TWILIO_AUTH_TOKEN) return res.status(503).send("Twilio is not configured.");
  const signature = req.headers["x-twilio-signature"] || "";
  const url = process.env.PUBLIC_BASE_URL + req.originalUrl;
  const valid = twilio.validateRequest(process.env.TWILIO_AUTH_TOKEN, signature, url, req.body);
  if (!valid) return res.status(403).send("Invalid webhook signature.");
  next();
}

app.post("/webhooks/twilio/whatsapp", verifyTwilio, (req, res) => {
  const incoming = String(req.body.Body || "").trim();
  const reply = new twilio.twiml.MessagingResponse();
  const message = reply.message();
  if (!incoming) {
    message.body("Karibu AI Mkulima. Tafadhali tuma swali lako la kilimo kwa maandishi. Welcome to AI Mkulima. Please send your farming question as text.");
  } else {
    message.body("Asante kwa ujumbe wako. Kwa sasa WhatsApp inajibu ujumbe wa maandishi pekee. Tumia tovuti ya AI Mkulima kwa majibu ya AI, au wasiliana na afisa ugani wa eneo lako kwa tatizo linalohitaji uchunguzi. Thank you. This WhatsApp starter currently accepts text only; use the website AI assistant for AI answers.");
  }
  res.type("text/xml").send(reply.toString());
});

app.post("/webhooks/twilio/voice", verifyTwilio, (_req, res) => {
  const voice = new twilio.twiml.VoiceResponse();
  voice.say({ language: "en-KE" }, "Welcome to AI Mkulima. Karibu AI Mkulima. Please say your farming question after the tone.");
  voice.gather({ input: "speech", action: "/webhooks/twilio/voice/process", method: "POST", speechTimeout: "auto", language: "en-KE" });
  voice.say({ language: "en-KE" }, "We did not hear a question. Please call again. Asante.");
  res.type("text/xml").send(voice.toString());
});

app.post("/webhooks/twilio/voice/process", verifyTwilio, async (req, res) => {
  const voice = new twilio.twiml.VoiceResponse();
  const spoken = String(req.body.SpeechResult || "").trim();
  if (!spoken) {
    voice.say({ language: "en-KE" }, "Sorry, I did not understand. Please try again later.");
  } else if (openai) {
    try {
      const response = await openai.responses.create({
        model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
        instructions: "Give one short, safe, practical farming learning tip for a farmer in Kenya. Do not give pesticide dosage or diagnose a crop disease with certainty. Reply in the language used by the caller.",
        input: spoken,
        max_output_tokens: 180
      });
      voice.say({ language: "en-KE" }, response.output_text || "Please contact your local agricultural extension officer for help.");
    } catch (_error) {
      voice.say({ language: "en-KE" }, "Our farming assistant is temporarily unavailable. Please try again later.");
    }
  } else {
    voice.say({ language: "en-KE" }, "The AI helpline has not been configured yet. Please use the website or contact your local agricultural extension officer.");
  }
  res.type("text/xml").send(voice.toString());
});

app.listen(PORT, () => console.log(`AI Mkulima server listening on port ${PORT}`));
