'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');
const { autoTagText } = require('./autotag.js');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const FISH_API_BASE = 'https://api.fish.audio';
const MAX_JSON_BYTES = 25 * 1024 * 1024; // 25 MB for voice cloning audio samples
const publicVoicesCache = { fetchedAt: 0, items: [] };

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon'
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readJsonBody(req) {
  if (req.body !== undefined) {
    if (typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
      return Promise.resolve(req.body || {});
    }
    if (typeof req.body === 'string') {
      if (!req.body.trim()) return Promise.resolve({});
      try {
        return Promise.resolve(JSON.parse(req.body));
      } catch {
        return Promise.reject(Object.assign(new Error('Invalid JSON payload.'), { status: 400 }));
      }
    }
  }

  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;

    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_JSON_BYTES) {
        reject(Object.assign(new Error('Request payload too large (max 25 MB).'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('Invalid JSON payload.'), { status: 400 }));
      }
    });

    req.on('error', (err) => reject(err));
  });
}

function resolveApiKey(providedKey) {
  let key = String(providedKey || process.env.FISH_API_KEY || '').trim();
  key = key.replace(/^bearer\s+/i, '').replace(/^["']|["']$/g, '').trim();
  return key;
}

async function parseFishError(response) {
  const text = await response.text().catch(() => '');
  try {
    const parsed = JSON.parse(text);
    return parsed.message || parsed.detail || parsed.error || text || `Fish Audio HTTP ${response.status}`;
  } catch {
    return text || `Fish Audio HTTP ${response.status}`;
  }
}

async function handleCheckKey(req, res) {
  const body = await readJsonBody(req);
  const apiKey = resolveApiKey(body.apiKey);

  if (!apiKey || apiKey.length < 10 || /\s/.test(apiKey)) {
    return sendJson(res, 200, {
      valid: false,
      code: 'invalid_key',
      error: !apiKey ? 'Please enter a Fish Audio API key.' : 'Fish Audio API Key format is invalid.'
    });
  }

  const headers = { Authorization: `Bearer ${apiKey}` };
  const [keyRes, modelsRes, creditRes] = await Promise.all([
    fetch(`${FISH_API_BASE}/apikey/self`, { headers }),
    fetch(`${FISH_API_BASE}/model?self=true&page_size=50`, { headers }).catch(() => null),
    fetch(`${FISH_API_BASE}/wallet/self/api-credit`, { headers }).catch(() => null)
  ]);

  if (keyRes.status === 401) {
    return sendJson(res, 200, {
      valid: false,
      code: 'invalid_key',
      error: 'Invalid or revoked Fish Audio API key (401).'
    });
  }
  if (keyRes.status === 403) {
    return sendJson(res, 200, {
      valid: false,
      code: 'access_denied',
      error: 'Access denied for this Fish Audio API key (403).'
    });
  }
  if (keyRes.status === 429) {
    return sendJson(res, 200, {
      valid: false,
      code: 'rate_limited',
      error: 'Fish Audio rate limit reached (429). Please try again shortly.'
    });
  }

  let keyInfo = null;
  if (keyRes.ok) {
    keyInfo = await keyRes.json().catch(() => null);
  } else if (!modelsRes || !modelsRes.ok) {
    const msg = await parseFishError(keyRes);
    return sendJson(res, 200, { valid: false, code: 'error', error: msg });
  }

  const scopes = Array.isArray(keyInfo?.effective_scopes) ? keyInfo.effective_scopes : null;
  if (keyRes.ok && !scopes && !(modelsRes && modelsRes.ok)) {
    return sendJson(res, 200, {
      valid: false,
      code: 'invalid_key',
      error: 'Could not verify Fish Audio API key scopes.'
    });
  }

  const hasTtsScope = scopes ? scopes.includes('tts:write') : true;
  if (!hasTtsScope) {
    return sendJson(res, 200, {
      valid: false,
      code: 'access_denied',
      error: 'This API Key does not have tts:write permission.'
    });
  }

  const spendRemaining = keyInfo?.spend_remaining_usd;
  const limited = spendRemaining !== null && spendRemaining !== undefined && Number(spendRemaining) <= 0;

  let creditData = null;
  if (creditRes && creditRes.ok) {
    creditData = await creditRes.json().catch(() => null);
  }

  let myModels = [];
  if (modelsRes && modelsRes.ok) {
    const modelsJson = await modelsRes.json().catch(() => null);
    const items = Array.isArray(modelsJson) ? modelsJson : (modelsJson && Array.isArray(modelsJson.items) ? modelsJson.items : []);
    myModels = items.map((m) => ({
      id: m._id || m.id || '',
      title: m.title || 'Untitled Voice',
      visibility: m.visibility || 'private',
      languages: m.languages || []
    })).filter((m) => m.id);
  }

  return sendJson(res, 200, {
    valid: true,
    tts: hasTtsScope,
    limited,
    spendRemainingUsd: spendRemaining ?? null,
    credit: creditData,
    models: myModels
  });
}

async function handleCheckModel(req, res) {
  const body = await readJsonBody(req);
  const modelId = String(body.modelId || '').trim();
  const apiKey = resolveApiKey(body.apiKey);

  if (!/^[a-f0-9]{32}$/i.test(modelId)) {
    return sendJson(res, 400, { valid: false, error: 'Voice Model ID must be a 32-character hexadecimal string.' });
  }

  const headers = {};
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const fishRes = await fetch(`${FISH_API_BASE}/model/${modelId}`, { headers });
  if (!fishRes.ok) {
    const errMsg = await parseFishError(fishRes);
    return sendJson(res, 200, { valid: false, error: errMsg });
  }

  const model = await fishRes.json().catch(() => ({}));
  return sendJson(res, 200, {
    valid: true,
    id: model._id || model.id || modelId,
    title: model.title || 'Custom Voice Model',
    description: model.description || '',
    visibility: model.visibility || 'unknown',
    languages: model.languages || [],
    author: model.author ? (model.author.nickname || model.author.username || '') : ''
  });
}

async function callFishTts({ apiKey, model, payload }) {
  return fetch(`${FISH_API_BASE}/v1/tts`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      model: model
    },
    body: JSON.stringify(payload)
  });
}

