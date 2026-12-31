/**
 * Roman Voice Cloning — Smart Hybrid Auto-Tag Engine (ElevenLabs / Cartesia AI Style)
 * Works in both Browser (window.RomanAutoTag) and Node.js (module.exports).
 * Supports Bengali, English, and Dialogue (S1:, S2:) scripts using Fish Audio [tag] syntax.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.RomanAutoTag = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const FISH_TAGS = [
    { tag: '[laughing]', label: 'Laughing', bn: 'হাসি', category: 'reaction' },
    { tag: '[chuckling]', label: 'Chuckling', bn: 'মৃদু হাসি', category: 'reaction' },
    { tag: '[giggling]', label: 'Giggling', bn: 'খিলখিল হাসি', category: 'reaction' },
    { tag: '[sobbing]', label: 'Sobbing', bn: 'ফুঁপিয়ে কান্না', category: 'crying' },
    { tag: '[crying loudly]', label: 'Crying Loudly', bn: 'জোরে কান্না', category: 'crying' },
    { tag: '[sigh]', label: 'Sigh', bn: 'দীর্ঘশ্বাস', category: 'reaction' },
    { tag: '[gasp]', label: 'Gasp', bn: 'চমকে ওঠা', category: 'reaction' },
    { tag: '[whispering]', label: 'Whispering', bn: 'ফিসফিস', category: 'tone' },
    { tag: '[excited]', label: 'Excited', bn: 'উত্তেজিত', category: 'emotion' },
    { tag: '[happy]', label: 'Happy', bn: 'আনন্দিত', category: 'emotion' },
    { tag: '[sad]', label: 'Sad', bn: 'দুঃখিত', category: 'emotion' },
    { tag: '[angry]', label: 'Angry', bn: 'রাগান্বিত', category: 'emotion' },
    { tag: '[shouting]', label: 'Shouting', bn: 'চিৎকার', category: 'tone' },
    { tag: '[curious]', label: 'Curious', bn: 'কৌতূহলী', category: 'emotion' },
    { tag: '[short pause]', label: 'Short Pause', bn: 'ছোট বিরতি', category: 'pause' },
    { tag: '[long pause]', label: 'Long Pause', bn: 'বড় বিরতি', category: 'pause' }
  ];

  // Ordered by specificity so strong paralinguistic cues (crying/laughing) win over generic tones.
  const RULES = [
    {
      tag: '[crying loudly]',
      weight: 10,
      patterns: [
        /অঝোরে\s*কাঁদ/i, /বুক\s*ফেটে/i, /হাউমাউ/i, /চিৎকার\s*করে\s*কাঁদ/i,
        /crying\s*loudly/i, /burst\s*into\s*tears/i, /bawling/i, /wailing/i
      ]
    },
    {
      tag: '[sobbing]',
      weight: 9,
      patterns: [
        /কান্না|কাঁদ|কেঁদে|অশ্রু|চোখের\s*জল|ফুঁপিয়ে|ডুকরে|মরে\s*গেলাম|হারিয়ে\s*ফেললাম/i,
        /\b(sobbing|sob|weeping|tears|crying|cried|heartbroken|devastated)\b/i
      ]
    },
    {
      tag: '[laughing]',
      weight: 9,
      patterns: [
        /হা\s*হা|হাহা|হি\s*হি|হিহি|হো\s*হো|অট্টহাসি|হেসে\s*ফেল|হাসতে\s*হাসতে/i,
        /\b(haha+|hehe+|hoho+|lmao|rofl|lol|hilarious|laughing\s*out\s*loud)\b/i
      ]
    },
    {
      tag: '[chuckling]',
      weight: 7,
      patterns: [
        /মুচকি\s*হাস|মজার\s*ব্যাপার|হাসি\s*পেল|ঠাট্টা|দুষ্টুমি|ফান|কমেডি/i,
        /\b(chuckling|chuckle|kidding|joking|funny|amusing|heh)\b/i
      ]
    },
    {
      tag: '[giggling]',
      weight: 7,
      patterns: [
        /খিলখিল|মিটিমিটি\s*হাস/i,
        /\b(giggling|giggle|teehee)\b/i
      ]
    },
    {
      tag: '[shouting]',
      weight: 8,
      patterns: [
        /খবরদার|দূর\s*হ|বের\s*হয়ে\s*যা|চুপ\s*কর|থাম\s*বলছি|সাবধান\s*করছি/i,
        /\b(shut\s*up|get\s*out|stop\s*it\s*right\s*now|how\s*dare\s*you)\b/i
      ]
    },
    {
      tag: '[angry]',
      weight: 7,
      patterns: [
        /রাগ|বিরক্ত|অসম্ভব|সহ্য\s*করব\s*না|বাজে\s*কথা|বেয়াদব|শয়তান|ধ্বংস|মিথ্যাবাদী|প্রতারণা/i,
        /\b(angry|furious|mad|unacceptable|nonsense|liar|betrayed|hate\s*this|enough!)\b/i
      ]
    },
    {
      tag: '[whispering]',
      weight: 8,
      patterns: [
        /ফিসফিস|চুপিসারে|গোপন\s*কথা|কাউকে\s*বলো\s*না|আস্তে\s*বল|ধীরে\s*ধীরে|চুপে\s*চুপে/i,
        /\b(whisper|whispering|secret|don't\s*tell\s*anyone|shh+|quietly|between\s*us)\b/i
      ]
    },
    {
      tag: '[gasp]',
      weight: 8,
      patterns: [
        /সর্বনাশ|অবাক\s*কাণ্ড|হায়\s*আল্লাহ|হায়\s*ভগবান|কী\s*বললে|সত্যিই\s*নাকি|চমকে\s*উঠ/i,
        /\b(oh\s*my\s*god|omg|what\s*\?!|no\s*way|gasp|unbelievable|shocked)\b/i
      ]
    },
    {
      tag: '[excited]',
      weight: 6,
      patterns: [
        /দারুণ|অসাধারণ|ওয়াও|ওয়াও|বাহ|অভিনন্দন|জিতে\s*গেছি|চমৎকার|দুর্দান্ত|এক্সাইটেড|সুখবর/i,
        /\b(wow|amazing|awesome|congratulations|excited|hurray|yay|fantastic|incredible|brilliant)\b/i
      ]
    },
    {
      tag: '[happy]',
      weight: 5,
      patterns: [
        /খুশি|আনন্দ|ভালোবাসি|ধন্যবাদ|শুভ|স্বাগতম|আসসালামু\s*আলাইকুম|হ্যালো\s*বন্ধুরা|ভালো\s*আছি/i,
        /\b(happy|glad|delighted|wonderful|love\s*you|thank\s*you|welcome|great\s*news)\b/i
      ]
    },
    {
      tag: '[sigh]',
      weight: 6,
      patterns: [
        /দীর্ঘশ্বাস|হায়রে|আহারে|উফ|ক্লান্ত|পারছি\s*না\s*আর|সব\s*শেষ|ভাগ্য\s*খারাপ/i,
        /\b(sigh|alas|exhausted|tired\s*of|oh\s*well|nothing\s*left)\b/i
      ]
    },
    {
      tag: '[sad]',
      weight: 5,
      patterns: [
        /দুঃখ|কষ্ট|বেদনা|মন\s*খারাপ|একা|অসহায়|ক্ষমা\s*কর|মাফ\s*কর|ভুল\s*হয়ে\s*গেছে|মিস\s*কর/i,
        /\b(sad|sorry|lonely|miss\s*you|regret|painful|hurt|unfortunately|forgive\s*me)\b/i
      ]
    },
    {
      tag: '[curious]',
      weight: 4,
      patterns: [
        /^(কেন|কীভাবে|কিভাবে|কেমন|কোথায়|কবে|সত্যি|জানো\s*কি|আচ্ছা)\b/i,
        /\b(why|how\s+did|really\?|seriously\?|wonder\s+if|guess\s+what|did\s+you\s+know)\b/i
      ]
    }
  ];

  const LONG_PAUSE_BEFORE = [
    /^(তবে|কিন্তু|হঠাৎ|অবশেষে|তারপর|এদিকে|সেদিন|আসলে|সত্যি\s*বলতে|শোনো)/i,
    /^(however|suddenly|finally|meanwhile|actually|listen|wait|but\s+then|after\s+all)\b/i
  ];

  function detectEmotionTag(sentence, intensity) {
    const clean = sentence.trim();
    if (!clean) return null;

    let bestTag = null;
    let bestScore = 0;

    for (const rule of RULES) {
      let matches = 0;
      for (const rx of rule.patterns) {
        if (rx.test(clean)) matches += 1;
      }
      if (matches > 0) {
        const score = rule.weight + (matches - 1) * 2;
        if (score > bestScore) {
          bestScore = score;
          bestTag = rule.tag;
        }
      }
    }

    // Punctuation heuristics only in expressive/balanced modes (kept off in voice-safe 'subtle' mode)
    if (!bestTag && intensity !== 'subtle') {
      const hasAllCapsShout = /\b[A-Z]{4,}\b/.test(clean) && /!/.test(clean);
      if (hasAllCapsShout) {
        bestTag = '[shouting]';
      } else if (/!{2,}/.test(clean)) {
        bestTag = '[excited]';
      } else if (/\?{2,}|!\?|\?!/.test(clean)) {
        bestTag = '[gasp]';
      } else if (intensity === 'expressive' && /\?$/.test(clean) && clean.length > 10) {
        bestTag = '[curious]';
      } else if (intensity === 'expressive' && /!$/.test(clean)) {
        bestTag = '[happy]';
      }
    }

    // Tone down extreme distortion-prone tags in voice-safe 'subtle' mode
    if (intensity === 'subtle' && bestTag) {
      if (bestTag === '[crying loudly]') bestTag = '[sad]';
      if (bestTag === '[shouting]') bestTag = '[angry]';
    }

    return bestTag;
  }

  function hasInlineTagAtStart(text) {
    return /^\s*\[[^\]]+\]/.test(text);
  }

  function splitIntoClauses(lineBody) {
    // Split at Bengali dari (।), ., !, ?, ... while keeping punctuation attached.
    const parts = [];
    const regex = /[^।.!?…]+[।.!?…]+(?:\s+|$)|[^।.!?…]+$/g;
    let match;
    while ((match = regex.exec(lineBody)) !== null) {
      const piece = match[0].trim();
      if (piece) parts.push(piece);
    }
    return parts.length ? parts : [lineBody.trim()];
  }

  /**
   * Auto-tag a full script (single or S1:/S2: dialogue).
   * @param {string} input
   * @param {{ intensity?: 'subtle'|'balanced'|'expressive', preserveExisting?: boolean }} options
   */
  function autoTagText(input, options) {
    const opts = options || {};
    const intensity = opts.intensity || 'subtle';
    const preserveExisting = opts.preserveExisting !== false;

    if (!input || !String(input).trim()) {
      return { text: input || '', stats: { tagsAdded: 0, pausesAdded: 0 } };
    }

    const lines = String(input).split(/\r?\n/);
    let tagsAdded = 0;
    let pausesAdded = 0;
    let lastEmotionTag = null;
    const minClausesBetweenTags = intensity === 'subtle' ? 2 : 1;
    let clausesSinceLastTag = minClausesBetweenTags;

    const processedLines = lines.map(function (rawLine, lineIndex) {
      const trimmed = rawLine.trim();
      if (!trimmed) return '';

      // Detect Dialogue speaker prefix like "S1: ..." or "S2:"
      const spkMatch = trimmed.match(/^(S[1-9]\s*:)\s*(.*)$/i);
      const prefix = spkMatch ? spkMatch[1].toUpperCase() + ' ' : '';
      const body = spkMatch ? spkMatch[2].trim() : trimmed;
      if (!body) return prefix.trim();

      if (preserveExisting && /^\[[^\]]+\]/.test(body) && splitIntoClauses(body).length === 1) {
        return prefix + body;
      }

      const clauses = splitIntoClauses(body);
      const outClauses = [];

      clauses.forEach(function (clause, idx) {
        let current = clause;
        const alreadyTagged = hasInlineTagAtStart(current);

        // Convert dramatic ellipsis / em-dash into real silence pause tokens
        current = current.replace(/\s*(?:\.{3,}|…|—)\s*/g, function (sep) {
          pausesAdded += 1;
          return (sep.includes('…') || sep.includes('...')) ? ' [pause=1000] ' : ' [pause=500] ';
        }).replace(/\s{2,}/g, ' ').trim();

        let prefixPause = '';
        if (idx > 0) {
          const needsLongPause = LONG_PAUSE_BEFORE.some(function (rx) { return rx.test(current); });
          if (needsLongPause) {
            prefixPause = '[pause=1000] ';
            pausesAdded += 1;
          } else if (intensity === 'expressive' || (intensity === 'balanced' && idx % 2 === 1)) {
            prefixPause = '[pause=500] ';
            pausesAdded += 1;
          }
        } else if (lineIndex > 0 && !spkMatch && LONG_PAUSE_BEFORE.some(function (rx) { return rx.test(current); })) {
          prefixPause = '[pause=1000] ';
          pausesAdded += 1;
        }

        let emotionTag = '';
        if (!alreadyTagged && clausesSinceLastTag >= minClausesBetweenTags) {
          const detected = detectEmotionTag(current, intensity);
          if (detected) {
            if (detected !== lastEmotionTag || intensity === 'expressive' || idx === 0) {
              emotionTag = detected + ' ';
              lastEmotionTag = detected;
              tagsAdded += 1;
              clausesSinceLastTag = 0;
            }
          }
        }
        clausesSinceLastTag += 1;

        outClauses.push((prefixPause + emotionTag + current).trim());
      });

      return (prefix + outClauses.join(' ')).trim();
    });

    return {
      text: processedLines.join('\n'),
      stats: { tagsAdded: tagsAdded, pausesAdded: pausesAdded }
    };
  }

  /**
   * Prepare segment text for Fish Audio (pauses are handled separately as silent audio gaps).
   */
  function prepareForFishAudio(text, globalEmotion) {
    let out = String(text || '')
      .replace(/\[pause\s*=\s*\d+\]/gi, ' ')
      .replace(/\[(short pause|break|pause|long pause|long-break)\]/gi, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();

    if (globalEmotion && globalEmotion !== 'normal') {
      const tag = '[' + globalEmotion.toLowerCase() + ']';
      if (!/^\s*\[[^\]]+\]/.test(out)) {
        out = tag + ' ' + out;
      }
    }
    return out;
  }

  return {
    FISH_TAGS: FISH_TAGS,
    autoTagText: autoTagText,
    prepareForFishAudio: prepareForFishAudio
  };
});
