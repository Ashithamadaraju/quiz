import express from 'express';

const app = express();
app.use(express.json());

// serve the static files (index.html in same folder)
app.use(express.static('.'));

// health check (optional)
app.get('/api/health', (req, res) => res.json({ ok: true }));

// proxy: browser -> (this) server -> OpenAI
app.post('/api/generate-questions', async (req, res) => {
  try {
    const { topic = 'General Knowledge', difficulty = 'Medium', count = 5 } = req.body || {};

    const sys = `You generate STRICT JSON for a quiz app. Respond with ONLY valid JSON (no prose, no code fences). Schema: {"questions":[{"id":number,"category":string,"difficulty":"Easy"|"Medium"|"Hard","question":string,"options":[string,string,string,string],"answerIndex":0|1|2|3,"explanation":string}]}. Ensure unique ids, exactly 4 options, exactly one correct answerIndex, concise explanations (<= 20 words).`;
    const user = `Create ${count} multiple-choice questions on the topic: ${topic} with ${difficulty} difficulty.`;

    // Node 18+ has global fetch
    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [{ role: 'system', content: sys }, { role: 'user', content: user }],
        temperature: 0.7
      })
    });

    if (!r.ok) return res.status(r.status).send(await r.text());

    const data = await r.json();
    let content = data.choices?.[0]?.message?.content?.trim() || '';
    if (content.startsWith('```')) content = content.replace(/^```[a-z]*\n?/i,'').replace(/```\s*$/,'');

    let json;
    try { json = JSON.parse(content); }
    catch { return res.status(500).send('Model did not return valid JSON.'); }

    res.json(json);
  } catch (e) {
    console.error(e);
    res.status(500).send(e.message || 'Server error');
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`ARV Quiz server running at http://localhost:${PORT}`));
