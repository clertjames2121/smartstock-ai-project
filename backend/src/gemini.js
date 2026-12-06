import { HttpError } from './middleware/auth.js'

// Talks to Google's Gemini API (Module 10b: "Explain with AI" on the Forecasting page).
// A free key: https://aistudio.google.com/apikey
//
// Settings come from backend/.env and are read every time, so a restart is enough after a change:
//   GEMINI_API_KEY     required. Without it the page still works, only the AI button says "not set up".
//   GEMINI_MODEL       optional. The model name (Google renames and retires models now and then).
//   GEMINI_BASE_URL    optional. Only the tests change this (they use a fake Gemini on this computer).
//   GEMINI_TIMEOUT_MS  optional. How long to wait for Gemini (default 20 seconds).
// A fast, light model. (Bigger models like gemini-3.8-flash took 5 to 10 seconds, which is too slow for a short summary.)
const DEFAULT_MODEL = 'gemini-3.5-flash-lite'
const DEFAULT_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta'

// Our own time limit (GEMINI_TIMEOUT_MS) stops the request with one of these two error names.
const isTooSlow = (error) => error?.name === 'TimeoutError' || error?.name === 'AbortError'

// Gemini was reachable but did not finish in time. This is NOT an internet problem, so the message says so.
const tooSlowError = () =>
  new HttpError(504, 'Gemini took too long to answer. Try again, or set a faster GEMINI_MODEL in backend/.env.')

// Sends one question to Gemini and returns { text, model }.
// Every problem becomes an HttpError with a clear message. The API key is never put in a message.
export async function askGemini({ instructions, prompt }) {
  const key = (process.env.GEMINI_API_KEY || '').trim()
  if (!key) {
    throw new HttpError(503, 'AI explanations are not set up. Add GEMINI_API_KEY to backend/.env and restart the backend.')
  }
  const model = (process.env.GEMINI_MODEL || '').trim() || DEFAULT_MODEL
  const baseUrl = (process.env.GEMINI_BASE_URL || '').trim() || DEFAULT_BASE_URL
  const timeoutMs = Number(process.env.GEMINI_TIMEOUT_MS) || 20000

  let response
  try {
    response = await fetch(`${baseUrl}/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      // The key goes in a header, not in the web address, so it cannot end up in logs.
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instructions }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 2048 },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch (error) {
    // Two different problems get two different messages: Gemini was too slow, or the request never got through.
    if (isTooSlow(error)) throw tooSlowError()
    throw new HttpError(502, 'Could not reach Gemini. Check your internet connection and try again.')
  }

  if (response.status === 429) {
    throw new HttpError(429, 'The free Gemini limit was reached. Wait a minute and try again.')
  }
  if (!response.ok) {
    // Google explains the problem in the body. Show it in the backend terminal only, without the key.
    const body = await response.json().catch(() => ({}))
    const detail = String(body.error?.message || response.statusText).replaceAll(key, '***')
    console.error(`Gemini error ${response.status}: ${detail}`)
    if ([400, 401, 403, 404].includes(response.status)) {
      throw new HttpError(502, 'Gemini refused the request. Check GEMINI_API_KEY and GEMINI_MODEL in backend/.env.')
    }
    throw new HttpError(502, 'Gemini had a problem. Try again in a moment.')
  }

  let data
  try {
    data = await response.json()
  } catch (error) {
    // The time limit also covers reading the answer, so a slow answer can end here too.
    if (isTooSlow(error)) throw tooSlowError()
    throw new HttpError(502, 'Gemini sent an answer that could not be read. Try again.')
  }

  // The answer is in candidates[0].content.parts[].text. (Parts marked "thought" are the model's notes, not the answer.)
  const parts = data.candidates?.[0]?.content?.parts ?? []
  const text = parts.filter((p) => !p.thought).map((p) => p.text ?? '').join('').trim()
  if (!text) throw new HttpError(502, 'Gemini returned no text. Try again.')
  return { text, model }
}
