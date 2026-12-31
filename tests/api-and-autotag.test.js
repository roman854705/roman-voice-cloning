'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createAppServer, prepareEdgeSsmlInput } = require('../lib/backend.js');
const vercelAutotag = require('../api/autotag.js');
const vercelHealth = require('../api/health.js');
const { autoTagText, prepareForFishAudio } = require('../lib/autotag.js');

test('autoTagText detects Bengali crying, laughing, and dramatic pauses accurately', () => {
  const script = [
    'S1: হাহা! দারুণ খবর শুনেছি আজকে!',
    'S2: কিন্তু সেদিন আমি অঝোরে কেঁদেছিলাম... সব শেষ হয়ে গেছে।'
  ].join('\n');

  const result = autoTagText(script, { intensity: 'balanced' });
  assert.match(result.text, /^S1:\s*\[laughing\]/m);
  assert.match(result.text, /\[crying loudly\]|\[sobbing\]/);
  assert.match(result.text, /\[pause=1000\]/);
  assert.ok(result.stats.tagsAdded >= 2);

  const safeResult = autoTagText(script, { intensity: 'subtle' });
  assert.doesNotMatch(safeResult.text, /\[crying loudly\]/);
});

test('autoTagText detects English whispering, anger, and questions', () => {
  const script = "Don't tell anyone this secret. Why did you do that? How dare you!";
  const result = autoTagText(script, { intensity: 'expressive' });
  assert.match(result.text, /\[whispering\]/);
  assert.match(result.text, /\[curious\]/);
  assert.match(result.text, /\[shouting\]|\[angry\]/);
});

test('prepareForFishAudio strips pause tokens cleanly and prepends global emotion', () => {
  const out = prepareForFishAudio('Hello [pause=500] world [pause=2000] end.', 'sad');
  assert.equal(out, '[sad] Hello world end.');
});

test('HTTP server serves HTML, avatar photo, health check, and autotag API', async () => {
  const server = createAppServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);

    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.match(html, /Roman Voice Cloning/);
    assert.match(html, /roman-avatar\.jpg/);
    assert.match(html, /vs-dl-audio/);
    assert.match(html, /vs-dl-srt/);
    assert.doesNotMatch(html, /whatsapp|facebook|youtube|lwshohagh/i);

    const imgRes = await fetch(`${baseUrl}/assets/roman-avatar.jpg`);
    assert.equal(imgRes.status, 200);
    assert.equal(imgRes.headers.get('content-type'), 'image/jpeg');

    const atRes = await fetch(`${baseUrl}/api/autotag`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'হাহা দারুণ! কিন্তু এখন খুব কষ্ট লাগছে।' })
    });
    assert.equal(atRes.status, 200);
    const atJson = await atRes.json();
    assert.match(atJson.text, /\[laughing\]/);

    const badTtsRes = await fetch(`${baseUrl}/api/fish/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'hello' })
    });
    assert.equal(badTtsRes.status, 400);

    const badEdgeRes = await fetch(`${baseUrl}/api/edge/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '' })
    });
    assert.equal(badEdgeRes.status, 400);

    const shortKeyRes = await fetch(`${baseUrl}/api/fish/check-key`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey: 'short' })
    });
    assert.equal(shortKeyRes.status, 200);
    const shortKeyJson = await shortKeyRes.json();
    assert.equal(shortKeyJson.valid, false);
    assert.equal(shortKeyJson.code, 'invalid_key');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('prepareEdgeSsmlInput escapes XML, strips Fish tags, and converts pauses to SSML breaks', () => {
  const ssml = prepareEdgeSsmlInput('[laughing] Hello & <world> [pause=500] Wait [long pause] end.');
  assert.equal(ssml, 'Hello &amp; &lt;world&gt; <break time="500ms"/> Wait <break time="1800ms"/> end.');
});

test('Vercel api/autotag.js and api/health.js handlers work with pre-parsed req.body', async () => {
  let statusCode = 0;
  let headers = {};
  let body = '';
  const mockRes = {
    writeHead(s, h) { statusCode = s; headers = h; },
    end(b) { body = b; }
  };

  await vercelHealth({ method: 'GET' }, mockRes);
  assert.equal(statusCode, 200);
  assert.equal(JSON.parse(body).ok, true);

  await vercelAutotag({
    method: 'POST',
    url: '/api/autotag',
    headers: { host: 'roman-voice-cloning.vercel.app' },
    body: { text: 'হাহা! দারুণ খবর!' }
  }, mockRes);
  assert.equal(statusCode, 200);
  const parsed = JSON.parse(body);
  assert.match(parsed.text, /\[laughing\]/);
  assert.equal(headers['Content-Type'], 'application/json; charset=utf-8');
});
