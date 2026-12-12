# AI MKULIMA

Bilingual (English/Kiswahili) farming education starter for farmers in Kenya.

## Included
- Responsive farming lessons and search.
- English/Kiswahili interface.
- Browser voice playback using voices installed on the visitor's phone.
- Optional server-side AI answers through the OpenAI API.
- Twilio webhook starter for inbound WhatsApp text and phone voice questions.
- Health check at `/health`.

## Run locally
1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and add your own service credentials.
4. Run `npm start` and open `http://localhost:3000`.

The website and prepared lessons work without API credentials. The live AI endpoint requires `OPENAI_API_KEY`. Keep all keys on the server; never put them in `app.js`, HTML, or a public repository.

## Deploy
A `render.yaml` blueprint is included for Render. Create a new Blueprint from this GitHub repository and add the secret environment variables in the hosting dashboard. After deployment, set `PUBLIC_BASE_URL` to the exact HTTPS service URL.

## Phone and WhatsApp setup
The Twilio webhook starter is not active until you have a Twilio account, a phone/WhatsApp-enabled sender, and have configured:
- `TWILIO_AUTH_TOKEN`
- `PUBLIC_BASE_URL`
- WhatsApp incoming-message URL: `https://YOUR-DOMAIN/webhooks/twilio/whatsapp`
- Voice incoming-call URL: `https://YOUR-DOMAIN/webhooks/twilio/voice`

WhatsApp voice-note transcription is not implemented in this starter. It needs a media download and speech-to-text provider integration, plus testing for supported Kenyan languages. Browser voice playback depends on voices available on each visitor's device; it does not create a phone-call voice by itself.

## Safety and reliability
AI responses are educational, not a substitute for local agricultural extension advice. Do not use this starter to make pesticide dosage or disease-diagnosis decisions. Test all endpoints and provider language support before sharing the helpline publicly.
