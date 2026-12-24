/**
 * Kio AI Proxy — Cloudflare Worker (100k free req/day)
 * Routes:
 *  - images.length > 0   → Gemini Vision (4-model fallback)
 *  - webSearch === true  → Gemini + Google Search Grounding (live real-time answers)
 *  - default             → Groq (openai/gpt-oss-120b) ultra-fast chat
 *
 * Deploy:
 *   cd cloudflare-worker
 *   npx wrangler secret put GROQ_API_KEY
 *   npx wrangler secret put GEMINI_API_KEY
 *   npx wrangler deploy
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

function jsonRes(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' }
  });
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    if (request.method !== 'POST') {
      return jsonRes({ error: 'Method not allowed' }, 405);
    }

    try {
      const payload = await request.json().catch(() => ({}));
      const images = Array.isArray(payload.images) ? payload.images : [];
      const messages = Array.isArray(payload.messages) ? payload.messages : [];
      const geminiKey = env.GEMINI_API_KEY;
      const groqKey = env.GROQ_API_KEY;

      // ── 1. VISION ROUTE (Gemini) ──
      if (images.length > 0) {
        if (!geminiKey) {
          return jsonRes({
            choices: [{
              message: {
                role: 'assistant',
                content: 'Add `GEMINI_API_KEY` via `npx wrangler secret put GEMINI_API_KEY` to enable image analysis.'
              }
            }]
          });
        }
        const lastUserMsg = [...messages].reverse().find(m => m.role === 'user');
        const promptText = (lastUserMsg && lastUserMsg.content) || 'Describe and analyze this image clearly and concisely.';
        const parts = [{ text: promptText }];
        for (const img of images) {
          if (img && img.data && img.mimeType) {
            parts.push({ inline_data: { mime_type: img.mimeType, data: img.data } });
          }
        }
        const visionModels = ['gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-3.1-flash-lite'];
        let lastErr = 'All vision models busy.';
        for (const modelName of visionModels) {
          try {
            const gemRes = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(geminiKey)}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  contents: [{ role: 'user', parts }],
                  generationConfig: { maxOutputTokens: 1024, temperature: 0.4 }
                })
              }
            );
            const json = await gemRes.json();
            const reply = json?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('\n').trim();
            if (gemRes.ok && reply) {
              return jsonRes({ choices: [{ message: { role: 'assistant', content: reply } }] });
            }
            lastErr = json?.error?.message || `${modelName} HTTP ${gemRes.status}`;
          } catch (e) {
            lastErr = `${modelName} timeout`;
          }
        }
        return jsonRes({ error: lastErr }, 503);
      }

      // ── 2. LIVE WEB SEARCH ROUTE (Gemini + Google Search Grounding) ──
      if (payload.webSearch === true && geminiKey) {
        const lastUserMsg = [...messages].reverse().find(m => m.role === 'user');
        const queryText = (lastUserMsg && lastUserMsg.content) || '';
        const sysMsg = messages.find(m => m.role === 'system')?.content || '';
        const searchModels = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-3.1-flash-lite'];
        for (const modelName of searchModels) {
          try {
            const gRes = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(geminiKey)}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  system_instruction: sysMsg ? { parts: [{ text: sysMsg }] } : undefined,
                  contents: [{ role: 'user', parts: [{ text: queryText }] }],
                  tools: [{ google_search: {} }],
                  generationConfig: { maxOutputTokens: 768, temperature: 0.4 }
                })
              }
            );
            const gData = await gRes.json();
            const text = gData?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('\n').trim();
            if (gRes.ok && text) {
              const sources = (gData?.candidates?.[0]?.groundingMetadata?.groundingChunks || [])
                .map(c => c?.web)
                .filter(w => w && w.uri)
                .slice(0, 4);
              return jsonRes({
                choices: [{ message: { role: 'assistant', content: text } }],
                sources
              });
            }
          } catch (e) {
            // Fall through to next model or Groq
          }
        }
      }

      // ── 3. TEXT ROUTE (Ultra-fast Groq) ──
      if (!groqKey) {
        return jsonRes({ error: 'GROQ_API_KEY secret not configured in Cloudflare Worker.' }, 503);
      }

      const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${groqKey}`
        },
        body: JSON.stringify({
          model: payload.model || 'openai/gpt-oss-120b',
          messages,
          temperature: payload.temperature ?? 0.6,
          max_tokens: payload.max_tokens ?? 1024,
          stream: false
        })
      });

      const data = await groqRes.json();
      if (!groqRes.ok) {
        return jsonRes({ error: data.error?.message || 'Groq API error' }, groqRes.status);
      }
      return jsonRes(data, 200);
    } catch (err) {
      return jsonRes({ error: err.message || 'Worker proxy error' }, 500);
    }
  }
};