async function handleTts(req, res) {
  const body = await readJsonBody(req);
  const apiKey = resolveApiKey(body.apiKey);
  const text = String(body.text || '').trim();
  const model = String(body.model || 's3-pro-free').trim();
  const referenceId = String(body.referenceId || '').trim();
  const format = ['mp3', 'wav', 'opus'].includes(body.format) ? body.format : 'mp3';
  const mp3Bitrate = [64, 128, 192].includes(Number(body.mp3Bitrate)) ? Number(body.mp3Bitrate) : 128;
  const latency = ['normal', 'balanced'].includes(body.latency) ? body.latency : 'balanced';
  const speed = Number(body.speed);
  const paidFallback = Boolean(body.paidFallback);

  if (!apiKey) {
    return sendJson(res, 400, { error: 'Fish Audio API Key is required. Expand Fish Audio settings and enter your key.' });
  }
  if (!text) {
    return sendJson(res, 400, { error: 'Script text cannot be empty.' });
  }
  if (referenceId && !/^[a-f0-9]{32}$/i.test(referenceId)) {
    return sendJson(res, 400, { error: 'Invalid Voice Model ID (expected 32-character hex ID).' });
  }

  const basePayload = {
    text,
    format,
    mp3_bitrate: mp3Bitrate,
    normalize: true,
    latency,
    prosody: {
      speed: Number.isFinite(speed) && speed >= 0.5 && speed <= 2.0 ? Number(speed.toFixed(2)) : 1.0,
      volume: 0
    }
  };
  if (referenceId) {
    basePayload.reference_id = referenceId;
  }

  let activeModel = model;
  let fishRes = await callFishTts({ apiKey, model: activeModel, payload: basePayload });

  // Retry without optional prosody/latency if Fish Audio rejects optional fields for a specific model tier
  if (fishRes.status === 400 || fishRes.status === 422) {
    const minimalPayload = { text, format, mp3_bitrate: mp3Bitrate };
    if (referenceId) minimalPayload.reference_id = referenceId;
    fishRes = await callFishTts({ apiKey, model: activeModel, payload: minimalPayload });
  }

  // Optional paid fallback when s3-pro-free hits fair-use limits
  if (!fishRes.ok && paidFallback && activeModel.endsWith('-free') && (fishRes.status === 402 || fishRes.status === 429)) {
    activeModel = activeModel.replace(/-free$/, '');
    fishRes = await callFishTts({ apiKey, model: activeModel, payload: basePayload });
  }

  if (!fishRes.ok) {
    const errMsg = await parseFishError(fishRes);
    return sendJson(res, fishRes.status >= 400 ? fishRes.status : 502, {
      error: errMsg,
      model: activeModel
    });
  }

  const audioBuffer = Buffer.from(await fishRes.arrayBuffer());
  const contentType = format === 'wav' ? 'audio/wav' : (format === 'opus' ? 'audio/opus' : 'audio/mpeg');
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': audioBuffer.length,
    'X-Fish-Model': activeModel,
    'X-Fish-Reference-Id': referenceId || 'default',
    'Cache-Control': 'no-store'
  });
  res.end(audioBuffer);
}

