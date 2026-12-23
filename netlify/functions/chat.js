exports.handler = async (event) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'Method not allowed' })
    };
  }

  try {
    const payload = JSON.parse(event.body || '{}');
    const images = Array.isArray(payload.images) ? payload.images : [];

    // ── VISION ROUTE: Google Gemini when user attaches/captures photo(s) ──
    if (images.length > 0) {
      const geminiKey = process.env.GEMINI_API_KEY;
      if (!geminiKey) {
        return {
          statusCode: 200,
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            choices: [{
              message: {
                role: 'assistant',
                content: 'Image received! To enable real AI vision (reading photos, screenshots, and camera shots), add a free **GEMINI_API_KEY** from Google AI Studio (`aistudio.google.com/apikey`) to **Netlify → Environment variables** and redeploy.'
              }
            }]
          })
        };
      }

      const lastUserMsg = [...(payload.messages || [])].reverse().find(m => m.role === 'user');
      const promptText = (lastUserMsg && lastUserMsg.content) || 'Describe and analyze this image clearly and concisely.';
      const parts = [{ text: promptText }];
      images.forEach(img => {
        if (img && img.data && img.mimeType) {
          parts.push({ inline_data: { mime_type: img.mimeType, data: img.data } });
        }
      });

      const visionModels = ['gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'];
      let gemData = null;
      let lastErr = 'All Vision models busy. Please retry in a moment.';
      for (const modelName of visionModels) {
        try {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 8000);
          const gemRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(geminiKey)}`,
            {
              method: 'POST',
              signal: ctrl.signal,
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ role: 'user', parts }],
                generationConfig: { maxOutputTokens: 1024, temperature: 0.4 }
              })
            }
          );
          clearTimeout(timer);
          const json = await gemRes.json();
          if (gemRes.ok && json?.candidates?.[0]?.content?.parts?.length) {
            gemData = json;
            break;
          }
          lastErr = json?.error?.message || `${modelName} returned ${gemRes.status}`;
        } catch (err) {
          lastErr = `${modelName} timeout`;
        }
      }
      if (!gemData) {
        return {
          statusCode: 503,
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ error: lastErr })
        };
      }
      const reply = gemData?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('\n').trim()
        || 'Could not analyze the image. Please try another photo.';

      return {
        statusCode: 200,
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ choices: [{ message: { role: 'assistant', content: reply } }] })
      };
    }

    // ── LIVE WEB SEARCH ROUTE: Gemini + Google Search Grounding ──
    if (payload.webSearch === true && process.env.GEMINI_API_KEY) {
      const geminiKey = process.env.GEMINI_API_KEY;
      const lastUserMsg = [...(payload.messages || [])].reverse().find(m => m.role === 'user');
      const queryText = (lastUserMsg && lastUserMsg.content) || '';
      const sysMsg = (payload.messages || []).find(m => m.role === 'system')?.content || '';
      const searchModels = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-3.1-flash-lite'];
      for (const modelName of searchModels) {
        try {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 12000);
          const gRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(geminiKey)}`,
            {
              method: 'POST',
              signal: ctrl.signal,
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                system_instruction: sysMsg ? { parts: [{ text: sysMsg }] } : undefined,
                contents: [{ role: 'user', parts: [{ text: queryText }] }],
                tools: [{ google_search: {} }],
                generationConfig: { maxOutputTokens: 768, temperature: 0.4 }
              })
            }
          );
          clearTimeout(timer);
          const gData = await gRes.json();
          const text = gData?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('\n').trim();
          if (gRes.ok && text) {
            return {
              statusCode: 200,
              headers: { ...headers, 'Content-Type': 'application/json' },
              body: JSON.stringify({ choices: [{ message: { role: 'assistant', content: text } }] })
            };
          }
        } catch (err) {
          // Try next search model, then fall back to Groq
        }
      }
    }

    // ── TEXT ROUTE: Ultra-fast Groq ──
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
      return {
        statusCode: 503,
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          error: 'Default GROQ_API_KEY is not configured in Netlify environment variables yet.'
        })
      };
    }

    const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: payload.model || 'openai/gpt-oss-120b',
        messages: payload.messages || [],
        temperature: payload.temperature ?? 0.5,
        max_tokens: payload.max_tokens ?? 1024,
        stream: false
      })
    });

    const data = await groqRes.json();
    if (!groqRes.ok) {
      return {
        statusCode: groqRes.status,
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: data.error?.message || 'Groq API error' })
      };
    }

    return {
      statusCode: 200,
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: err.message || 'Server proxy error' })
    };
  }
};
