const express = require("express");
const path = require("path");
const OpenAI = require("openai");
const { toFile } = require("openai/uploads");
const twilio = require("twilio");
const rateLimit = require("express-rate-limit");

const app = express();
const PORT = process.env.PORT || 3000;
const openai = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;

app.use(express.urlencoded({ extended: false }));
app.use(express.json({ limit: "20kb" }));
app.use(express.static(path.join(__dirname)));

const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many questions in a short time. Please try again later." }
});

app.get("/health", (_req, res) => res.json({ ok: true, service: "AI Mkulima" }));

app.post("/api/ask", aiLimiter, async (req, res) => {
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

app.post("/webhooks/twilio/whatsapp", verifyTwilio, async (req, res) => {
  const incoming = String(req.body.Body || "").trim();
  const mediaUrl = String(req.body.MediaUrl0 || "");
  const mediaType = String(req.body.MediaContentType0 || "");
  const reply = new twilio.twiml.MessagingResponse();
  const message = reply.message();
  try {
    if (mediaUrl && mediaType.startsWith("audio/")) {
      if (!openai || !process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN) {
        message.body("Asante kwa sauti yako. Huduma ya kusikiliza ujumbe wa sauti bado haijawekwa. Thank you; voice-note processing is not configured yet.");
      } else {
        const media = new URL(mediaUrl);
        if (media.protocol !== "https:" || !["api.twilio.com", "media.twiliocdn.com"].includes(media.hostname)) {
          return res.status(400).send("Unsupported media URL.");
        }
        const download = await fetch(mediaUrl, {
          headers: { Authorization: "Basic " + Buffer.from(process.env.TWILIO_ACCOUNT_SID + ":" + process.env.TWILIO_AUTH_TOKEN).toString("base64") }
        });
        if (!download.ok) throw new Error("Could not download WhatsApp audio.");
        const audio = Buffer.from(await download.arrayBuffer());
        if (audio.length > 8 * 1024 * 1024) {
          message.body("Tafadhali tuma ujumbe mfupi wa sauti usiozidi 8 MB. Please send a voice note smaller than 8 MB.");
        } else {
          const transcription = await openai.audio.transcriptions.create({
            file: await toFile(audio, "farmer-voice.ogg", { type: mediaType }),
            model: "whisper-1"
          });
          const spokenQuestion = String(transcription.text || "").trim();
          if (!spokenQuestion) {
            message.body("Sikuelewa ujumbe wa sauti. Tafadhali jaribu tena au tuma maandishi. I could not understand the voice note; please try again or send text.");
          } else {
            const answer = await openai.responses.create({
              model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
              instructions: "You are an agricultural learning assistant for farmers in Kenya. Reply in the same language as the farmer (English or Kiswahili). Give concise, safe practical guidance. Do not invent pesticide rates or diagnose crop disease with certainty; refer such cases to a qualified local agricultural extension officer.",
              input: spokenQuestion,
              max_output_tokens: 220
            });
            message.body(answer.output_text || "Asante. Tafadhali wasiliana na afisa ugani wa eneo lako kwa msaada zaidi. Thank you; please contact your local extension officer for further help.");
          }
        }
      }
    } else if (incoming && openai) {
      const answer = await openai.responses.create({
        model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
        instructions: "You are an agricultural learning assistant for farmers in Kenya. Reply in the same language as the farmer (English or Kiswahili). Give concise, safe practical guidance. Do not invent pesticide rates or diagnose crop disease with certainty; refer such cases to a qualified local agricultural extension officer.",
        input: incoming,
        max_output_tokens: 220
      });
      message.body(answer.output_text || "Asante kwa swali lako. Tafadhali jaribu tena baadaye. Thank you; please try again later.");
    } else {
      message.body("Karibu AI Mkulima. Tuma swali lako kwa maandishi au ujumbe mfupi wa sauti. Welcome to AI Mkulima. Send a text question or a short voice note.");
    }
  } catch (error) {
    console.error("WhatsApp webhook failed:", error.message);
    message.body("Samahani, huduma haipatikani kwa sasa. Tafadhali jaribu tena baadaye. Sorry, the service is temporarily unavailable. Please try again later.");
  }
  res.type("text/xml").send(reply.toString());
});

app.post("/webhooks/twilio/voice", verifyTwilio, (_req, res) => {
  const voice = new twilio.twiml.VoiceResponse();
  voice.say({ language: "en-KE" }, "Welcome to AI Mkulima. Press 1 for English. Bonyeza nambari mbili kwa Kiswahili.");
  voice.gather({ input: "dtmf", numDigits: 1, action: "/webhooks/twilio/voice/language", method: "POST" });
  voice.say({ language: "en-KE" }, "No selection received. Please call again.");
  res.type("text/xml").send(voice.toString());
});

app.post("/webhooks/twilio/voice/language", verifyTwilio, (req, res) => {
  const language = req.body.Digits === "2" ? "sw" : "en";
  const voice = new twilio.twiml.VoiceResponse();
  voice.say({ language: language === "sw" ? "sw-KE" : "en-KE" }, language === "sw" ? "Tafadhali sema swali lako la kilimo baada ya mlio." : "Please say your farming question after the tone.");
  voice.gather({ input: "speech", action: "/webhooks/twilio/voice/process?lang=" + language, method: "POST", speechTimeout: "auto", language: language === "sw" ? "sw-KE" : "en-KE" });
  voice.say({ language: language === "sw" ? "sw-KE" : "en-KE" }, language === "sw" ? "Hatukusikia swali. Tafadhali piga tena." : "We did not hear a question. Please call again.");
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
        instructions: req.query.lang === "sw"
          ? "Jibu kwa Kiswahili rahisi. Toa ushauri mfupi na salama wa kilimo kwa mkulima nchini Kenya. Usitoe kipimo cha viuatilifu wala utambuzi wa uhakika wa ugonjwa; elekeza kwa afisa ugani aliyehitimu."
          : "Reply in clear English. Give one short, safe, practical farming learning tip for a farmer in Kenya. Do not give pesticide dosage or diagnose a crop disease with certainty; refer to a qualified local extension officer.",
        input: spoken,
        max_output_tokens: 180
      });
      voice.say({ language: req.query.lang === "sw" ? "sw-KE" : "en-KE" }, response.output_text || (req.query.lang === "sw" ? "Tafadhali wasiliana na afisa ugani wa eneo lako." : "Please contact your local agricultural extension officer for help."));
    } catch (_error) {
      voice.say({ language: req.query.lang === "sw" ? "sw-KE" : "en-KE" }, req.query.lang === "sw" ? "Msaidizi wa kilimo hapatikani kwa sasa. Tafadhali jaribu tena." : "Our farming assistant is temporarily unavailable. Please try again later.");
    }
  } else {
    voice.say({ language: req.query.lang === "sw" ? "sw-KE" : "en-KE" }, req.query.lang === "sw" ? "Huduma ya AI bado haijawekwa. Tafadhali tumia tovuti au wasiliana na afisa ugani." : "The AI helpline has not been configured yet. Please use the website or contact your local agricultural extension officer.");
  }
  res.type("text/xml").send(voice.toString());
});

app.listen(PORT, () => console.log(`AI Mkulima server listening on port ${PORT}`));