async function handleCloneVoice(req, res) {
  const body = await readJsonBody(req);
  const apiKey = resolveApiKey(body.apiKey);
  const title = String(body.title || '').trim();
  const visibility = ['private', 'unlist', 'public'].includes(body.visibility) ? body.visibility : 'private';
  const trainMode = body.trainMode === 'fast' ? 'fast' : 'fast';
  const description = String(body.description || '').trim();
  const sampleText = String(body.sampleText || '').trim();
  const samples = Array.isArray(body.samples) ? body.samples : [];

  if (!apiKey) {
    return sendJson(res, 400, { error: 'Fish Audio API Key is required to clone a voice.' });
  }
  if (!title) {
    return sendJson(res, 400, { error: 'Please enter a name/title for your cloned voice.' });
  }
  if (samples.length === 0) {
    return sendJson(res, 400, { error: 'Please upload or record at least one clean audio sample (10–30s recommended).' });
  }

  const form = new FormData();
  form.append('type', 'tts');
  form.append('title', title);
  form.append('train_mode', trainMode);
  form.append('visibility', visibility);
  if (description) form.append('description', description);

  for (let i = 0; i < samples.length; i++) {
    const sample = samples[i];
    if (!sample || !sample.base64) continue;
    const rawBase64 = String(sample.base64).replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(rawBase64, 'base64');
    const mimeType = sample.mimeType || 'audio/mpeg';
    const filename = sample.filename || `sample-${i + 1}.mp3`;
    form.append('voices', new Blob([buffer], { type: mimeType }), filename);
    if (sampleText) {
      form.append('texts', sampleText);
    }
  }

  const fishRes = await fetch(`${FISH_API_BASE}/model`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form
  });

  if (!fishRes.ok) {
    const errMsg = await parseFishError(fishRes);
    return sendJson(res, fishRes.status >= 400 ? fishRes.status : 502, { error: errMsg });
  }

  const created = await fishRes.json().catch(() => ({}));
  const id = created._id || created.id || '';
  return sendJson(res, 200, {
    ok: true,
    id,
    title: created.title || title,
    visibility: created.visibility || visibility,
    model: created
  });
}

