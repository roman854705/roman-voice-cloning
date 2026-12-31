(function () {
  'use strict';

  const STORAGE_KEYS = {
    theme: 'rvc_theme',
    apiKey: 'rvc_fish_api_key',
    voiceId: 'rvc_fish_voice_id',
    savedVoices: 'rvc_saved_voices',
    autoTagPrefs: 'rvc_autotag_prefs'
  };

  const DEFAULT_VOICES = [
    // Bengali (4)
    { id: 'bn-BD-NabanitaNeural', name: 'Fatima — Female (Bangladesh)', group: 'Bengali', engine: 'edge' },
    { id: 'bn-BD-PradeepNeural', name: 'Abdullah — Male (Bangladesh)', group: 'Bengali', engine: 'edge' },
    { id: 'bn-IN-TanishaaNeural', name: 'Ayesha — Female (India)', group: 'Bengali', engine: 'edge' },
    { id: 'bn-IN-BashkarNeural', name: 'Ibrahim — Male (India)', group: 'Bengali', engine: 'edge' },
    // English (US) (10)
    { id: 'en-US-ChristopherNeural', name: 'Omar — Male (US)', group: 'English (US)', engine: 'edge' },
    { id: 'en-US-GuyNeural', name: 'Yusuf — Male (US)', group: 'English (US)', engine: 'edge' },
    { id: 'en-US-AndrewNeural', name: 'Bilal — Male (US)', group: 'English (US)', engine: 'edge' },
    { id: 'en-US-EricNeural', name: 'Hamza — Male (US)', group: 'English (US)', engine: 'edge' },
    { id: 'en-US-SteffanNeural', name: 'Ali — Male (US)', group: 'English (US)', engine: 'edge' },
    { id: 'en-US-AriaNeural', name: 'Maryam — Female (US)', group: 'English (US)', engine: 'edge' },
    { id: 'en-US-JennyNeural', name: 'Khadija — Female (US)', group: 'English (US)', engine: 'edge' },
    { id: 'en-US-AvaNeural', name: 'Zainab — Female (US)', group: 'English (US)', engine: 'edge' },
    { id: 'en-US-EmmaNeural', name: 'Amina — Female (US)', group: 'English (US)', engine: 'edge' },
    { id: 'en-US-MichelleNeural', name: 'Hafsah — Female (US)', group: 'English (US)', engine: 'edge' },
    // English (UK) (4)
    { id: 'en-GB-RyanNeural', name: 'Idris — Male (UK)', group: 'English (UK)', engine: 'edge' },
    { id: 'en-GB-ThomasNeural', name: 'Musa — Male (UK)', group: 'English (UK)', engine: 'edge' },
    { id: 'en-GB-SoniaNeural', name: 'Safiya — Female (UK)', group: 'English (UK)', engine: 'edge' },
    { id: 'en-GB-LibbyNeural', name: 'Ruqayyah — Female (UK)', group: 'English (UK)', engine: 'edge' },
    // हिन्दी (2)
    { id: 'hi-IN-MadhurNeural', name: 'Imran — Male (India)', group: 'हिन्दी', engine: 'edge' },
    { id: 'hi-IN-SwaraNeural', name: 'Sana — Female (India)', group: 'हिन्दी', engine: 'edge' },
    // Backup (Google) (2)
    { id: 'g:bn', name: 'Noor — Female (Google backup)', group: 'Backup (Google)', engine: 'edge' },
    { id: 'g:en', name: 'Layla — Female (Google backup)', group: 'Backup (Google)', engine: 'edge' },
    // Fish Audio Default
    { id: 'fish:default', name: 'Fish Audio — Provider Default', group: 'Fish Audio', engine: 'fish' },
    { id: '933563129e564b19a115bedd57b7406a', name: 'Sarah — Expressive Voice', group: 'Fish Audio — Popular Public', engine: 'fish' }
  ];

  const EDGE_EMOTION_ADJUST = {
    normal: { rate: 0, pitch: 0 },
    happy: { rate: 6, pitch: 5 },
    excited: { rate: 12, pitch: 8 },
    sad: { rate: -10, pitch: -6 },
    angry: { rate: 8, pitch: 4 },
    fearful: { rate: 6, pitch: 6 },
    surprised: { rate: 8, pitch: 10 },
    sarcastic: { rate: -5, pitch: -3 },
    curious: { rate: 3, pitch: 5 },
    serious: { rate: -6, pitch: -5 },
    shouting: { rate: 10, pitch: 12 },
    disgusted: { rate: -8, pitch: -6 }
  };

  const state = {
    mode: 'single', // 'single' | 'dialogue'
    emotion: 'normal',
    apiKey: '',
    rememberKey: false,
    customVoiceId: '',
    customVoiceName: '',
    rememberModel: false,
    paidFallback: false,
    savedVoices: [],
    publicFishVoices: [],
    speakers: [
      { id: 'S1', voiceId: 'bn-BD-NabanitaNeural' },
      { id: 'S2', voiceId: 'bn-BD-PradeepNeural' }
    ],
    undoText: null,
    history: [],
    cache: new Map(),
    inflight: new Map(),
    currentAudio: null, // { url, ext, filename, srtText, label }
    autoTagPrefs: {
      intensity: 'subtle',
      provider: 'builtin',
      aiKey: ''
    },
    recordedBlob: null,
    mediaRecorder: null,
    recChunks: []
  };

  // DOM helpers
  const $ = (id) => document.getElementById(id);

  const els = {
    theme: $('vs-theme'),
    text: $('vs-text'),
    counter: $('vs-counter'),
    emotionBtn: $('vs-emotion-btn'),
    emotionLabel: $('vs-emotion-label'),
    emotionPop: $('vs-emotion-pop'),
    pauseBtn: $('vs-pause-btn'),
    pausePop: $('vs-pause-pop'),
    autotagBtn: $('vs-autotag-btn'),
    tagsBtn: $('vs-tags-btn'),
    tagsPop: $('vs-tags-pop'),
    undoTagBtn: $('vs-undo-tag'),
    clearBtn: $('vs-clear'),
    status: $('vs-status'),
    progress: $('vs-progress'),
    progIcon: $('vs-prog-icon'),
    progTitle: $('vs-prog-title'),
    progStage: $('vs-prog-stage'),
    progPct: $('vs-prog-pct'),
    progFill: $('vs-prog-fill'),
    progSub: $('vs-prog-sub'),
    audioBox: $('vs-audio'),
    audioLabel: $('vs-audio-label'),
    audioBadge: $('vs-audio-badge'),
    player: $('vs-player'),
    waveform: $('vs-waveform'),
    dlAudio: $('vs-dl-audio'),
    dlSrt: $('vs-dl-srt'),
    histCount: $('vs-hist-count'),
    histList: $('vs-history'),
    histClear: $('vs-hist-clear'),

    modeSingle: $('mode-single'),
    modeDialogue: $('mode-dialogue'),
    singleWrap: $('vs-single-wrap'),
    dialogueWrap: $('vs-dialogue-wrap'),
    voiceSelect: $('vs-voice'),
    previewBtn: $('vs-preview-btn'),
    addSpkBtn: $('vs-add-spk'),
    spkGrid: $('vs-spk-grid'),
    rate: $('vs-rate'),
    rateVal: $('vs-rate-val'),
    pitch: $('vs-pitch'),
    pitchVal: $('vs-pitch-val'),
    activeEnginePill: $('vs-active-engine-pill'),
    activeEnginePillText: $('vs-engine-pill-text'),
    goBtn: $('vs-go'),

    fishBadge: $('fish-conn-badge'),
    fishModelSelect: $('fish-api-model'),
    fishFallbackBtn: $('fish-paid-fallback-btn'),
    fishLatency: $('fish-latency-select'),
    fishStorageMode: $('fish-storage-mode'),
    fishActiveVoice: $('fish-active-voice-model'),
    fishCreditRow: $('fish-credit-row'),
    fishCreditVal: $('fish-credit-val'),
    fishStatus: $('fish-status'),
    fishKeyInput: $('fish-key'),
    fishKeyToggle: $('fish-key-toggle'),
    fishSaveKey: $('fish-save-key'),
    fishCheckKey: $('fish-check-key'),
    fishClearKey: $('fish-clear-key'),
    fishRememberKey: $('fish-remember-key'),
    fishModelInput: $('fish-model'),
    fishSaveModel: $('fish-save-model'),
    fishRestoreModel: $('fish-restore-model'),
    fishRememberModel: $('fish-remember-model'),
    fishConcurrency: $('fish-concurrency'),
    fishFreshGen: $('fish-fresh-gen'),
    fishClearCache: $('fish-clear-cache'),

    // Modals
    openCloneTop: $('vs-open-clone-top'),
    openCloneBtn: $('vs-open-clone'),
    cloneModal: $('clone-modal'),
    cloneTitle: $('clone-title'),
    cloneVisibility: $('clone-visibility'),
    cloneFiles: $('clone-files'),
    cloneRecBtn: $('clone-rec-btn'),
    cloneRecStatus: $('clone-rec-status'),
    cloneRecPreview: $('clone-rec-preview'),
    cloneSampleText: $('clone-sample-text'),
    cloneStatus: $('clone-status'),
    cloneSubmit: $('clone-submit'),

    openAutoTagSettings: $('vs-open-autotag-settings'),
    autoTagModal: $('autotag-modal'),
    atIntensity: $('at-intensity'),
    atProvider: $('at-provider'),
    atAiKeyWrap: $('at-ai-key-wrap'),
    atAiKey: $('at-ai-key'),
    atSaveBtn: $('at-save-btn')
  };

  function showStatus(msg, type, targetEl) {
    const el = targetEl || els.status;
    if (!msg) {
      el.hidden = true;
      el.textContent = '';
      return;
    }
    el.hidden = false;
    el.dataset.type = type || 'info';
    el.textContent = msg;
  }

  function setProgress(visible, opts) {
    if (!visible) {
      els.progress.hidden = true;
      return;
    }
    const o = opts || {};
    els.progress.hidden = false;
    if (o.icon) els.progIcon.textContent = o.icon;
    if (o.title) els.progTitle.textContent = o.title;
    if (o.stage) els.progStage.textContent = o.stage;
    if (typeof o.pct === 'number') {
      els.progPct.textContent = `${Math.round(o.pct)}%`;
      els.progFill.style.width = `${Math.min(100, Math.max(0, o.pct))}%`;
    }
    els.progSub.textContent = o.sub || '';
  }

  function updateCounter() {
    const val = els.text.value || '';
    const chars = val.length;
    const words = val.trim() ? val.trim().split(/\s+/).length : 0;
    els.counter.textContent = `${chars} characters · ${words} words`;
  }

  function insertAtCursor(snippet) {
    const ta = els.text;
    const start = ta.selectionStart ?? ta.value.length;
    const end = ta.selectionEnd ?? ta.value.length;
    const before = ta.value.slice(0, start);
    const after = ta.value.slice(end);
    ta.value = before + snippet + after;
    const pos = start + snippet.length;
    ta.focus();
    ta.setSelectionRange(pos, pos);
    updateCounter();
  }

  function closeAllPopovers(except) {
    [els.emotionPop, els.pausePop, els.tagsPop].forEach((pop) => {
      if (pop && pop !== except) pop.hidden = true;
    });
  }

  // Theme handling
  function applyTheme(theme) {
    const valid = ['dark', 'light', 'brand'].includes(theme) ? theme : 'dark';
    document.documentElement.setAttribute('data-theme', valid);
    els.theme.value = valid;
    try { localStorage.setItem(STORAGE_KEYS.theme, valid); } catch {}
  }

  // Voices list management
  function extractVoiceId(raw) {
    const match = String(raw || '').trim().match(/[a-f0-9]{32}/i);
    return match ? match[0].toLowerCase() : '';
  }

  function isFishVoiceId(id) {
    return id === 'fish:default' || /^[a-f0-9]{32}$/i.test(String(id || '').trim());
  }

  function getAllVoices() {
    const map = new Map();
    // Put user's custom / cloned Fish voices first at the top of the dropdown
    state.savedVoices.forEach((v) => {
      if (v && v.id) map.set(v.id, v);
    });
    DEFAULT_VOICES.forEach((v) => {
      if (!map.has(v.id)) map.set(v.id, v);
    });
    state.publicFishVoices.forEach((v) => {
      if (v && v.id && !map.has(v.id)) map.set(v.id, v);
    });
    return Array.from(map.values());
  }

  function renderVoiceDropdowns(explicitSelectedId) {
    const voices = getAllVoices();
    const grouped = new Map();
    voices.forEach((v) => {
      const grp = v.group || 'My Voice (Fish)';
      if (!grouped.has(grp)) grouped.set(grp, []);
      grouped.get(grp).push(v);
    });

    const buildOptions = (selectEl, selectedId) => {
      selectEl.innerHTML = '';
      grouped.forEach((items, groupName) => {
        const og = document.createElement('optgroup');
        og.label = groupName;
        items.forEach((item) => {
          const opt = document.createElement('option');
          opt.value = item.id;
          opt.textContent = /^[a-f0-9]{32}$/i.test(item.id)
            ? `${item.name} (${item.id.slice(0, 8)}…)`
            : item.name;
          og.appendChild(opt);
        });
        selectEl.appendChild(og);
      });
      const fallbackId = 'bn-BD-NabanitaNeural';
      const target = selectedId && voices.some((v) => v.id === selectedId) ? selectedId : fallbackId;
      selectEl.value = target;
    };

    const prevSingle = els.voiceSelect.value;
    const preferred = explicitSelectedId || prevSingle || state.customVoiceId || 'bn-BD-NabanitaNeural';
    buildOptions(els.voiceSelect, preferred);
    renderDialogueSpeakers();
    updateFishActiveUI();
  }

  function renderDialogueSpeakers() {
    const voices = getAllVoices();
    els.spkGrid.innerHTML = '';
    state.speakers.forEach((spk, idx) => {
      const row = document.createElement('div');
      row.className = 'spkRow';

      const badge = document.createElement('span');
      badge.className = 'spkRow__badge';
      badge.textContent = spk.id;

      const controls = document.createElement('div');
      controls.className = 'spkRow__controls';

      const select = document.createElement('select');
      select.className = 'vs-select vs-select--sm';
      const grouped = new Map();
      voices.forEach((v) => {
        const grp = v.group || 'Saved Fish Voices';
        if (!grouped.has(grp)) grouped.set(grp, []);
        grouped.get(grp).push(v);
      });
      grouped.forEach((items, groupName) => {
        const og = document.createElement('optgroup');
        og.label = groupName;
        items.forEach((v) => {
          const opt = document.createElement('option');
          opt.value = v.id;
          opt.textContent = /^[a-f0-9]{32}$/i.test(v.id) ? `${v.name} (${v.id.slice(0, 8)}…)` : v.name;
          og.appendChild(opt);
        });
        select.appendChild(og);
      });
      select.value = voices.some((v) => v.id === spk.voiceId) ? spk.voiceId : 'bn-BD-NabanitaNeural';

      const idInput = document.createElement('input');
      idInput.type = 'text';
      idInput.className = 'vs-input';
      idInput.style.height = '30px';
      idInput.style.fontSize = '11.5px';
      idInput.placeholder = `${spk.id} optional 32-char Fish Voice ID`;
      idInput.value = /^[a-f0-9]{32}$/i.test(spk.voiceId) ? spk.voiceId : '';

      select.addEventListener('change', () => {
        state.speakers[idx].voiceId = select.value;
        idInput.value = /^[a-f0-9]{32}$/i.test(select.value) ? select.value : '';
      });

      idInput.addEventListener('input', () => {
        const typed = idInput.value.trim();
        state.speakers[idx].voiceId = typed || select.value;
        if (voices.some((v) => v.id === typed)) {
          select.value = typed;
        }
      });

      controls.appendChild(select);
      controls.appendChild(idInput);
      row.appendChild(badge);
      row.appendChild(controls);
      els.spkGrid.appendChild(row);
    });
  }

  function addSavedVoice(id, name, group, selectImmediately) {
    const cleanId = extractVoiceId(id);
    if (!cleanId) return;
    const existingIdx = state.savedVoices.findIndex((v) => v.id === cleanId);
    const entry = {
      id: cleanId,
      name: name || `Custom Voice ${cleanId.slice(0, 8)}`,
      group: group || 'My Voice (Fish)'
    };
    if (existingIdx >= 0) {
      state.savedVoices[existingIdx] = entry;
    } else {
      state.savedVoices.unshift(entry);
    }
    try {
      localStorage.setItem(STORAGE_KEYS.savedVoices, JSON.stringify(state.savedVoices.slice(0, 40)));
    } catch {}
    renderVoiceDropdowns(selectImmediately ? cleanId : undefined);
  }

  function updateFishActiveUI() {
    els.fishStorageMode.textContent = state.rememberKey ? 'Saved Locally' : 'RAM Only';
    if (state.customVoiceId) {
      els.fishActiveVoice.textContent = state.customVoiceName
        ? `${state.customVoiceName}`
        : `${state.customVoiceId.slice(0, 10)}…`;
      els.fishActiveVoice.title = state.customVoiceId;
    } else {
      els.fishActiveVoice.textContent = 'Provider Default';
      els.fishActiveVoice.title = '';
    }

    if (els.activeEnginePill && els.activeEnginePillText) {
      const selected = els.voiceSelect.value || state.customVoiceId || 'bn-BD-NabanitaNeural';
      const opt = els.voiceSelect.options[els.voiceSelect.selectedIndex];
      const label = opt ? opt.textContent : selected;
      if (isFishVoiceId(selected)) {
        els.activeEnginePill.dataset.engine = 'fish';
        els.activeEnginePillText.textContent = `🐟 ${label}`;
      } else {
        els.activeEnginePill.dataset.engine = 'edge';
        els.activeEnginePillText.textContent = `🎙 ${label}`;
      }
    }
  }

  function setFishBadge(stateName, text) {
    els.fishBadge.dataset.state = stateName;
    els.fishBadge.textContent = text;
  }

  function cleanApiKey(raw) {
    return String(raw || '').trim().replace(/^bearer\s+/i, '').replace(/^["']|["']$/g, '').trim();
  }

  // Fish Audio API actions
  async function checkApiKey(quiet) {
    const key = cleanApiKey(els.fishKeyInput.value || state.apiKey);
    if (!key) {
      setFishBadge('error', 'No Key');
      if (!quiet) {
        showStatus('Please enter a Fish Audio API Key first.', 'error', els.fishStatus);
        showStatus('Please enter a Fish Audio API Key first.', 'error');
      }
      return false;
    }

    els.fishKeyInput.value = key;
    setFishBadge('checking', 'Checking...');
    els.fishCheckKey.disabled = true;
    els.fishCheckKey.textContent = 'Checking...';
    if (!quiet) showStatus('Verifying Fish Audio API Key...', 'info', els.fishStatus);

    try {
      const res = await fetch('/api/fish/check-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: key })
      });
      const data = await res.json();
      if (!data.valid) {
        const badgeLabel = data.code === 'access_denied'
          ? 'Access Denied'
          : (data.code === 'rate_limited' ? 'Rate Limited' : 'Invalid Key');
        setFishBadge('error', badgeLabel);
        els.fishCreditRow.hidden = true;
        if (!quiet) {
          showStatus(data.error || 'Fish Audio API key check failed.', 'error', els.fishStatus);
          showStatus(data.error || 'Fish Audio API key check failed.', 'error');
        }
        return false;
      }

      state.apiKey = key;
      if (state.rememberKey) {
        try { localStorage.setItem(STORAGE_KEYS.apiKey, key); } catch {}
      }

      const badgeText = data.limited ? 'Connected (Free Tier)' : 'Connected';
      setFishBadge('connected', badgeText);

      if (data.credit && data.credit.credit !== undefined) {
        els.fishCreditRow.hidden = false;
        els.fishCreditVal.textContent = String(data.credit.credit);
      } else if (data.spendRemainingUsd !== null && data.spendRemainingUsd !== undefined) {
        els.fishCreditRow.hidden = false;
        els.fishCreditVal.textContent = `$${Number(data.spendRemainingUsd).toFixed(2)}`;
      } else {
        els.fishCreditRow.hidden = true;
      }

      if (Array.isArray(data.models) && data.models.length > 0) {
        data.models.forEach((m) => addSavedVoice(m.id, m.title, 'My Voice (Fish)'));
      }

      if (!quiet) {
        const count = Array.isArray(data.models) ? data.models.length : 0;
        const msg = data.limited
          ? `Connected (Free Tier)! S3 Pro Free works cleanly. Loaded ${count} cloned voice(s).`
          : `Connected! Fish Audio API Key verified. Loaded ${count} cloned voice(s).`;
        showStatus(msg, 'success', els.fishStatus);
        showStatus(msg, 'success');
      }
      return true;
    } catch (err) {
      setFishBadge('error', 'Error');
      if (!quiet) {
        showStatus(`Connection error: ${err.message}`, 'error', els.fishStatus);
        showStatus(`Connection error: ${err.message}`, 'error');
      }
      return false;
    } finally {
      els.fishCheckKey.disabled = false;
      els.fishCheckKey.textContent = 'Check Key';
    }
  }

  async function applyCustomVoiceModel() {
    const id = extractVoiceId(els.fishModelInput.value);
    if (!id) {
      showStatus('Enter a valid 32-character Fish Audio Voice Model ID (or Fish Audio voice URL).', 'error');
      return;
    }
    els.fishModelInput.value = id;

    showStatus('Verifying Voice Model ID with Fish Audio...', 'info');
    try {
      const res = await fetch('/api/fish/check-model', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modelId: id, apiKey: state.apiKey || els.fishKeyInput.value.trim() })
      });
      const data = await res.json();
      const title = data.valid && data.title ? data.title : `Custom Voice ${id.slice(0, 8)}`;
      state.customVoiceId = id;
      state.customVoiceName = title;
      addSavedVoice(id, title, 'My Voice (Fish)', true);
      if (state.rememberModel) {
        try { localStorage.setItem(STORAGE_KEYS.voiceId, id); } catch {}
      }
      updateFishActiveUI();
      showStatus(
        data.valid
          ? `Voice Model active: ${title} (${id.slice(0, 10)}…)`
          : `Voice ID active (${id.slice(0, 10)}…). Ready to generate with your Fish Audio API key.`,
        'success'
      );
    } catch (err) {
      showStatus(`Could not verify voice model: ${err.message}`, 'error');
    }
  }

  // Audio Decoding, Stitching & Waveform
  function getAudioContext() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    return new Ctx();
  }

  function audioBufferToMp3Blob(buffer, kbps = 128) {
    if (!window.lamejs || !window.lamejs.Mp3Encoder) {
      throw new Error('MP3 encoder not loaded.');
    }
    const channels = Math.min(buffer.numberOfChannels, 2);
    const sampleRate = buffer.sampleRate;
    const mp3encoder = new window.lamejs.Mp3Encoder(channels, sampleRate, kbps);
    const mp3Chunks = [];
    const blockSize = 1152;

    const toInt16 = (f32) => {
      const out = new Int16Array(f32.length);
      for (let i = 0; i < f32.length; i++) {
        const s = Math.max(-1, Math.min(1, f32[i]));
        out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      return out;
    };

    const left16 = toInt16(buffer.getChannelData(0));
    const right16 = channels === 2 ? toInt16(buffer.getChannelData(1)) : null;

    for (let i = 0; i < left16.length; i += blockSize) {
      const leftChunk = left16.subarray(i, i + blockSize);
      const mp3buf = channels === 2 && right16
        ? mp3encoder.encodeBuffer(leftChunk, right16.subarray(i, i + blockSize))
        : mp3encoder.encodeBuffer(leftChunk);
      if (mp3buf.length > 0) mp3Chunks.push(mp3buf);
    }

    const endBuf = mp3encoder.flush();
    if (endBuf.length > 0) mp3Chunks.push(endBuf);

    return new Blob(mp3Chunks, { type: 'audio/mpeg' });
  }

  async function stitchAudioSegments(segments) {
    // segments: Array<{ buffer?: ArrayBuffer, pauseMs?: number }>
    const ctx = getAudioContext();
    try {
      const decoded = [];
      for (const seg of segments) {
        if (seg.pauseMs) {
          decoded.push({ pauseMs: seg.pauseMs });
        } else if (seg.buffer) {
          const audioBuf = await ctx.decodeAudioData(seg.buffer.slice(0));
          decoded.push({ audioBuf });
        }
      }

      const firstAudio = decoded.find((d) => d.audioBuf)?.audioBuf;
      if (!firstAudio) throw new Error('No audio decoded');

      const sampleRate = firstAudio.sampleRate;
      const numChannels = firstAudio.numberOfChannels;
      let totalFrames = 0;

      decoded.forEach((item) => {
        if (item.pauseMs) {
          totalFrames += Math.round((item.pauseMs / 1000) * sampleRate);
        } else {
          totalFrames += item.audioBuf.length;
        }
      });

      const out = ctx.createBuffer(numChannels, totalFrames, sampleRate);
      let cursor = 0;
      decoded.forEach((item) => {
        if (item.pauseMs) {
          cursor += Math.round((item.pauseMs / 1000) * sampleRate);
          return;
        }
        const buf = item.audioBuf;
        for (let c = 0; c < numChannels; c++) {
          const src = buf.getChannelData(Math.min(c, buf.numberOfChannels - 1));
          out.getChannelData(c).set(src, cursor);
        }
        cursor += buf.length;
      });

      return {
        blob: audioBufferToMp3Blob(out, 128),
        duration: out.duration,
        audioBuffer: out,
        ext: 'mp3'
      };
    } finally {
      ctx.close().catch(() => {});
    }
  }

  function drawWaveform(audioBuffer) {
    const canvas = els.waveform;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(300, Math.floor(rect.width || 600));
    const height = 52;
    canvas.width = width * dpr;
    canvas.height = height * dpr;

    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    if (!audioBuffer) return;
    const data = audioBuffer.getChannelData(0);
    const barCount = Math.floor(width / 4);
    const step = Math.max(1, Math.floor(data.length / barCount));

    ctx.fillStyle = '#0181ff';
    for (let i = 0; i < barCount; i++) {
      let peak = 0;
      const start = i * step;
      for (let j = 0; j < step && start + j < data.length; j++) {
        const v = Math.abs(data[start + j]);
        if (v > peak) peak = v;
      }
      const barH = Math.max(3, peak * (height - 10));
      const y = (height - barH) / 2;
      ctx.fillRect(i * 4, y, 2.5, barH);
    }
  }

  function formatSrtTime(sec) {
    const totalMs = Math.max(0, Math.round(sec * 1000));
    const ms = totalMs % 1000;
    const s = Math.floor(totalMs / 1000) % 60;
    const m = Math.floor(totalMs / 60000) % 60;
    const h = Math.floor(totalMs / 3600000);
    const pad = (n, w) => String(n).padStart(w, '0');
    return `${pad(h, 2)}:${pad(m, 2)}:${pad(s, 2)},${pad(ms, 3)}`;
  }

  function buildSrtSubtitles(rawText, totalDuration) {
    const cleaned = rawText
      .replace(/\[[^\]]+\]/g, '')
      .split(/\r?\n|(?<=[।.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (cleaned.length === 0 || !totalDuration) return '';
    const totalChars = cleaned.reduce((sum, s) => sum + s.length, 0) || 1;
    let cursor = 0;
    return cleaned.map((line, i) => {
      const slice = (line.length / totalChars) * totalDuration;
      const start = cursor;
      const end = Math.min(totalDuration, cursor + Math.max(0.4, slice));
      cursor = end;
      return `${i + 1}\n${formatSrtTime(start)} --> ${formatSrtTime(end)}\n${line}\n`;
    }).join('\n');
  }

  async function requestFishTts({ text, referenceId }) {
    const apiKey = cleanApiKey(state.apiKey || els.fishKeyInput.value);
    if (!apiKey) {
      throw new Error('Please enter your Fish Audio API Key in the Fish Audio panel.');
    }

    const model = els.fishModelSelect.value;
    const latency = els.fishLatency.value;
    const speed = 1 + Number(els.rate.value || 0) / 100;
    const cacheKey = JSON.stringify({ text, referenceId, model, speed, latency });

    if (!els.fishFreshGen.checked && state.cache.has(cacheKey)) {
      return state.cache.get(cacheKey).slice(0);
    }
    if (!els.fishFreshGen.checked && state.inflight.has(cacheKey)) {
      const shared = await state.inflight.get(cacheKey);
      return shared.slice(0);
    }

    const run = (async () => {
      const payload = {
        text,
        format: 'mp3',
        mp3_bitrate: 128,
        normalize: true,
        latency,
        prosody: {
          speed: Number.isFinite(speed) && speed >= 0.5 && speed <= 2.0 ? Number(speed.toFixed(2)) : 1.0,
          volume: 0
        }
      };
      if (referenceId) payload.reference_id = referenceId;

      let res = null;
      let usedProxy = false;

      // Call api.fish.audio directly from browser for lowest latency (matching LWS Voice Studio),
      // falling back to local /api/fish/tts proxy only on network/CORS error.
      try {
        res = await fetch('https://api.fish.audio/v1/tts', {
          method: 'POST',
          credentials: 'omit',
          cache: 'no-store',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            model
          },
          body: JSON.stringify(payload)
        });
      } catch {
        usedProxy = true;
      }

      if (usedProxy) {
        res = await fetch('/api/fish/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            apiKey,
            model,
            referenceId,
            text,
            format: 'mp3',
            mp3Bitrate: 128,
            latency,
            speed,
            paidFallback: state.paidFallback
          })
        });
      } else if (!res.ok && state.paidFallback && model.endsWith('-free') && (res.status === 402 || res.status === 429)) {
        const paidModel = model.replace(/-free$/, '');
        res = await fetch('https://api.fish.audio/v1/tts', {
          method: 'POST',
          credentials: 'omit',
          cache: 'no-store',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            model: paidModel
          },
          body: JSON.stringify(payload)
        });
      }

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        let errMsg = `Fish Audio TTS failed (HTTP ${res.status})`;
        try {
          const parsed = JSON.parse(errText);
          errMsg = parsed.error || parsed.message || parsed.detail || errMsg;
        } catch {
          if (errText) errMsg = errText;
        }
        throw new Error(errMsg);
      }

      const buf = await res.arrayBuffer();
      state.cache.set(cacheKey, buf.slice(0));
      return buf;
    })();

    state.inflight.set(cacheKey, run);
    try {
      const buf = await run;
      return buf.slice(0);
    } finally {
      state.inflight.delete(cacheKey);
    }
  }

  function addToHistory(entry) {
    state.history.unshift(entry);
    if (state.history.length > 20) {
      const removed = state.history.pop();
      if (removed && removed.url) URL.revokeObjectURL(removed.url);
    }
    renderHistory();
  }

  function renderHistory() {
    els.histCount.textContent = String(state.history.length);
    if (state.history.length === 0) {
      els.histList.innerHTML = '<p class="vs-empty">No saved voices.</p>';
      return;
    }

    els.histList.innerHTML = '';
    state.history.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'histItem';

      const top = document.createElement('div');
      top.className = 'histItem__top';

      const info = document.createElement('div');
      const meta = document.createElement('div');
      meta.className = 'histItem__meta';
      meta.textContent = item.label;
      const sub = document.createElement('div');
      sub.className = 'histItem__sub';
      sub.textContent = `${item.time} · ${item.model} · ${item.previewText}`;
      info.appendChild(meta);
      info.appendChild(sub);

      const actions = document.createElement('div');
      actions.className = 'histItem__actions';

      const reuseBtn = document.createElement('button');
      reuseBtn.type = 'button';
      reuseBtn.className = 'vs-tbtn vs-tbtn--dark vs-tbtn--xs';
      reuseBtn.textContent = 'Reuse Script';
      reuseBtn.addEventListener('click', () => {
        els.text.value = item.fullScript;
        updateCounter();
        els.text.focus();
      });

      const dlLink = document.createElement('a');
      dlLink.className = 'vs-tbtn vs-tbtn--primary-soft vs-tbtn--xs';
      dlLink.href = item.url;
      dlLink.download = item.filename;
      dlLink.textContent = `⬇ ${(item.ext || 'mp3').toUpperCase()}`;

      const srtBtn = document.createElement('button');
      srtBtn.type = 'button';
      srtBtn.className = 'vs-tbtn vs-tbtn--dark vs-tbtn--xs';
      srtBtn.textContent = '💬 SRT';
      srtBtn.addEventListener('click', () => {
        const srtContent = item.srtText || buildSrtSubtitles(item.fullScript, Math.max(2, item.fullScript.length / 13));
        const srtBlob = new Blob([srtContent], { type: 'text/plain;charset=utf-8' });
        const srtUrl = URL.createObjectURL(srtBlob);
        const a = document.createElement('a');
        a.href = srtUrl;
        a.download = `roman-subtitles-${Date.now()}.srt`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(srtUrl), 1000);
      });

      actions.appendChild(reuseBtn);
      actions.appendChild(dlLink);
      actions.appendChild(srtBtn);
      top.appendChild(info);
      top.appendChild(actions);

      const audio = document.createElement('audio');
      audio.className = 'histItem__audio';
      audio.controls = true;
      audio.src = item.url;

      card.appendChild(top);
      card.appendChild(audio);
      els.histList.appendChild(card);
    });
  }

  function presentAudioResult({ blob, ext, rawScript, label, modelName, durationHint, decodedBuffer }) {
    const url = URL.createObjectURL(blob);
    const filename = `roman-voice-${Date.now()}.${ext}`;
    const srtText = buildSrtSubtitles(rawScript, durationHint || Math.max(2, rawScript.length / 13));

    state.currentAudio = { url, ext, filename, srtText, label };
    els.audioBox.hidden = false;
    els.audioLabel.textContent = label;
    els.audioBadge.textContent = modelName;
    els.player.src = url;
    els.dlAudio.href = url;
    els.dlAudio.download = filename;
    els.dlAudio.textContent = `⬇ Download Voice (.${ext})`;

    const histEntry = {
      url,
      filename,
      ext,
      label,
      model: modelName,
      time: new Date().toLocaleTimeString(),
      previewText: rawScript.slice(0, 52).replace(/\s+/g, ' ') + (rawScript.length > 52 ? '…' : ''),
      fullScript: rawScript,
      srtText
    };
    addToHistory(histEntry);

    els.audioBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    els.player.play().catch(() => {});

    if (decodedBuffer) {
      drawWaveform(decodedBuffer);
      return;
    }

    // Decode waveform & exact SRT timing asynchronously so playback/download is never delayed
    blob.arrayBuffer().then(async (ab) => {
      const ctx = getAudioContext();
      try {
        const decoded = await ctx.decodeAudioData(ab);
        drawWaveform(decoded);
        const exactSrt = buildSrtSubtitles(rawScript, decoded.duration);
        histEntry.srtText = exactSrt;
        if (state.currentAudio && state.currentAudio.url === url) {
          state.currentAudio.srtText = exactSrt;
        }
      } catch {} finally {
        ctx.close().catch(() => {});
      }
    }).catch(() => {});
  }

  function splitSegments(text) {
    const segments = [];
    const rx = /\[pause\s*=\s*(\d+)\]|\[(short pause|break|pause|long pause|long-break)\]/gi;
    let lastIndex = 0;
    let m;
    while ((m = rx.exec(text)) !== null) {
      const chunk = text.slice(lastIndex, m.index).trim();
      if (chunk) segments.push({ type: 'text', text: chunk });
      let ms = 500;
      if (m[1]) {
        ms = Math.min(5000, Math.max(100, Number(m[1]) || 500));
      } else if (m[2]) {
        const kind = m[2].toLowerCase();
        ms = kind.includes('long') ? 1400 : (kind === 'pause' ? 900 : 450);
      }
      segments.push({ type: 'pause', pauseMs: ms });
      lastIndex = rx.lastIndex;
    }
    const tail = text.slice(lastIndex).trim();
    if (tail) segments.push({ type: 'text', text: tail });
    return segments;
  }

  function smartChunkText(text, limit) {
    const normalized = String(text || '').replace(/[ \t]+/g, ' ').trim();
    if (!normalized) return [];
    if (normalized.length <= limit) return [normalized];

    const paragraphs = normalized.split(/\n\s*\n/);
    const chunks = [];

    const packUnits = (units) => {
      let current = '';
      for (const unit of units) {
        const u = unit.trim();
        if (!u) continue;
        if (!current) {
          current = u;
        } else if (current.length + 1 + u.length <= limit) {
          current += ' ' + u;
        } else {
          chunks.push(current);
          current = u;
        }
      }
      if (current) chunks.push(current);
    };

    for (const para of paragraphs) {
      const flat = para.replace(/\r?\n+/g, ' ').trim();
      if (!flat) continue;
      if (flat.length <= limit) {
        chunks.push(flat);
        continue;
      }
      const sentences = flat.split(/(?<=[.!?।॥])\s+/);
      const refined = [];
      for (const s of sentences) {
        if (s.length <= limit) {
          refined.push(s);
        } else {
          const clauses = s.split(/(?<=[,;:—–])\s+/);
          for (const c of clauses) {
            if (c.length <= limit) {
              refined.push(c);
            } else {
              // Hard word wrap fallback
              const words = c.split(/\s+/);
              let buf = '';
              for (const w of words) {
                if (!buf) buf = w;
                else if (buf.length + 1 + w.length <= limit) buf += ' ' + w;
                else { refined.push(buf); buf = w; }
              }
              if (buf) refined.push(buf);
            }
          }
        }
      }
      packUnits(refined);
    }
    return chunks;
  }

  function stripLeadingId3(u8) {
    if (u8.length >= 10 && u8[0] === 0x49 && u8[1] === 0x44 && u8[2] === 0x33) {
      const size = ((u8[6] & 0x7f) << 21) | ((u8[7] & 0x7f) << 14) | ((u8[8] & 0x7f) << 7) | (u8[9] & 0x7f);
      const footer = (u8[5] & 0x10) ? 10 : 0;
      const offset = 10 + size + footer;
      if (offset < u8.length) return u8.subarray(offset);
    }
    return u8;
  }

  function buildSilenceMp3(pauseMs) {
    // Valid MPEG-1 Layer III 44.1kHz 128kbps silent frame = 417 bytes (~26.1224ms)
    const frameCount = Math.max(1, Math.round(pauseMs / 26.1224));
    const frame = new Uint8Array(417);
    frame[0] = 0xff;
    frame[1] = 0xfb;
    frame[2] = 0x90;
    frame[3] = 0x64;
    const out = new Uint8Array(frameCount * 417);
    for (let i = 0; i < frameCount; i++) {
      out.set(frame, i * 417);
    }
    return out;
  }

  function concatMp3Parts(parts) {
    // parts: Array<{ buffer?: ArrayBuffer, pauseMs?: number }>
    const arrays = [];
    let totalBytes = 0;
    let firstAudio = true;

    for (const part of parts) {
      let chunk = null;
      if (part.pauseMs) {
        chunk = buildSilenceMp3(part.pauseMs);
      } else if (part.buffer) {
        const u8 = new Uint8Array(part.buffer);
        chunk = firstAudio ? u8 : stripLeadingId3(u8);
        firstAudio = false;
      }
      if (chunk && chunk.length > 0) {
        arrays.push(chunk);
        totalBytes += chunk.length;
      }
    }

    const merged = new Uint8Array(totalBytes);
    let offset = 0;
    for (const arr of arrays) {
      merged.set(arr, offset);
      offset += arr.length;
    }
    return new Blob([merged], { type: 'audio/mpeg' });
  }

  async function runBoundedPool(tasks, concurrencySetting, workerFn) {
    const results = new Array(tasks.length);
    const isAuto = concurrencySetting === 'auto';
    let limit = isAuto ? 2 : Math.max(1, Math.min(3, Number(concurrencySetting) || 2));
    let cleanStreak = 0;
    let nextIdx = 0;
    let active = 0;
    let fatalError = null;

    return new Promise((resolve, reject) => {
      const pump = () => {
        if (fatalError) {
          if (active === 0) reject(fatalError);
          return;
        }
        if (nextIdx >= tasks.length && active === 0) {
          resolve(results);
          return;
        }
        while (!fatalError && active < limit && nextIdx < tasks.length) {
          const idx = nextIdx++;
          active += 1;
          Promise.resolve()
            .then(async () => {
              let attempt = 0;
              while (true) {
                try {
                  results[idx] = await workerFn(tasks[idx], idx);
                  cleanStreak += 1;
                  if (isAuto && cleanStreak >= 3 && limit < 3) limit = 3;
                  break;
                } catch (err) {
                  if (String(err.message || '').includes('429') && attempt < 2) {
                    attempt += 1;
                    cleanStreak = 0;
                    if (isAuto) limit = 1;
                    await new Promise((r) => setTimeout(r, 1200 * Math.pow(2, attempt)));
                    continue;
                  }
                  throw err;
                }
              }
            })
            .catch((err) => {
              if (!fatalError) fatalError = err;
            })
            .finally(() => {
              active -= 1;
              pump();
            });
        }
      };
      pump();
    });
  }

  async function requestSegmentTts({ rawText, voiceChoice }) {
    const useFish = isFishVoiceId(voiceChoice);
    if (useFish) {
      const prepared = window.RomanAutoTag.prepareForFishAudio(rawText, state.emotion);
      const refId = voiceChoice === 'fish:default' ? '' : voiceChoice;
      const buf = await requestFishTts({ text: prepared, referenceId: refId });
      return { buf, providerLabel: `Fish Audio · ${els.fishModelSelect.value}` };
    }

    const adj = EDGE_EMOTION_ADJUST[state.emotion] || { rate: 0, pitch: 0 };
    const ratePct = Math.max(-50, Math.min(100, (Number(els.rate.value) || 0) + adj.rate));
    const pitchHz = Math.max(-50, Math.min(50, (Number(els.pitch.value) || 0) + adj.pitch));
    const voice = voiceChoice || 'bn-BD-NabanitaNeural';
    const cacheKey = JSON.stringify({ engine: 'edge', voice, rawText, ratePct, pitchHz });

    if (!els.fishFreshGen.checked && state.cache.has(cacheKey)) {
      return {
        buf: state.cache.get(cacheKey).slice(0),
        providerLabel: voice.startsWith('g:') ? 'Google Backup' : 'Built-in Edge Neural'
      };
    }

    const res = await fetch('/api/edge/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ voice, text: rawText, ratePct, pitchHz })
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || `Built-in TTS failed (HTTP ${res.status})`);
    }

    const buf = await res.arrayBuffer();
    state.cache.set(cacheKey, buf.slice(0));
    const provider = res.headers.get('X-TTS-Provider') || 'edge-neural';
    return {
      buf,
      providerLabel: provider.includes('google') ? 'Google Backup' : 'Built-in Edge Neural'
    };
  }

  async function generateVoice(isPreview) {
    const rawText = isPreview
      ? 'আসসালামু আলাইকুম! রোমান ভয়েস ক্লোনিং স্টুডিওতে আপনাকে স্বাগতম।'
      : els.text.value.trim();

    if (!rawText) {
      showStatus('Please write or paste a script first.', 'error');
      els.text.focus();
      return;
    }

    // If user typed/pasted a 32-char Fish ID in #fish-model without clicking Apply, honor it!
    const typedFishId = extractVoiceId(els.fishModelInput.value);
    if (typedFishId && !isFishVoiceId(els.voiceSelect.value)) {
      state.customVoiceId = typedFishId;
      addSavedVoice(typedFishId, state.customVoiceName || `Custom Voice ${typedFishId.slice(0, 8)}`, 'My Voice (Fish)', true);
    }

    const selectedVoice = els.voiceSelect.value || state.customVoiceId || 'bn-BD-NabanitaNeural';
    const concurrencySetting = els.fishConcurrency.value;
    showStatus('', 'info');
    els.goBtn.disabled = true;
    els.previewBtn.disabled = true;

    try {
      const timeline = []; // { type: 'chunk', text, voiceChoice } | { type: 'pause', pauseMs }

      if (isPreview || state.mode === 'single') {
        const useFish = isFishVoiceId(selectedVoice);
        const chunkLimit = useFish
          ? 800
          : (selectedVoice.startsWith('g:') ? 180 : 600);
        const segments = isPreview ? [{ type: 'text', text: rawText }] : splitSegments(rawText);

        segments.forEach((seg) => {
          if (seg.type === 'pause') {
            timeline.push(seg);
          } else {
            smartChunkText(seg.text, chunkLimit).forEach((chunk) => {
              timeline.push({ type: 'chunk', text: chunk, voiceChoice: selectedVoice });
            });
          }
        });
      } else {
        // Dialogue mode (S1:, S2:, ... S9:)
        const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        lines.forEach((line, lineIdx) => {
          const m = line.match(/^(S[1-9])\s*:\s*(.+)$/i);
          const spkId = m ? m[1].toUpperCase() : 'S1';
          const content = m ? m[2].trim() : line;
          const spkObj = state.speakers.find((s) => s.id === spkId) || state.speakers[0];
          const voiceChoice = (spkObj && spkObj.voiceId) ? spkObj.voiceId : selectedVoice;
          const chunkLimit = isFishVoiceId(voiceChoice) ? 800 : (voiceChoice.startsWith('g:') ? 180 : 600);

          splitSegments(content).forEach((seg) => {
            if (seg.type === 'pause') {
              timeline.push(seg);
            } else {
              smartChunkText(seg.text, chunkLimit).forEach((chunk) => {
                timeline.push({ type: 'chunk', text: chunk, voiceChoice, spkId });
              });
            }
          });
          if (lineIdx < lines.length - 1) {
            timeline.push({ type: 'pause', pauseMs: 320 });
          }
        });
      }

      const chunkTasks = timeline
        .map((item, idx) => ({ item, idx }))
        .filter((entry) => entry.item.type === 'chunk');

      let doneCount = 0;
      const totalChunks = chunkTasks.length;
      const firstChoice = chunkTasks[0]?.item.voiceChoice || selectedVoice;
      const isFishPrimary = isFishVoiceId(firstChoice);

      setProgress(true, {
        icon: isFishPrimary ? '🐟' : '🎙️',
        title: isPreview ? 'Previewing Voice...' : `Generating Voice (${totalChunks} chunk${totalChunks > 1 ? 's' : ''})...`,
        stage: isFishPrimary
          ? `Fish Audio (${els.fishModelSelect.value}) · Parallel: ${concurrencySetting}`
          : 'Built-in Neural Voice',
        pct: 12,
        sub: isFishPrimary && firstChoice !== 'fish:default' ? `Voice ID: ${firstChoice}` : ''
      });

      const chunkBuffers = await runBoundedPool(
        chunkTasks,
        isFishPrimary ? concurrencySetting : '3',
        async (entry) => {
          const res = await requestSegmentTts({
            rawText: entry.item.text,
            voiceChoice: entry.item.voiceChoice
          });
          doneCount += 1;
          setProgress(true, {
            icon: isFishPrimary ? '🐟' : '🎙️',
            title: isPreview ? 'Previewing Voice...' : 'Generating Voice...',
            stage: `${doneCount} of ${totalChunks} chunks complete`,
            pct: 15 + (doneCount / totalChunks) * 80,
            sub: entry.item.spkId ? `Completed ${entry.item.spkId}` : ''
          });
          return res;
        }
      );

      const bufferByTimelineIdx = new Map();
      let lastProviderLabel = 'Roman Voice Studio';
      chunkTasks.forEach((entry, i) => {
        bufferByTimelineIdx.set(entry.idx, chunkBuffers[i].buf);
        lastProviderLabel = chunkBuffers[i].providerLabel;
      });

      const mp3Parts = timeline.map((item, idx) => {
        if (item.type === 'pause') return { pauseMs: item.pauseMs };
        return { buffer: bufferByTimelineIdx.get(idx) };
      });

      const voiceOption = els.voiceSelect.options[els.voiceSelect.selectedIndex];
      const label = isPreview
        ? 'Voice Preview'
        : (state.mode === 'dialogue' ? `Dialogue (${totalChunks} segments)` : (voiceOption ? voiceOption.textContent : 'Single Voice'));

      let finalBlob = null;
      let finalExt = 'mp3';
      let durationHint = 0;
      let decodedBuffer = null;

      if (mp3Parts.length === 1 && mp3Parts[0].buffer) {
        finalBlob = new Blob([mp3Parts[0].buffer], { type: 'audio/mpeg' });
      } else {
        // Stitch via Web Audio PCM so pauses & multi-chunks play smoothly without MP3 frame glitches
        const stitched = await stitchAudioSegments(mp3Parts);
        finalBlob = stitched.blob;
        finalExt = stitched.ext;
        durationHint = stitched.duration;
        decodedBuffer = stitched.audioBuffer;
      }

      presentAudioResult({
        blob: finalBlob,
        ext: finalExt,
        rawScript: rawText,
        label,
        modelName: lastProviderLabel,
        durationHint,
        decodedBuffer
      });

      setProgress(true, {
        icon: '✅',
        title: 'Voice Ready!',
        stage: `Completed (${totalChunks} chunk${totalChunks > 1 ? 's' : ''}) in browser RAM`,
        pct: 100,
        sub: durationHint
          ? `Duration: ${durationHint.toFixed(1)}s · ${(finalBlob.size / 1024).toFixed(0)} KB ${finalExt.toUpperCase()}`
          : `File size: ${(finalBlob.size / 1024).toFixed(0)} KB ${finalExt.toUpperCase()}`
      });
    } catch (err) {
      setProgress(false);
      showStatus(err.message || 'Voice generation failed.', 'error');
    } finally {
      els.goBtn.disabled = false;
      els.previewBtn.disabled = false;
    }
  }

  // Auto Tag action (ElevenLabs Enhance style)
  async function runAutoTag() {
    const raw = els.text.value;
    if (!raw.trim()) {
      showStatus('আগে স্ক্রিপ্ট লিখুন বা পেস্ট করুন, তারপর ✨ Auto Tag ক্লিক করুন।', 'error');
      els.text.focus();
      return;
    }

    state.undoText = raw;
    const prevLabel = els.autotagBtn.innerHTML;
    els.autotagBtn.disabled = true;
    els.autotagBtn.innerHTML = '<span>⏳ Tagging...</span>';

    try {
      const prefs = state.autoTagPrefs;
      let taggedResult = null;

      if (prefs.provider !== 'builtin' && prefs.aiKey) {
        const res = await fetch('/api/autotag', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: raw,
            intensity: prefs.intensity,
            aiProvider: prefs.provider,
            aiApiKey: prefs.aiKey
          })
        });
        if (res.ok) taggedResult = await res.json();
      }

      if (!taggedResult) {
        taggedResult = window.RomanAutoTag.autoTagText(raw, { intensity: prefs.intensity });
        taggedResult.engine = 'builtin';
      }

      els.text.value = taggedResult.text;
      els.undoTagBtn.hidden = false;
      updateCounter();

      const stats = taggedResult.stats || {};
      const info = taggedResult.engine === 'builtin'
        ? `✨ Auto Tag সম্পন্ন! (${stats.tagsAdded || 0}টি ইমোশন/হাসি/কান্না ট্যাগ এবং ${stats.pausesAdded || 0}টি পজ যুক্ত হয়েছে)`
        : `✨ AI Auto Tag (${taggedResult.engine}) সম্পন্ন হয়েছে!`;
      showStatus(info, 'success');
    } catch (err) {
      showStatus(`Auto Tag error: ${err.message}`, 'error');
    } finally {
      els.autotagBtn.disabled = false;
      els.autotagBtn.innerHTML = prevLabel;
    }
  }

  // Clone Voice Modal & Mic Recorder
  function openModal(modalEl) {
    modalEl.hidden = false;
  }

  function closeModal(modalEl) {
    modalEl.hidden = true;
  }

  function fileToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to read audio file'));
      reader.readAsDataURL(blob);
    });
  }

  async function toggleMicRecording() {
    if (state.mediaRecorder && state.mediaRecorder.state === 'recording') {
      state.mediaRecorder.stop();
      els.cloneRecBtn.textContent = '🎙 Record Microphone';
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      state.recChunks = [];
      state.recordedBlob = null;
      const mr = new MediaRecorder(stream);
      state.mediaRecorder = mr;

      mr.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) state.recChunks.push(e.data);
      };

      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(state.recChunks, { type: mr.mimeType || 'audio/webm' });
        state.recordedBlob = blob;
        els.cloneRecPreview.src = URL.createObjectURL(blob);
        els.cloneRecPreview.hidden = false;
        els.cloneRecStatus.textContent = `Recorded (${(blob.size / 1024).toFixed(0)} KB)`;
      };

      mr.start();
      els.cloneRecBtn.textContent = '⏹ Stop Recording';
      els.cloneRecStatus.textContent = 'Recording... speak clearly for 10–30s';
    } catch (err) {
      showStatus(`Microphone access error: ${err.message}`, 'error', els.cloneStatus);
    }
  }

  async function submitCloneVoice() {
    const apiKey = (state.apiKey || els.fishKeyInput.value || '').trim();
    const title = els.cloneTitle.value.trim();
    const visibility = els.cloneVisibility.value;
    const sampleText = els.cloneSampleText.value.trim();
    const uploadedFiles = Array.from(els.cloneFiles.files || []);

    if (!apiKey) {
      showStatus('Please connect your Fish Audio API Key first.', 'error', els.cloneStatus);
      return;
    }
    if (!title) {
      showStatus('Please enter a Voice Name.', 'error', els.cloneStatus);
      return;
    }
    if (uploadedFiles.length === 0 && !state.recordedBlob) {
      showStatus('Please upload an audio file or record via microphone.', 'error', els.cloneStatus);
      return;
    }

    els.cloneSubmit.disabled = true;
    showStatus('Uploading audio & training instant Fish Audio voice clone...', 'info', els.cloneStatus);

    try {
      const samples = [];
      for (const file of uploadedFiles) {
        samples.push({
          filename: file.name,
          mimeType: file.type || 'audio/mpeg',
          base64: await fileToBase64(file)
        });
      }
      if (state.recordedBlob) {
        samples.push({
          filename: 'mic-recording.webm',
          mimeType: state.recordedBlob.type || 'audio/webm',
          base64: await fileToBase64(state.recordedBlob)
        });
      }

      const res = await fetch('/api/fish/clone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey, title, visibility, sampleText, samples })
      });
      const data = await res.json();
      if (!res.ok || !data.id) {
        throw new Error(data.error || 'Voice cloning failed');
      }

      state.customVoiceId = data.id;
      state.customVoiceName = data.title || title;
      els.fishModelInput.value = data.id;
      addSavedVoice(data.id, data.title || title, 'My Fish Audio Clones');
      els.voiceSelect.value = data.id;
      updateFishActiveUI();

      showStatus(`Cloned "${state.customVoiceName}"! Voice ID: ${data.id}`, 'success');
      closeModal(els.cloneModal);
    } catch (err) {
      showStatus(err.message, 'error', els.cloneStatus);
    } finally {
      els.cloneSubmit.disabled = false;
    }
  }

  // Event bindings
  function bindEvents() {
    els.theme.addEventListener('change', () => applyTheme(els.theme.value));
    els.text.addEventListener('input', updateCounter);

    // Popovers
    els.emotionBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willShow = els.emotionPop.hidden;
      closeAllPopovers();
      els.emotionPop.hidden = !willShow;
    });

    els.emotionPop.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-emotion]');
      if (!btn) return;
      state.emotion = btn.dataset.emotion;
      els.emotionLabel.textContent = btn.dataset.label;
      els.emotionPop.hidden = true;
    });

    els.pauseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willShow = els.pausePop.hidden;
      closeAllPopovers();
      els.pausePop.hidden = !willShow;
    });

    els.pausePop.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-pause]');
      if (!btn) return;
      insertAtCursor(` [pause=${btn.dataset.pause}] `);
      els.pausePop.hidden = true;
    });

    els.tagsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willShow = els.tagsPop.hidden;
      closeAllPopovers();
      els.tagsPop.hidden = !willShow;
    });

    els.tagsPop.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-tag]');
      if (!btn) return;
      insertAtCursor(` ${btn.dataset.tag} `);
      els.tagsPop.hidden = true;
    });

    document.addEventListener('click', () => closeAllPopovers());

    els.autotagBtn.addEventListener('click', runAutoTag);

    els.undoTagBtn.addEventListener('click', () => {
      if (state.undoText !== null) {
        els.text.value = state.undoText;
        state.undoText = null;
        els.undoTagBtn.hidden = true;
        updateCounter();
        showStatus('Auto Tag undone.', 'info');
      }
    });

    els.clearBtn.addEventListener('click', () => {
      els.text.value = '';
      state.undoText = null;
      els.undoTagBtn.hidden = true;
      state.emotion = 'normal';
      els.emotionLabel.textContent = '😐 Normal';
      updateCounter();
      showStatus('', 'info');
    });

    // Mode tabs
    els.modeSingle.addEventListener('click', () => {
      state.mode = 'single';
      els.modeSingle.classList.add('is-active');
      els.modeDialogue.classList.remove('is-active');
      els.singleWrap.hidden = false;
      els.dialogueWrap.hidden = true;
    });

    els.modeDialogue.addEventListener('click', () => {
      state.mode = 'dialogue';
      els.modeDialogue.classList.add('is-active');
      els.modeSingle.classList.remove('is-active');
      els.singleWrap.hidden = true;
      els.dialogueWrap.hidden = false;
    });

    els.addSpkBtn.addEventListener('click', () => {
      if (state.speakers.length >= 9) return;
      const defaultVoice = state.speakers.length % 2 === 0 ? 'bn-BD-NabanitaNeural' : 'bn-BD-PradeepNeural';
      state.speakers.push({ id: `S${state.speakers.length + 1}`, voiceId: defaultVoice });
      renderDialogueSpeakers();
    });

    // Sliders
    els.rate.addEventListener('input', () => {
      els.rateVal.textContent = `${els.rate.value}%`;
    });
    els.pitch.addEventListener('input', () => {
      els.pitchVal.textContent = `${els.pitch.value}Hz`;
      if (els.player) {
        // Subtle live pitch/playback feel preview if user adjusts pitch
        const semitoneFactor = Math.pow(2, Number(els.pitch.value) / 120);
        els.player.preservesPitch = false;
        if (!Number.isNaN(semitoneFactor)) {
          // Keep normal speed when 0Hz
          if (Number(els.pitch.value) === 0) {
            els.player.preservesPitch = true;
            els.player.playbackRate = 1;
          }
        }
      }
    });

    // Playback speed pills
    document.querySelectorAll('.vs-pill[data-pbr]').forEach((pill) => {
      pill.addEventListener('click', () => {
        document.querySelectorAll('.vs-pill[data-pbr]').forEach((p) => p.classList.remove('is-active'));
        pill.classList.add('is-active');
        els.player.playbackRate = Number(pill.dataset.pbr) || 1;
      });
    });

    // SRT download
    els.dlSrt.addEventListener('click', () => {
      if (!state.currentAudio || !state.currentAudio.srtText) {
        showStatus('No subtitles available for this audio.', 'error');
        return;
      }
      const blob = new Blob([state.currentAudio.srtText], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `roman-subtitles-${Date.now()}.srt`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

    // History clear
    els.histClear.addEventListener('click', () => {
      state.history.forEach((h) => h.url && URL.revokeObjectURL(h.url));
      state.history = [];
      renderHistory();
    });

    // Generate & Preview
    els.goBtn.addEventListener('click', () => generateVoice(false));
    els.previewBtn.addEventListener('click', () => generateVoice(true));

    // Fish Audio panel
    els.fishKeyToggle.addEventListener('click', () => {
      const isPass = els.fishKeyInput.type === 'password';
      els.fishKeyInput.type = isPass ? 'text' : 'password';
      els.fishKeyToggle.textContent = isPass ? 'Hide' : 'Show';
    });

    els.fishSaveKey.addEventListener('click', () => {
      const key = cleanApiKey(els.fishKeyInput.value);
      if (!key) {
        showStatus('Please enter a Fish Audio API Key.', 'error', els.fishStatus);
        showStatus('Please enter a Fish Audio API Key.', 'error');
        return;
      }
      els.fishKeyInput.value = key;
      state.apiKey = key;
      if (state.rememberKey) {
        try { localStorage.setItem(STORAGE_KEYS.apiKey, key); } catch {}
      }
      setFishBadge('connected', 'Key Active');
      updateFishActiveUI();
      showStatus('API Key activated! Verifying connection...', 'info', els.fishStatus);
      checkApiKey(false);
    });

    els.fishCheckKey.addEventListener('click', () => checkApiKey(false));

    els.fishClearKey.addEventListener('click', () => {
      state.apiKey = '';
      els.fishKeyInput.value = '';
      els.fishCreditRow.hidden = true;
      try { localStorage.removeItem(STORAGE_KEYS.apiKey); } catch {}
      setFishBadge('idle', 'Not Connected');
      updateFishActiveUI();
      showStatus('', 'info', els.fishStatus);
      showStatus('API Key cleared.', 'info');
    });

    els.fishRememberKey.addEventListener('change', () => {
      state.rememberKey = els.fishRememberKey.checked;
      if (state.rememberKey && state.apiKey) {
        try { localStorage.setItem(STORAGE_KEYS.apiKey, state.apiKey); } catch {}
      } else if (!state.rememberKey) {
        try { localStorage.removeItem(STORAGE_KEYS.apiKey); } catch {}
      }
      updateFishActiveUI();
    });

    els.fishSaveModel.addEventListener('click', applyCustomVoiceModel);

    // Immediately auto-activate when user pastes/types a 32-char Fish Voice ID or URL
    els.fishModelInput.addEventListener('input', () => {
      const id = extractVoiceId(els.fishModelInput.value);
      if (id) {
        state.customVoiceId = id;
        if (!state.savedVoices.some((v) => v.id === id)) {
          addSavedVoice(id, `Custom Voice ${id.slice(0, 8)}`, 'My Voice (Fish)', true);
        } else {
          els.voiceSelect.value = id;
          updateFishActiveUI();
        }
        if (state.rememberModel) {
          try { localStorage.setItem(STORAGE_KEYS.voiceId, id); } catch {}
        }
      }
    });

    els.fishRestoreModel.addEventListener('click', () => {
      state.customVoiceId = '';
      state.customVoiceName = '';
      els.fishModelInput.value = '';
      els.voiceSelect.value = 'bn-BD-NabanitaNeural';
      try { localStorage.removeItem(STORAGE_KEYS.voiceId); } catch {}
      updateFishActiveUI();
      showStatus('Restored to built-in default voice.', 'info');
    });

    els.fishRememberModel.addEventListener('change', () => {
      state.rememberModel = els.fishRememberModel.checked;
      if (state.rememberModel && state.customVoiceId) {
        try { localStorage.setItem(STORAGE_KEYS.voiceId, state.customVoiceId); } catch {}
      } else if (!state.rememberModel) {
        try { localStorage.removeItem(STORAGE_KEYS.voiceId); } catch {}
      }
    });

    els.voiceSelect.addEventListener('change', () => {
      const val = els.voiceSelect.value;
      if (isFishVoiceId(val)) {
        state.customVoiceId = val === 'fish:default' ? '' : val;
        const opt = els.voiceSelect.options[els.voiceSelect.selectedIndex];
        state.customVoiceName = opt ? opt.textContent : val;
        els.fishModelInput.value = state.customVoiceId;
      } else {
        state.customVoiceId = '';
        state.customVoiceName = '';
        els.fishModelInput.value = '';
      }
      updateFishActiveUI();
    });

    els.fishFallbackBtn.addEventListener('click', () => {
      state.paidFallback = !state.paidFallback;
      els.fishFallbackBtn.dataset.enabled = String(state.paidFallback);
      els.fishFallbackBtn.textContent = state.paidFallback ? 'Enabled' : 'Disabled';
    });

    els.fishClearCache.addEventListener('click', () => {
      state.cache.clear();
      showStatus('In-memory audio cache cleared.', 'info');
    });

    // Modals
    els.openCloneTop.addEventListener('click', () => openModal(els.cloneModal));
    els.openCloneBtn.addEventListener('click', () => openModal(els.cloneModal));
    els.openAutoTagSettings.addEventListener('click', () => openModal(els.autoTagModal));

    document.querySelectorAll('[data-close-modal]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = el.getAttribute('data-close-modal');
        const m = $(id);
        if (m) closeModal(m);
      });
    });

    els.cloneRecBtn.addEventListener('click', toggleMicRecording);
    els.cloneSubmit.addEventListener('click', submitCloneVoice);

    els.atProvider.addEventListener('change', () => {
      els.atAiKeyWrap.hidden = els.atProvider.value === 'builtin';
    });

    els.atSaveBtn.addEventListener('click', () => {
      state.autoTagPrefs = {
        intensity: els.atIntensity.value,
        provider: els.atProvider.value,
        aiKey: els.atAiKey.value.trim()
      };
      try {
        localStorage.setItem(STORAGE_KEYS.autoTagPrefs, JSON.stringify({
          intensity: state.autoTagPrefs.intensity,
          provider: state.autoTagPrefs.provider
        }));
      } catch {}
      closeModal(els.autoTagModal);
      showStatus('Auto Tag settings saved.', 'success');
    });
  }

  function restorePersistedState() {
    try {
      const savedTheme = localStorage.getItem(STORAGE_KEYS.theme);
      applyTheme(savedTheme || 'dark');

      const savedVoices = JSON.parse(localStorage.getItem(STORAGE_KEYS.savedVoices) || '[]');
      if (Array.isArray(savedVoices)) state.savedVoices = savedVoices;

      const savedKey = localStorage.getItem(STORAGE_KEYS.apiKey);
      if (savedKey) {
        state.apiKey = savedKey;
        state.rememberKey = true;
        els.fishKeyInput.value = savedKey;
        els.fishRememberKey.checked = true;
        setFishBadge('connected', 'Key Saved');
      }

      const savedVoiceId = extractVoiceId(localStorage.getItem(STORAGE_KEYS.voiceId) || '');
      if (savedVoiceId) {
        state.customVoiceId = savedVoiceId;
        state.rememberModel = true;
        els.fishModelInput.value = savedVoiceId;
        els.fishRememberModel.checked = true;
        if (!state.savedVoices.some((v) => v.id === savedVoiceId)) {
          state.savedVoices.unshift({
            id: savedVoiceId,
            name: `Custom Voice ${savedVoiceId.slice(0, 8)}`,
            group: 'My Voice (Fish)'
          });
        }
      }

      const atPrefs = JSON.parse(localStorage.getItem(STORAGE_KEYS.autoTagPrefs) || 'null');
      if (atPrefs) {
        state.autoTagPrefs.intensity = atPrefs.intensity || 'subtle';
        state.autoTagPrefs.provider = atPrefs.provider || 'builtin';
        els.atIntensity.value = state.autoTagPrefs.intensity;
        els.atProvider.value = state.autoTagPrefs.provider;
        els.atAiKeyWrap.hidden = state.autoTagPrefs.provider === 'builtin';
      }
    } catch {}
  }

  async function loadPublicFishVoices() {
    try {
      const res = await fetch('/api/fish/public-voices');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.items) && data.items.length > 0) {
        state.publicFishVoices = data.items.map((m) => ({
          id: m.id,
          name: m.title,
          group: m.group || 'Fish Audio — Public Library',
          engine: 'fish'
        }));
        renderVoiceDropdowns();
      }
    } catch {}
  }

  function init() {
    restorePersistedState();
    renderVoiceDropdowns();
    updateFishActiveUI();
    updateCounter();
    bindEvents();
    loadPublicFishVoices();
  }

  init();
})();
