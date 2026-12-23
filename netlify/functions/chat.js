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

  try {
    const payload = JSON.parse(event.body || '{}');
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