async function handleAutoTag(req, res) {
  const body = await readJsonBody(req);
  const text = String(body.text || '');
  const intensity = ['subtle', 'balanced', 'expressive'].includes(body.intensity) ? body.intensity : 'balanced';
  const aiProvider = String(body.aiProvider || 'builtin');
  const aiApiKey = String(body.aiApiKey || '').trim();

  if (!text.trim()) {
    return sendJson(res, 400, { error: 'Please paste or write a script before running Auto Tag.' });
  }

  // Optional LLM AI Enhance (Gemini or OpenAI) when user supplies an AI key
  if (aiApiKey && (aiProvider === 'gemini' || aiProvider === 'openai')) {
    const systemInstruction = [
      'You are an ElevenLabs / Fish Audio voice-acting script enhancer.',
      'Insert Fish Audio inline square-bracket tags into the user script WITHOUT changing, translating, or deleting any spoken words or dialogue labels (S1:, S2:).',
      'Allowed tags: [laughing], [chuckling], [giggling], [sobbing], [crying loudly], [sigh], [gasp], [whispering], [excited], [happy], [sad], [angry], [shouting], [curious], [short pause], [long pause].',
      'Place tags naturally right before emotional clauses, crying/laughter moments, and dramatic beats. Keep it tasteful (1-3 tags per paragraph).',
      'Return ONLY the tagged script text with no markdown fences or explanations.'
    ].join(' ');

    try {
      let tagged = '';
      if (aiProvider === 'gemini') {
        const modelName = String(body.aiModel || 'gemini-2.5-flash');
        const gRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(aiApiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemInstruction }] },
              contents: [{ role: 'user', parts: [{ text }] }],
              generationConfig: { temperature: 0.3 }
            })
          }
        );
        if (gRes.ok) {
          const gJson = await gRes.json();
          tagged = gJson?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
        }
      } else if (aiProvider === 'openai') {
        const modelName = String(body.aiModel || 'gpt-4o-mini');
        const oRes = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${aiApiKey}`
          },
          body: JSON.stringify({
            model: modelName,
            temperature: 0.3,
            messages: [
              { role: 'system', content: systemInstruction },
              { role: 'user', content: text }
            ]
          })
        });
        if (oRes.ok) {
          const oJson = await oRes.json();
          tagged = oJson?.choices?.[0]?.message?.content?.trim() || '';
        }
      }

      if (tagged) {
        return sendJson(res, 200, { text: tagged, engine: aiProvider });
      }
    } catch {
      // Fall through cleanly to local engine
    }
  }

  const result = autoTagText(text, { intensity });
  return sendJson(res, 200, {
    text: result.text,
    stats: result.stats,
    engine: 'builtin'
  });
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function prepareEdgeSsmlInput(rawText) {
  const tokenMap = new Map();
  let counter = 0;

  // Preserve pause tags as placeholders, strip other Fish [tags] so Edge doesn't read them aloud
  const withPlaceholders = String(rawText || '')
    .replace(/\[pause\s*=\s*(\d+)\]/gi, (_, ms) => {
      const clamped = Math.min(5000, Math.max(100, Number(ms) || 500));
      const key = `__BREAK_${counter++}__`;
      tokenMap.set(key, `<break time="${clamped}ms"/>`);
      return ` ${key} `;
    })
    .replace(/\[short pause\]|\[break\]/gi, () => {
      const key = `__BREAK_${counter++}__`;
      tokenMap.set(key, '<break time="500ms"/>');
      return ` ${key} `;
    })
    .replace(/\[pause\]/gi, () => {
      const key = `__BREAK_${counter++}__`;
      tokenMap.set(key, '<break time="1000ms"/>');
      return ` ${key} `;
    })
    .replace(/\[long pause\]|\[long-break\]/gi, () => {
      const key = `__BREAK_${counter++}__`;
      tokenMap.set(key, '<break time="1800ms"/>');
      return ` ${key} `;
    })
    .replace(/\[[^\]]+\]/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  let escaped = escapeXml(withPlaceholders);
  tokenMap.forEach((breakTag, key) => {
    escaped = escaped.replace(key, breakTag);
  });
  return escaped;
}

async function fetchGoogleBackupTts(text, lang) {
  const clean = String(text || '').replace(/\[[^\]]+\]/g, ' ').replace(/\s{2,}/g, ' ').trim();
  if (!clean) throw new Error('Text cannot be empty.');

  // Google TTS accepts ~180 chars per request; split cleanly at punctuation/spaces
  const chunks = [];
  let remaining = clean;
  while (remaining.length > 0) {
    if (remaining.length <= 180) {
      chunks.push(remaining);
      break;
    }
    let cut = remaining.lastIndexOf(' ', 180);
    if (cut < 40) cut = 180;
    chunks.push(remaining.slice(0, cut).trim());
    remaining = remaining.slice(cut).trim();
  }

  const buffers = [];
  for (const part of chunks) {
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=${encodeURIComponent(lang)}&client=tw-ob&q=${encodeURIComponent(part)}`;
    const r = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    if (!r.ok) throw new Error(`Google backup TTS failed (HTTP ${r.status})`);
    buffers.push(Buffer.from(await r.arrayBuffer()));
  }
  return Buffer.concat(buffers);
}

