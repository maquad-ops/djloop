// C:\Mauro\node\djloop\backend\services\llmClient.js
const LLM_URL = process.env.LLM_URL || 'http://127.0.0.1:8080';
const TIMEOUT_MS = Number(process.env.LLM_TIMEOUT_MS) || 300000;
const MAX_TOKENS = Number(process.env.LLM_MAX_TOKENS) || 160;

export const SYSTEM_PROMPT = `Sei il motore di una console musicale.
Rispondi SOLO con JSON compatto su una riga, senza spazi superflui e senza markdown.
Schema: {"bpm":60-200,"tracks":{"kick|snare|hihat|bass":{"steps":"16 caratteri 0/1","volume":0-1}},"message":"max 6 parole"}
Includi solo i campi da modificare. Se non serve modificare nulla, rispondi {"message":"nessuna modifica"}.`;

/**
 * Invia un messaggio a llama-server (API compatibile OpenAI).
 * Opzioni: system (prompt di sistema), maxTokens (limite di generazione).
 * Non lancia mai eccezioni: restituisce { ok, content } oppure { ok:false, error }.
 */
export async function askLlm(userContent, { system = SYSTEM_PROMPT, maxTokens = MAX_TOKENS } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(`${LLM_URL}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: userContent }
        ],
        temperature: 0.1,
        max_tokens: maxTokens,
        response_format: { type: 'json_object' },
        chat_template_kwargs: { enable_thinking: false }
      })
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data = await res.json();
    return { ok: true, content: data.choices?.[0]?.message?.content ?? '' };
  } catch (err) {
    const reason = err.name === 'AbortError'
      ? `timeout dopo ${TIMEOUT_MS / 1000} s`
      : 'server non raggiungibile';
    return { ok: false, error: `LLM: ${reason}` };
  } finally {
    clearTimeout(timer);
  }
}

/** Verifica rapida che llama-server risponda. */
export async function checkLlmHealth() {
  try {
    const res = await fetch(`${LLM_URL}/health`, { signal: AbortSignal.timeout(2000) });
    return res.ok;
  } catch {
    return false;
  }
}