async function handleEdgeTts(req, res) {
  const body = await readJsonBody(req);
  const voice = String(body.voice || 'bn-BD-NabanitaNeural').trim();
  const text = String(body.text || '').trim();
  const ratePct = Math.max(-50, Math.min(100, Number(body.ratePct) || 0));
  const pitchHz = Math.max(-50, Math.min(50, Number(body.pitchHz) || 0));

  if (!text) {
    return sendJson(res, 400, { error: 'Script text cannot be empty.' });
  }

  if (voice === 'g:bn' || voice === 'g:en') {
    const lang = voice === 'g:bn' ? 'bn' : 'en';
    const mp3 = await fetchGoogleBackupTts(text, lang);
    res.writeHead(200, {
      'Content-Type': 'audio/mpeg',
      'Content-Length': mp3.length,
      'X-TTS-Provider': 'google-backup',
      'Cache-Control': 'no-store'
    });
    res.end(mp3);
    return;
  }

  const ssmlInput = prepareEdgeSsmlInput(text);
  if (!ssmlInput) {
    return sendJson(res, 400, { error: 'No speakable text found.' });
  }

  const rateStr = `${ratePct >= 0 ? '+' : ''}${ratePct}%`;
  const pitchStr = `${pitchHz >= 0 ? '+' : ''}${pitchHz}Hz`;

  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(ssmlInput, { rate: rateStr, pitch: pitchStr });
    const chunks = [];
    for await (const chunk of audioStream) {
      chunks.push(chunk);
    }
    const mp3 = Buffer.concat(chunks);
    res.writeHead(200, {
      'Content-Type': 'audio/mpeg',
      'Content-Length': mp3.length,
      'X-TTS-Provider': 'edge-neural',
      'Cache-Control': 'no-store'
    });
    res.end(mp3);
  } catch (edgeErr) {
    // Automatic Google backup fallback when Edge fails for Bengali/English/Hindi
    const fallbackLang = voice.startsWith('bn-') ? 'bn' : (voice.startsWith('hi-') ? 'hi' : 'en');
    try {
      const mp3 = await fetchGoogleBackupTts(text, fallbackLang);
      res.writeHead(200, {
        'Content-Type': 'audio/mpeg',
        'Content-Length': mp3.length,
        'X-TTS-Provider': 'google-fallback',
        'Cache-Control': 'no-store'
      });
      res.end(mp3);
    } catch {
      return sendJson(res, 502, { error: edgeErr.message || 'Built-in voice synthesis failed.' });
    }
  } finally {
    try { tts.close(); } catch {}
  }
}

async function handlePublicFishVoices(req, res) {
  const now = Date.now();
  if (publicVoicesCache.items.length > 0 && now - publicVoicesCache.fetchedAt < 5 * 60 * 1000) {
    return sendJson(res, 200, { items: publicVoicesCache.items, cached: true });
  }

  try {
    const [topRes, bnRes] = await Promise.all([
      fetch(`${FISH_API_BASE}/model?page_size=12&sort_by=task_count`),
      fetch(`${FISH_API_BASE}/model?page_size=8&language=bn&sort_by=score`).catch(() => null)
    ]);

    const seen = new Map();
    const collect = async (response, tag) => {
      if (!response || !response.ok) return;
      const data = await response.json().catch(() => null);
      const list = Array.isArray(data) ? data : (data && Array.isArray(data.items) ? data.items : []);
      list.forEach((m) => {
        const id = m._id || m.id;
        if (!id || seen.has(id)) return;
        const langs = Array.isArray(m.languages) ? m.languages.join(', ') : '';
        seen.set(id, {
          id,
          title: m.title || 'Public Voice',
          languages: langs || tag,
          group: tag === 'bn' ? 'Fish Audio — Bengali Public' : 'Fish Audio — Popular Public'
        });
      });
    };

    await collect(bnRes, 'bn');
    await collect(topRes, 'popular');

    const items = Array.from(seen.values());
    publicVoicesCache.fetchedAt = now;
    publicVoicesCache.items = items;
    return sendJson(res, 200, { items, cached: false });
  } catch (err) {
    return sendJson(res, 200, { items: publicVoicesCache.items || [], error: err.message });
  }
}

function serveStatic(req, res, pathname) {
  const safePath = pathname === '/' ? '/index.html' : pathname;
  const resolved = path.resolve(PUBLIC_DIR, '.' + safePath);
  if (!resolved.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(resolved, (err, content) => {
    if (err) {
      res.writeHead(err.code === 'ENOENT' ? 404 : 500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(err.code === 'ENOENT' ? 'Not Found' : 'Server Error');
      return;
    }
    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(content);
  });
}

async function handleRequest(req, res) {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = decodeURIComponent(url.pathname);

    if (req.method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, name: 'Roman Voice Cloning', version: '1.0.0' });
    }
    if (req.method === 'GET' && pathname === '/api/fish/public-voices') {
      return await handlePublicFishVoices(req, res);
    }
    if (req.method === 'POST' && pathname === '/api/edge/tts') {
      return await handleEdgeTts(req, res);
    }
    if (req.method === 'POST' && pathname === '/api/fish/check-key') {
      return await handleCheckKey(req, res);
    }
    if (req.method === 'POST' && pathname === '/api/fish/check-model') {
      return await handleCheckModel(req, res);
    }
    if (req.method === 'POST' && pathname === '/api/fish/tts') {
      return await handleTts(req, res);
    }
    if (req.method === 'POST' && pathname === '/api/fish/clone') {
      return await handleCloneVoice(req, res);
    }
    if (req.method === 'POST' && pathname === '/api/autotag') {
      return await handleAutoTag(req, res);
    }

    if (req.method === 'GET' || req.method === 'HEAD') {
      return serveStatic(req, res, pathname);
    }

    sendJson(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    const status = err.status || 500;
    sendJson(res, status, { error: err.message || 'Internal Server Error' });
  }
}

function createAppServer() {
  return http.createServer(handleRequest);
}

if (require.main === module) {
  const server = createAppServer();
  server.listen(PORT, HOST, () => {
    console.log(`Roman Voice Cloning running at http://${HOST}:${PORT}`);
  });
}

function wrapVercelHandler(allowedMethod, fn) {
  return async function vercelHandler(req, res) {
    if (allowedMethod && req.method !== allowedMethod) {
      return sendJson(res, 405, { error: 'Method not allowed' });
    }
    try {
      return await fn(req, res);
    } catch (err) {
      return sendJson(res, err.status || 500, { error: err.message || 'Internal Server Error' });
    }
  };
}

module.exports = {
  createAppServer,
  handleRequest,
  prepareEdgeSsmlInput,
  wrapVercelHandler,
  sendJson,
  handleCheckKey,
  handleCheckModel,
  handleTts,
  handleCloneVoice,
  handleAutoTag,
  handleEdgeTts,
  handlePublicFishVoices
};
