import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '15mb' }));

// Active Gemini models (primary + fallbacks)
const TEXT_MODELS = ['gemini-4-hydrogen', 'gemini-2.5-flash', 'gemini-3.1-flash-lite'] as const;
const TRANSCRIBE_MODELS = [
  'gemini-3.5-transcribe',
  'gemini-3.1-flash-lite',
  'gemini-4-hydrogen',
  'gemini-2.5-flash',
] as const;
const TTS_MODEL = 'gemini-3.8-flash-lite-tts';

type GeminiErrorCode =
  | 'MISSING_API_KEY'
  | 'INVALID_API_KEY'
  | 'QUOTA_EXCEEDED'
  | 'NETWORK_ERROR'
  | 'INVALID_RESPONSE'
  | 'AUDIO_INVALID';

function getConfiguredApiKey(): string | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return apiKey;
}

function createAiClient(): GoogleGenAI | null {
  const apiKey = getConfiguredApiKey();
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sanitizeErrorDetail(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED]').slice(0, 240);
}

function classifyGeminiError(err: unknown): {
  status: number;
  errorCode: GeminiErrorCode;
  message: string;
  retryable: boolean;
  detail: string;
} {
  const detail = sanitizeErrorDetail(err);
  const raw = detail.toLowerCase();

  if (raw.includes('missing_api_key') || raw.includes('api key should be set')) {
    return {
      status: 503,
      errorCode: 'MISSING_API_KEY',
      message:
        'Gemini API key is not configured on the server. Please set GEMINI_API_KEY in Settings > Secrets.',
      retryable: false,
      detail,
    };
  }

  if (
    raw.includes('api_key_invalid') ||
    raw.includes('permission_denied') ||
    raw.includes('unauthenticated') ||
    raw.includes('invalid api key') ||
    raw.includes('401') ||
    raw.includes('403')
  ) {
    return {
      status: 401,
      errorCode: 'INVALID_API_KEY',
      message:
        'Your Gemini API key was rejected or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets.',
      retryable: false,
      detail,
    };
  }

  if (
    raw.includes('resource_exhausted') ||
    raw.includes('quota') ||
    raw.includes('rate limit') ||
    raw.includes('429')
  ) {
    return {
      status: 429,
      errorCode: 'QUOTA_EXCEEDED',
      message:
        'Gemini API quota or rate limit has been reached. Please wait a moment and try again.',
      retryable: true,
      detail,
    };
  }

  if (
    raw.includes('503') ||
    raw.includes('502') ||
    raw.includes('504') ||
    raw.includes('unavailable') ||
    raw.includes('timeout') ||
    raw.includes('econnreset') ||
    raw.includes('etimedout') ||
    raw.includes('enotfound') ||
    raw.includes('fetch failed') ||
    raw.includes('network')
  ) {
    return {
      status: 503,
      errorCode: 'NETWORK_ERROR',
      message:
        'Unable to reach the Gemini API due to a temporary network or service outage. Please retry shortly.',
      retryable: true,
      detail,
    };
  }

  if (raw.includes('audio') && raw.includes('400')) {
    return {
      status: 400,
      errorCode: 'AUDIO_INVALID',
      message:
        'The recorded audio format could not be processed. Please re-record or submit your written transcript.',
      retryable: false,
      detail,
    };
  }

  if (raw.includes('404') || raw.includes('not_found') || raw.includes('not found')) {
    return {
      status: 502,
      errorCode: 'INVALID_RESPONSE',
      message:
        'The selected Gemini model is temporarily unavailable for this API key or endpoint. Please try again or use offline fallback.',
      retryable: false,
      detail,
    };
  }

  return {
    status: 502,
    errorCode: 'INVALID_RESPONSE',
    message:
      'Gemini returned an unexpected or incomplete response. Please try again.',
    retryable: false,
    detail,
  };
}

function stripJsonFences(text: string): string {
  const trimmed = text.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

function clampScore(val: unknown, fallback = 70): number {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, n));
}

function mapProficiencyLevel(overallScore: number): string {
  if (overallScore < 45) return 'CEFR A2 · MUET Band 2';
  if (overallScore < 58) return 'CEFR B1 · MUET Band 3';
  if (overallScore < 68) return 'CEFR B1+ · MUET Band 3.5';
  if (overallScore < 76) return 'CEFR B2 · MUET Band 4';
  if (overallScore < 85) return 'CEFR B2+ · MUET Band 4.5';
  if (overallScore < 92) return 'CEFR C1 · MUET Band 5';
  return 'CEFR C2 · MUET Band 6';
}

function ensureStringList(val: unknown, defaults: string[]): string[] {
  if (Array.isArray(val)) {
    const cleaned = val
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter(Boolean);
    if (cleaned.length > 0) return cleaned.slice(0, 4);
  }
  return defaults;
}

async function callModelsWithRetry<T>(
  models: readonly string[],
  exec: (model: string) => Promise<T>
): Promise<{ result: T; model: string }> {
  let lastError: unknown;

  for (const model of models) {
    for (let attempt = 0; attempt <= 2; attempt++) {
      try {
        const result = await exec(model);
        return { result, model };
      } catch (err) {
        lastError = err;
        const classified = classifyGeminiError(err);
        // Never keep retrying non-retryable auth errors across attempts
        if (classified.errorCode === 'INVALID_API_KEY' || classified.errorCode === 'MISSING_API_KEY') {
          throw err;
        }
        if (attempt < 2 && classified.retryable) {
          await sleep(400 * (attempt + 1));
          continue;
        }
        break;
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Gemini request failed.');
}

function normalizeAssessmentPayload(
  raw: Record<string, unknown>,
  fallbackTranscript: string
) {
  const fluencyScore = clampScore(raw.fluencyScore, 72);
  const pronunciationScore = clampScore(raw.pronunciationScore, 72);
  const grammarScore = clampScore(raw.grammarScore, 71);
  const vocabularyScore = clampScore(raw.vocabularyScore, 72);
  const computedOverall = Math.round(
    (fluencyScore + pronunciationScore + grammarScore + vocabularyScore) / 4
  );
  const overallScore = clampScore(raw.overallScore, computedOverall);
  const proficiencyLevel =
    typeof raw.proficiencyLevel === 'string' && raw.proficiencyLevel.trim()
      ? raw.proficiencyLevel.trim()
      : mapProficiencyLevel(overallScore);

  const transcript =
    typeof raw.transcript === 'string' && raw.transcript.trim()
      ? raw.transcript.trim()
      : fallbackTranscript || 'Audio response submitted for assessment.';

  const summary =
    typeof raw.summary === 'string' && raw.summary.trim()
      ? raw.summary.trim()
      : 'Clear effort addressing the speaking prompt. Keep building idea elaboration and transition variety.';

  return {
    overallScore,
    fluencyScore,
    pronunciationScore,
    grammarScore,
    vocabularyScore,
    proficiencyLevel,
    transcript,
    summary,
    strengths: ensureStringList(raw.strengths, [
      'Maintained relevance to the topic prompt.',
      'Communicated ideas clearly with steady pacing.',
    ]),
    areasForImprovement: ensureStringList(raw.areasForImprovement, [
      'Expand supporting examples to deepen your response.',
      'Use more varied linking words between contrasting points.',
    ]),
    actionableTips: ensureStringList(raw.actionableTips, [
      'Add one specific real-life example after each main claim.',
      'Pause briefly before key transitions such as "However" or "Consequently".',
    ]),
  };
}

function buildDynamicFallbackAssessment(params: {
  topic: string;
  category: string;
  difficulty: string;
  durationSeconds: number;
  transcript: string;
}) {
  const cleanText = params.transcript.trim();
  const words = cleanText ? cleanText.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  const uniqueWords = new Set(
    words.map((w) => w.toLowerCase().replace(/[^a-z]/g, '')).filter(Boolean)
  );
  const lexicalRatio = wordCount > 0 ? uniqueWords.size / wordCount : 0.6;
  const sentences = cleanText
    ? cleanText.split(/[.!?]+/).filter((s) => s.trim().length > 0).length
    : 1;
  const hasConnectors =
    /\b(however|therefore|moreover|consequently|because|although|firstly|finally|for instance|in addition)\b/i.test(
      cleanText
    );

  const lengthBoost = Math.min(20, Math.round(wordCount / 3.5));
  const durationBoost = Math.min(10, Math.round((params.durationSeconds || 30) / 10));
  const fluencyScore = clampScore(56 + lengthBoost + (hasConnectors ? 7 : 0));
  const vocabularyScore = clampScore(
    58 + Math.round(lexicalRatio * 20) + Math.min(10, Math.round(uniqueWords.size / 4))
  );
  const grammarScore = clampScore(
    58 +
      (sentences >= 2 ? 8 : 3) +
      (hasConnectors ? 7 : 2) +
      Math.min(8, Math.round(wordCount / 8))
  );
  const pronunciationScore = clampScore(
    62 + durationBoost + Math.min(8, Math.round(wordCount / 7))
  );
  const overallScore = Math.round(
    (fluencyScore + pronunciationScore + grammarScore + vocabularyScore) / 4
  );

  return {
    overallScore,
    fluencyScore,
    pronunciationScore,
    grammarScore,
    vocabularyScore,
    proficiencyLevel: mapProficiencyLevel(overallScore),
    transcript: cleanText || 'Voice recording captured (audio-only response).',
    summary: `[Offline Fallback Evaluation] Solid ${params.difficulty.toLowerCase()} response on "${params.topic}" (${
      wordCount > 0 ? `${wordCount} words` : `${params.durationSeconds}s recording`
    }).`,
    strengths: [
      `Addressed the ${params.category.toLowerCase()} prompt directly with clear intent.`,
      wordCount >= 35
        ? 'Developed your explanation across multiple connected points.'
        : 'Concise and focused core message.',
    ],
    areasForImprovement: [
      wordCount < 45
        ? 'Aim to elaborate further with one concrete real-world example.'
        : 'Refine sentence variety by mixing short statements with complex clauses.',
      hasConnectors
        ? 'Introduce higher-register academic collocations where natural.'
        : 'Incorporate transition markers like "Furthermore," or "On the other hand,".',
    ],
    actionableTips: [
      'Use the PREP pattern (Point, Reason, Example, Point) to structure your next speaking turn.',
      'Retry with Live Gemini AI once your connection or API quota is ready.',
    ],
    source: 'fallback' as const,
    fallbackMode: true,
  };
}

function buildDynamicFallbackBuddyReply(params: {
  scenario: string;
  message: string;
}) {
  const msg = params.message.trim();
  const lower = msg.toLowerCase();

  const vocabByScenario: Record<
    string,
    { word: string; pronunciation: string; meaning: string; example: string }
  > = {
    'Everyday Campus Life': {
      word: 'juggle',
      pronunciation: '/ˈdʒʌɡ.əl/',
      meaning: 'To manage several activities, deadlines, or responsibilities at the same time.',
      example: 'Many students juggle part-time work with evening assignments.',
    },
    'MUET-Style Discussion': {
      word: 'strike a balance',
      pronunciation: '/straɪk ə ˈbæl.əns/',
      meaning: 'To find a fair, practical middle ground between two opposing needs.',
      example: 'Universities must strike a balance between flexibility and campus engagement.',
    },
    'Casual Small Talk': {
      word: 'unwind',
      pronunciation: '/ʌnˈwaɪnd/',
      meaning: 'To relax after a busy or stressful period.',
      example: 'Going for a short evening walk helps me unwind after classes.',
    },
  };

  let reply =
    "That's a really thoughtful point! I can definitely see where you're coming from. What has been the biggest factor shaping your experience with this so far?";

  if (
    lower.includes('busy') ||
    lower.includes('presentation') ||
    lower.includes('exam') ||
    lower.includes('assignment')
  ) {
    reply =
      "I totally understand—juggling deadlines and presentations can feel intense! How are you organizing your prep time so you don't get overwhelmed?";
  } else if (
    lower.includes('cook') ||
    lower.includes('food') ||
    lower.includes('walk') ||
    lower.includes('weekend')
  ) {
    reply =
      "That sounds like such a refreshing routine! Making small habits stick really changes your week. What's your favorite part about doing that?";
  } else if (
    lower.includes('agree') ||
    lower.includes('believe') ||
    lower.includes('opinion') ||
    lower.includes('mandatory')
  ) {
    reply =
      'You raise a very balanced perspective there, especially considering both student motivation and practical limits. What kind of alternative do you think would work best in practice?';
  }

  return {
    reply,
    smartFeedback: {
      hasCorrection: false,
      praise:
        'Your idea is clear and fits the scenario naturally—note that this reply used offline fallback mode.',
      originalPhrase: null,
      improvedPhrase: null,
      grammarNote: null,
      vocabularyUpgrade:
        vocabByScenario[params.scenario] ?? vocabByScenario['Casual Small Talk'],
    },
    source: 'fallback' as const,
    fallbackMode: true,
  };
}

// 1. Health check (never returns API key value)
app.get('/api/health', (_req, res) => {
  const hasGeminiKey = Boolean(getConfiguredApiKey());
  res.json({
    ok: true,
    hasGeminiKey,
    models: {
      text: TEXT_MODELS[0],
      transcribe: TRANSCRIBE_MODELS[0],
      tts: TTS_MODEL,
    },
  });
});

// 1b. Authoritative Server Time endpoint for synchronized speaking countdowns & Asia/Kuching streaks
app.get('/api/time', (_req, res) => {
  const now = new Date();
  let dateKeyKuching = now.toISOString().slice(0, 10);
  try {
    dateKeyKuching = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kuching',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    // fallback already set
  }

  res.json({
    serverNowMs: now.getTime(),
    serverISO: now.toISOString(),
    timezone: 'Asia/Kuching',
    dateKeyKuching,
  });
});

// 2. Audio transcription endpoint using Gemini 3.5 Transcribe
app.post('/api/transcribe', async (req, res) => {
  const { audioBase64, audioMimeType, mimeType } = (req.body ?? {}) as {
    audioBase64?: string;
    audioMimeType?: string;
    mimeType?: string;
  };

  if (typeof audioBase64 !== 'string' || audioBase64.trim().length < 100) {
    res.status(400).json({
      error: 'No valid audio recording was provided to transcribe.',
      errorCode: 'AUDIO_INVALID',
    });
    return;
  }

  const ai = createAiClient();
  if (!ai) {
    res.status(503).json({
      error:
        'Gemini API key is not configured on the server. Please verify GEMINI_API_KEY in Settings > Secrets.',
      errorCode: 'MISSING_API_KEY',
      canUseFallback: false,
    });
    return;
  }

  const rawMime = audioMimeType || mimeType || 'audio/webm';
  const cleanMime = rawMime.split(';')[0].trim() || 'audio/webm';

  try {
    const { result: transcript, model } = await callModelsWithRetry(
      TRANSCRIBE_MODELS,
      async (m) => {
        const response = await ai.models.generateContent({
          model: m,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: cleanMime,
                  data: audioBase64,
                },
              },
              {
                text: 'Transcribe the spoken English in this audio accurately. Return only the clean transcript text without extra commentary.',
              },
            ],
          },
        });
        const text = (response.text ?? '').trim();
        if (!text) {
          throw new Error('Empty transcription response received from Gemini.');
        }
        return text;
      }
    );

    res.json({
      transcript,
      source: 'gemini',
      model,
    });
  } catch (err) {
    const classified = classifyGeminiError(err);
    console.error('[POST /api/transcribe]', classified.errorCode, classified.detail);
    res.status(classified.status).json({
      error: classified.message,
      errorCode: classified.errorCode,
      canUseFallback: false,
    });
  }
});

// 3. Speaking Assessment handler (mounted at both /api/assess and /api/assess-speaking)
async function handleAssessRequest(req: express.Request, res: express.Response) {
  const {
    topic = 'General Speaking Practice',
    category = 'General',
    difficulty = 'Intermediate',
    durationSeconds = 30,
    transcript = '',
    audioBase64,
    audioMimeType,
    useFallback = false,
  } = (req.body ?? {}) as {
    topic?: string;
    category?: string;
    difficulty?: string;
    durationSeconds?: number;
    transcript?: string;
    audioBase64?: string;
    audioMimeType?: string;
    useFallback?: boolean;
  };

  const trimmedTranscript = String(transcript ?? '').trim();
  const hasAudio = typeof audioBase64 === 'string' && audioBase64.trim().length > 200;

  if (!trimmedTranscript && !hasAudio) {
    res.status(400).json({
      error: 'Please record your voice or enter a spoken transcript before submitting.',
      errorCode: 'EMPTY_INPUT',
    });
    return;
  }

  const safeDuration = Math.max(1, Math.round(Number(durationSeconds) || 30));

  if (useFallback) {
    res.json(
      buildDynamicFallbackAssessment({
        topic,
        category,
        difficulty,
        durationSeconds: safeDuration,
        transcript: trimmedTranscript,
      })
    );
    return;
  }

  const ai = createAiClient();
  if (!ai) {
    res.status(503).json({
      error:
        'Gemini API key is not configured on the server. Please set GEMINI_API_KEY in Settings > Secrets.',
      errorCode: 'MISSING_API_KEY',
      canUseFallback: true,
    });
    return;
  }

  const assessmentPrompt = `You are an encouraging, precise English speaking examiner for SpeakBuddy (aligned with CEFR A1-C2 and MUET Bands 1-6).
Evaluate the student's speaking response for the following prompt:
- Topic: "${topic}"
- Category: ${category}
- Difficulty: ${difficulty}
- Speaking Duration: ${safeDuration} seconds
${
  trimmedTranscript
    ? `- Captured Transcript / Written Input:\n"""\n${trimmedTranscript}\n"""`
    : '- No pre-existing transcript was captured; please listen carefully to the attached audio recording, transcribe it accurately, and assess both delivery and language.'
}

Scoring Rubric (0-100 integers):
- fluencyScore: coherence, flow, idea development, pacing, absence of unnatural hesitation.
- pronunciationScore: clarity, articulation, stress, intonation (if only text transcript was provided without audio, infer phonological phrasing/rhythm readiness conservatively and note that audio clarity was estimated from phrasing).
- grammarScore: sentence variety, tense accuracy, subject-verb agreement, connectors.
- vocabularyScore: lexical range, precision, collocations, register appropriateness for ${difficulty} level.
- overallScore: weighted holistic score (0-100).
- proficiencyLevel: formatted strictly like "CEFR B2 · MUET Band 4".

Provide specific, constructive, encouraging feedback grounded directly in what the student actually said.`;

  const assessmentSchema = {
    type: Type.OBJECT,
    properties: {
      overallScore: { type: Type.INTEGER, description: 'Overall speaking score from 0 to 100.' },
      fluencyScore: { type: Type.INTEGER, description: 'Fluency and coherence score from 0 to 100.' },
      pronunciationScore: { type: Type.INTEGER, description: 'Pronunciation and clarity score from 0 to 100.' },
      grammarScore: { type: Type.INTEGER, description: 'Grammar accuracy and complexity score from 0 to 100.' },
      vocabularyScore: { type: Type.INTEGER, description: 'Vocabulary range and precision score from 0 to 100.' },
      proficiencyLevel: { type: Type.STRING, description: 'Estimated level e.g. CEFR B2 · MUET Band 4' },
      transcript: { type: Type.STRING, description: 'Accurate cleaned transcript of what the student spoke.' },
      summary: { type: Type.STRING, description: 'Two concise encouraging sentences summarizing performance.' },
      strengths: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: '2 to 3 specific strengths observed in the response.',
      },
      areasForImprovement: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: '2 to 3 specific areas to improve.',
      },
      actionableTips: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: '2 to 3 concrete, actionable practice tips for the next attempt.',
      },
    },
    required: [
      'overallScore',
      'fluencyScore',
      'pronunciationScore',
      'grammarScore',
      'vocabularyScore',
      'proficiencyLevel',
      'transcript',
      'summary',
      'strengths',
      'areasForImprovement',
      'actionableTips',
    ],
  };

  const runAssessment = async (includeAudio: boolean) => {
    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    if (includeAudio && hasAudio && audioMimeType) {
      const cleanMime = audioMimeType.split(';')[0].trim() || 'audio/webm';
      parts.push({
        inlineData: {
          mimeType: cleanMime,
          data: audioBase64!,
        },
      });
    }
    parts.push({ text: assessmentPrompt });

    const { result: jsonText, model } = await callModelsWithRetry(
      TEXT_MODELS,
      async (m) => {
        const response = await ai.models.generateContent({
          model: m,
          contents: { parts },
          config: {
            ...(m.startsWith('gemini-4') || m.startsWith('gemini-3')
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
            responseMimeType: 'application/json',
            responseSchema: assessmentSchema,
          },
        });
        const text = stripJsonFences(response.text ?? '');
        if (!text) {
          throw new Error('Empty response received from model.');
        }
        return text;
      }
    );

    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    return {
      ...normalizeAssessmentPayload(parsed, trimmedTranscript),
      source: 'gemini' as const,
      model,
      fallbackMode: false,
    };
  };

  try {
    try {
      const result = await runAssessment(hasAudio);
      res.json(result);
      return;
    } catch (audioErr) {
      const classified = classifyGeminiError(audioErr);
      // Do not retry text-only if API key or quota itself failed; surface real error
      if (
        classified.errorCode !== 'INVALID_API_KEY' &&
        classified.errorCode !== 'QUOTA_EXCEEDED' &&
        hasAudio &&
        trimmedTranscript
      ) {
        const textOnlyResult = await runAssessment(false);
        res.json(textOnlyResult);
        return;
      }
      throw audioErr;
    }
  } catch (err) {
    const classified = classifyGeminiError(err);
    console.error('[POST /api/assess]', classified.errorCode, classified.detail);
    res.status(classified.status).json({
      error: classified.message,
      errorCode: classified.errorCode,
      canUseFallback: true,
    });
  }
}

app.post('/api/assess', handleAssessRequest);
app.post('/api/assess-speaking', handleAssessRequest);

// 4. Buddy Chat handler (mounted at both /api/buddy/chat and /api/speaking-buddy/chat)
async function handleBuddyChatRequest(req: express.Request, res: express.Response) {
  const {
    scenario = 'Everyday Campus Life',
    history = [],
    message = '',
    userLevel = 'CEFR B2 · MUET Band 4',
    useFallback = false,
  } = (req.body ?? {}) as {
    scenario?: 'Everyday Campus Life' | 'MUET-Style Discussion' | 'Casual Small Talk';
    history?: Array<{ role: 'user' | 'assistant'; text: string }>;
    message?: string;
    userLevel?: string;
    useFallback?: boolean;
  };

  const trimmedMessage = String(message ?? '').trim();
  if (!trimmedMessage) {
    res.status(400).json({
      error: 'Please type or speak a message before sending.',
      errorCode: 'EMPTY_INPUT',
    });
    return;
  }

  if (useFallback) {
    res.json(buildDynamicFallbackBuddyReply({ scenario, message: trimmedMessage }));
    return;
  }

  const ai = createAiClient();
  if (!ai) {
    res.status(503).json({
      error:
        'Gemini API key is not configured on the server. Please set GEMINI_API_KEY in Settings > Secrets.',
      errorCode: 'MISSING_API_KEY',
      canUseFallback: true,
    });
    return;
  }

  const scenarioGuidance: Record<string, string> = {
    'Everyday Campus Life':
      'You are a friendly university peer chatting between classes, at the campus cafe, or in the library. Keep the vibe warm, natural, and relatable to student life.',
    'MUET-Style Discussion':
      'You are a supportive speaking partner practicing for MUET Group Discussion / academic speaking. Engage thoughtfully with arguments, offer a brief perspective, and ask an analytical follow-up question.',
    'Casual Small Talk':
      'You are a warm, approachable friend having everyday casual conversation about hobbies, weekend plans, food, or travel. Keep it light and conversational.',
  };

  const transcriptHistory = (Array.isArray(history) ? history : [])
    .slice(-8)
    .map((turn) => `${turn.role === 'user' ? 'Student' : 'SpeakBuddy'}: ${turn.text}`)
    .join('\n');

  const prompt = `Scenario: ${scenario}
Context: ${scenarioGuidance[scenario] ?? scenarioGuidance['Casual Small Talk']}
Student's current estimated proficiency: ${userLevel}

Recent conversation:
${transcriptHistory || '(Start of conversation)'}

Latest Student Message:
"${trimmedMessage}"

Respond as SpeakBuddy (a patient, encouraging English peer):
1. "reply": Write a warm, concise conversational reply (2–3 sentences maximum) that naturally acknowledges what the student said and ends with ONE engaging follow-up question so the conversation keeps flowing.
2. "smartFeedback": Provide a gentle, helpful coaching note on their latest message:
   - "hasCorrection": true if there is a clear grammar/phrasing improvement to suggest, false if their sentence was already natural and accurate.
   - "praise": A short specific compliment on what worked well in their phrasing or idea.
   - "originalPhrase": If hasCorrection is true, the exact snippet from the student's message that can be improved (otherwise null).
   - "improvedPhrase": If hasCorrection is true, a natural corrected version (otherwise null).
   - "grammarNote": Brief, friendly 1-sentence explanation of why the improvement sounds more natural (otherwise null).
   - "vocabularyUpgrade": Suggest ONE useful word or idiomatic phrase relevant to this conversation that would elevate their expression (include word, IPA pronunciation guide, concise meaning, and an example sentence).`;

  const chatSchema = {
    type: Type.OBJECT,
    properties: {
      reply: {
        type: Type.STRING,
        description: 'Concise, friendly conversational reply ending with one follow-up question.',
      },
      smartFeedback: {
        type: Type.OBJECT,
        properties: {
          hasCorrection: { type: Type.BOOLEAN },
          praise: { type: Type.STRING },
          originalPhrase: { type: Type.STRING, nullable: true },
          improvedPhrase: { type: Type.STRING, nullable: true },
          grammarNote: { type: Type.STRING, nullable: true },
          vocabularyUpgrade: {
            type: Type.OBJECT,
            nullable: true,
            properties: {
              word: { type: Type.STRING },
              pronunciation: { type: Type.STRING },
              meaning: { type: Type.STRING },
              example: { type: Type.STRING },
            },
            required: ['word', 'pronunciation', 'meaning', 'example'],
          },
        },
        required: ['hasCorrection', 'praise'],
      },
    },
    required: ['reply', 'smartFeedback'],
  };

  try {
    const { result: jsonText, model } = await callModelsWithRetry(
      TEXT_MODELS,
      async (m) => {
        const response = await ai.models.generateContent({
          model: m,
          contents: prompt,
          config: {
            ...(m.startsWith('gemini-4') || m.startsWith('gemini-3')
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
            responseMimeType: 'application/json',
            responseSchema: chatSchema,
          },
        });
        const text = stripJsonFences(response.text ?? '');
        if (!text) {
          throw new Error('Empty response received from model.');
        }
        return text;
      }
    );

    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    const rawFeedback = (parsed.smartFeedback ?? {}) as Record<string, unknown>;
    if (typeof parsed.reply !== 'string' || !parsed.reply.trim()) {
      throw new Error('Invalid JSON structure: missing reply.');
    }

    res.json({
      reply: parsed.reply.trim(),
      smartFeedback: {
        hasCorrection: Boolean(rawFeedback.hasCorrection),
        praise:
          typeof rawFeedback.praise === 'string' && rawFeedback.praise.trim()
            ? rawFeedback.praise.trim()
            : 'Nice job expressing your thoughts clearly!',
        originalPhrase:
          typeof rawFeedback.originalPhrase === 'string' ? rawFeedback.originalPhrase : null,
        improvedPhrase:
          typeof rawFeedback.improvedPhrase === 'string' ? rawFeedback.improvedPhrase : null,
        grammarNote:
          typeof rawFeedback.grammarNote === 'string' ? rawFeedback.grammarNote : null,
        vocabularyUpgrade:
          rawFeedback.vocabularyUpgrade && typeof rawFeedback.vocabularyUpgrade === 'object'
            ? rawFeedback.vocabularyUpgrade
            : null,
      },
      source: 'gemini',
      model,
      fallbackMode: false,
    });
  } catch (err) {
    const classified = classifyGeminiError(err);
    console.error('[POST /api/buddy/chat]', classified.errorCode, classified.detail);
    res.status(classified.status).json({
      error: classified.message,
      errorCode: classified.errorCode,
      canUseFallback: true,
    });
  }
}

app.post('/api/buddy/chat', handleBuddyChatRequest);
app.post('/api/speaking-buddy/chat', handleBuddyChatRequest);

// 5. Buddy TTS endpoint using Gemini 3.8 Flash Lite TTS
app.post('/api/buddy/tts', async (req, res) => {
  const { text = '' } = (req.body ?? {}) as { text?: string };
  const cleanText = String(text ?? '').trim();

  if (!cleanText) {
    res.status(400).json({
      error: 'Please provide text to synthesize.',
      errorCode: 'EMPTY_INPUT',
    });
    return;
  }

  const apiKey = getConfiguredApiKey();
  if (!apiKey) {
    res.status(503).json({
      error:
        'Gemini API key is not configured on the server. Please set GEMINI_API_KEY in Settings > Secrets.',
      errorCode: 'MISSING_API_KEY',
      canUseFallback: true,
    });
    return;
  }

  const ttsClient = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  try {
    const { result: audioPayload } = await callModelsWithRetry(
      [TTS_MODEL],
      async (m) => {
        const interaction = await ttsClient.interactions.create({
          model: m,
          input: [
            {
              type: 'text',
              text: cleanText,
              annotations: [
                {
                  type: 'speech_metadata',
                  style: 'Warm, encouraging university peer speaking naturally and clearly',
                },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [
              {
                language: 'en-US',
                voice: 'Kore',
              },
            ],
          },
        });

        const audio = interaction.output_audio;
        if (!audio?.data) {
          throw new Error('Gemini TTS returned no audio data.');
        }
        return {
          base64Audio: audio.data,
          mimeType: audio.mime_type || 'audio/wav',
        };
      }
    );

    res.json({
      audioBase64: audioPayload.base64Audio,
      mimeType: audioPayload.mimeType,
      source: 'gemini',
      model: TTS_MODEL,
    });
  } catch (err) {
    const classified = classifyGeminiError(err);
    console.error('[POST /api/buddy/tts]', classified.errorCode, classified.detail);
    res.status(classified.status).json({
      error: classified.message,
      errorCode: classified.errorCode,
      canUseFallback: true,
    });
  }
});

function buildFallbackGroupTurn(params: {
  topic: string;
  userTurn: string;
  teammates: Array<{ id: string; name: string; specialty?: string }>;
  turnCount: number;
  simulateOnly: boolean;
}) {
  const safeTeammates =
    params.teammates.length > 0
      ? params.teammates
      : [{ id: 'SB-2041', name: 'Alex Tan' }];

  const primary = safeTeammates[params.turnCount % safeTeammates.length];
  const secondary =
    safeTeammates.length > 1
      ? safeTeammates[(params.turnCount + 1) % safeTeammates.length]
      : null;

  const snippet = params.userTurn.trim();
  const hasSnippet = snippet.length > 0;

  const responses: Array<{
    speakerId: string;
    speakerName: string;
    speakerRole: 'teammate' | 'moderator';
    text: string;
  }> = [
    {
      speakerId: primary.id,
      speakerName: primary.name,
      speakerRole: 'teammate',
      text: hasSnippet
        ? `I really like the angle you brought up on "${params.topic}". Adding a practical campus or community example makes that argument even more convincing for a MUET discussion.`
        : `Building on our discussion of "${params.topic}", I think balancing short-term convenience with long-term student habits is the key trade-off we should evaluate.`,
    },
  ];

  if (secondary) {
    responses.push({
      speakerId: secondary.id,
      speakerName: secondary.name,
      speakerRole: 'teammate',
      text: params.simulateOnly
        ? `Agreed, ${primary.name.split(' ')[0]}. At the same time, we should consider how cost or accessibility affects different groups—what do you think would work best in practice?`
        : `That builds nicely on both of your points. To reach a group consensus, maybe we can weigh both benefits and practical constraints together.`,
    });
  }

  if (params.turnCount % 2 === 1 || params.simulateOnly) {
    responses.push({
      speakerId: 'moderator',
      speakerName: 'SpeakBuddy AI Moderator',
      speakerRole: 'moderator',
      text: `Great teamwork so far! How would the group respond if someone argued that this approach is too difficult to implement consistently?`,
    });
  }

  return {
    responses,
    source: 'fallback' as const,
    fallbackMode: true,
  };
}

function buildFallbackGroupAssessment(params: {
  topic: string;
  turns: Array<{ speakerName: string; speakerRole: string; text: string }>;
}) {
  const userTurns = params.turns.filter((t) => t.speakerRole === 'you');
  const totalWords = userTurns
    .map((t) => t.text.trim().split(/\s+/).filter(Boolean).length)
    .reduce((a, b) => a + b, 0);

  const contributionScore = clampScore(64 + Math.min(24, userTurns.length * 6 + Math.round(totalWords / 12)));
  const collaborativeScore = clampScore(66 + Math.min(22, userTurns.length * 5 + Math.round(params.turns.length * 1.5)));
  const overallGroupScore = Math.round((contributionScore + collaborativeScore) / 2);

  return {
    contributionScore,
    collaborativeScore,
    overallGroupScore,
    proficiencyLevel: mapProficiencyLevel(overallGroupScore),
    summary: `[Offline Fallback Evaluation] Productive collaborative discussion on "${params.topic}" across ${params.turns.length} total turns (${userTurns.length} from you).`,
    groupHighlights: [
      userTurns.length >= 2
        ? 'Actively maintained turn-taking momentum across multiple discussion rounds.'
        : 'Shared a clear initial viewpoint to open the group dialogue.',
      'Engaged constructively with teammate perspectives in a MUET-style group format.',
    ],
    actionableTips: [
      'Explicitly reference a teammate’s name and point before adding your viewpoint (e.g., "Building on Sarah’s point...").',
      'Use summarizing phrases near the end of the discussion to help the group reach consensus.',
    ],
    source: 'fallback' as const,
    fallbackMode: true,
  };
}

// 6. Group Speaking Turn endpoint (teammates + AI moderator responses)
app.post('/api/group/turn', async (req, res) => {
  const {
    topic = 'Collaborative Campus Discussion',
    prompt = '',
    userTurn = '',
    turns = [],
    teammates = [],
    simulateOnly = false,
    useFallback = false,
  } = (req.body ?? {}) as {
    topic?: string;
    prompt?: string;
    userTurn?: string;
    turns?: Array<{ speakerName: string; speakerRole: string; text: string }>;
    teammates?: Array<{ id: string; name: string; specialty?: string }>;
    simulateOnly?: boolean;
    useFallback?: boolean;
  };

  const trimmedUserTurn = String(userTurn ?? '').trim();
  const safeTeammates = Array.isArray(teammates) ? teammates.slice(0, 3) : [];
  const safeTurns = Array.isArray(turns) ? turns : [];

  if (safeTeammates.length === 0) {
    res.status(400).json({
      error: 'Please select teammates before starting a group discussion.',
      errorCode: 'INVALID_TEAMMATES',
    });
    return;
  }

  if (!simulateOnly && !trimmedUserTurn) {
    res.status(400).json({
      error: 'Please speak or type your turn before submitting.',
      errorCode: 'EMPTY_INPUT',
    });
    return;
  }

  if (useFallback) {
    res.json(
      buildFallbackGroupTurn({
        topic,
        userTurn: trimmedUserTurn,
        teammates: safeTeammates,
        turnCount: safeTurns.length,
        simulateOnly,
      })
    );
    return;
  }

  const ai = createAiClient();
  if (!ai) {
    res.status(503).json({
      error:
        'Gemini API key is not configured on the server. Please set GEMINI_API_KEY in Settings > Secrets.',
      errorCode: 'MISSING_API_KEY',
      canUseFallback: true,
    });
    return;
  }

  const transcriptHistory = safeTurns
    .slice(-10)
    .map((t) => `${t.speakerName} (${t.speakerRole}): ${t.text}`)
    .join('\n');

  const teammateDirectory = safeTeammates
    .map((t) => `- speakerId: "${t.id}", name: "${t.name}"${t.specialty ? `, style: "${t.specialty}"` : ''}`)
    .join('\n');

  const shouldIncludeModerator = safeTurns.filter((t) => t.speakerRole === 'you').length % 2 === 1 || simulateOnly;

  const groupPrompt = `You are orchestrating a realistic MUET-Style Collaborative Group Speaking Discussion on SpeakBuddy.
Topic: "${topic}"
${prompt ? `Discussion Prompt: ${prompt}` : ''}

Selected Student Teammates (ONLY use these exact speakerId and name values for teammates):
${teammateDirectory}

Recent Discussion Transcript:
${transcriptHistory || '(Opening of discussion)'}

${
  simulateOnly
    ? 'Action: The user clicked "Simulate Teammate Turn". Have 2 teammates react naturally to the discussion so far (or start the discussion if empty) and invite the user back in.'
    : `Latest Turn from User ("You"): "${trimmedUserTurn}"\nAction: Have 1 or 2 of the selected teammates respond naturally in character to what "You" just said—acknowledging specific ideas, respectfully adding another angle or supporting example (2–3 sentences each).`
}
${
  shouldIncludeModerator
    ? 'Also include 1 short response from "SpeakBuddy AI Moderator" (speakerId: "moderator", speakerRole: "moderator") asking a concise probing or consensus-building follow-up question (1–2 sentences).'
    : 'You may keep it to teammate turns this round without the AI Moderator.'
}`;

  const turnSchema = {
    type: Type.OBJECT,
    properties: {
      responses: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            speakerId: { type: Type.STRING },
            speakerName: { type: Type.STRING },
            speakerRole: { type: Type.STRING },
            text: { type: Type.STRING },
          },
          required: ['speakerId', 'speakerName', 'speakerRole', 'text'],
        },
      },
    },
    required: ['responses'],
  };

  try {
    const { result: jsonText, model } = await callModelsWithRetry(
      TEXT_MODELS,
      async (m) => {
        const response = await ai.models.generateContent({
          model: m,
          contents: groupPrompt,
          config: {
            ...(m.startsWith('gemini-4') || m.startsWith('gemini-3')
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
            responseMimeType: 'application/json',
            responseSchema: turnSchema,
          },
        });
        const text = stripJsonFences(response.text ?? '');
        if (!text) {
          throw new Error('Empty response received from model.');
        }
        return text;
      }
    );

    const parsed = JSON.parse(jsonText) as {
      responses?: Array<Record<string, unknown>>;
    };
    const validResponses = (Array.isArray(parsed.responses) ? parsed.responses : [])
      .map((item) => {
        const rawRole = String(item.speakerRole || '').toLowerCase();
        const isMod = rawRole === 'moderator' || String(item.speakerId) === 'moderator';
        const matchedTeammate = safeTeammates.find(
          (tm) => tm.id === item.speakerId || tm.name === item.speakerName
        );
        const text = typeof item.text === 'string' ? item.text.trim() : '';
        if (!text) return null;

        if (isMod) {
          return {
            speakerId: 'moderator',
            speakerName: 'SpeakBuddy AI Moderator',
            speakerRole: 'moderator' as const,
            text,
          };
        }

        const chosen = matchedTeammate ?? safeTeammates[0];
        return {
          speakerId: chosen.id,
          speakerName: chosen.name,
          speakerRole: 'teammate' as const,
          text,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    if (validResponses.length === 0) {
      throw new Error('Invalid JSON structure: empty teammate responses.');
    }

    res.json({
      responses: validResponses.slice(0, 3),
      source: 'gemini',
      model,
      fallbackMode: false,
    });
  } catch (err) {
    const classified = classifyGeminiError(err);
    console.error('[POST /api/group/turn]', classified.errorCode, classified.detail);
    res.status(classified.status).json({
      error: classified.message,
      errorCode: classified.errorCode,
      canUseFallback: true,
    });
  }
});

// 7. Group AI Assessment & Summary endpoint
app.post('/api/group/assess', async (req, res) => {
  const {
    topic = 'Collaborative Group Discussion',
    participants = [],
    turns = [],
    targetSpeakerName,
    useFallback = false,
  } = (req.body ?? {}) as {
    topic?: string;
    participants?: Array<{ id: string; name: string }>;
    turns?: Array<{ speakerName: string; speakerRole: string; text: string }>;
    targetSpeakerName?: string;
    useFallback?: boolean;
  };

  const safeTurns = Array.isArray(turns) ? turns : [];
  const validTextTurns = safeTurns.filter((t) => String(t.text ?? '').trim().length > 0);
  const userTurnsCount = validTextTurns.filter((t) => t.speakerRole === 'you').length;
  if (validTextTurns.length === 0 || userTurnsCount === 0) {
    res.status(400).json({
      error:
        'Assessment requires actual spoken recording or transcript evidence from this participant.',
      errorCode: 'EMPTY_INPUT',
    });
    return;
  }

  if (useFallback) {
    res.json(buildFallbackGroupAssessment({ topic, turns: validTextTurns }));
    return;
  }

  const ai = createAiClient();
  if (!ai) {
    res.status(503).json({
      error:
        'Gemini API key is not configured on the server. Please set GEMINI_API_KEY in Settings > Secrets.',
      errorCode: 'MISSING_API_KEY',
      canUseFallback: true,
    });
    return;
  }

  const transcript = validTextTurns
    .map((t) => `${t.speakerName} (${t.speakerRole}): ${t.text}`)
    .join('\n');

  const participantNames = (Array.isArray(participants) ? participants : [])
    .map((p) => p.name)
    .join(', ');

  const speakerFocusLabel =
    typeof targetSpeakerName === 'string' && targetSpeakerName.trim()
      ? targetSpeakerName.trim()
      : 'You';

  const assessPrompt = `You are a MUET Group Discussion Speaking Examiner on SpeakBuddy.
Evaluate ${speakerFocusLabel}'s ("you") performance in this collaborative group speaking session:
- Topic: "${topic}"
- Participants: ${participantNames || 'Group Participants'}

Full Group Discussion Transcript:
"""
${transcript}
"""

Provide structured scores (0–100 integers):
- contributionScore: Individual Contribution & Turn-Taking Score (relevance, initiative, clarity, idea depth of "You").
- collaborativeScore: Collaborative Communication Score (building on teammates' points, acknowledging others, consensus-building).
- overallGroupScore: Holistic average (0–100).
- proficiencyLevel: Formatted strictly like "CEFR B2 · MUET Band 4".
- summary: 2 encouraging sentences summarizing both individual contribution and group teamwork.
- groupHighlights: 2–3 specific strengths observed in the discussion.
- actionableTips: 2–3 concrete tips for the user's next group speaking session.`;

  const groupAssessSchema = {
    type: Type.OBJECT,
    properties: {
      contributionScore: { type: Type.INTEGER },
      collaborativeScore: { type: Type.INTEGER },
      overallGroupScore: { type: Type.INTEGER },
      proficiencyLevel: { type: Type.STRING },
      summary: { type: Type.STRING },
      groupHighlights: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
      },
      actionableTips: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
      },
    },
    required: [
      'contributionScore',
      'collaborativeScore',
      'overallGroupScore',
      'proficiencyLevel',
      'summary',
      'groupHighlights',
      'actionableTips',
    ],
  };

  try {
    const { result: jsonText, model } = await callModelsWithRetry(
      TEXT_MODELS,
      async (m) => {
        const response = await ai.models.generateContent({
          model: m,
          contents: assessPrompt,
          config: {
            ...(m.startsWith('gemini-4') || m.startsWith('gemini-3')
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
            responseMimeType: 'application/json',
            responseSchema: groupAssessSchema,
          },
        });
        const text = stripJsonFences(response.text ?? '');
        if (!text) {
          throw new Error('Empty response received from model.');
        }
        return text;
      }
    );

    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    const contributionScore = clampScore(parsed.contributionScore, 74);
    const collaborativeScore = clampScore(parsed.collaborativeScore, 75);
    const overallGroupScore = clampScore(
      parsed.overallGroupScore,
      Math.round((contributionScore + collaborativeScore) / 2)
    );

    res.json({
      contributionScore,
      collaborativeScore,
      overallGroupScore,
      proficiencyLevel:
        typeof parsed.proficiencyLevel === 'string' && parsed.proficiencyLevel.trim()
          ? parsed.proficiencyLevel.trim()
          : mapProficiencyLevel(overallGroupScore),
      summary:
        typeof parsed.summary === 'string' && parsed.summary.trim()
          ? parsed.summary.trim()
          : 'Great collaborative effort balancing personal viewpoints with active listening.',
      groupHighlights: ensureStringList(parsed.groupHighlights, [
        'Contributed relevant ideas clearly during group turns.',
        'Maintained a polite, collaborative discussion tone.',
      ]),
      actionableTips: ensureStringList(parsed.actionableTips, [
        'Acknowledge a teammate by name before introducing your point.',
        'Invite quieter teammates to share their perspective to boost collaborative score.',
      ]),
      source: 'gemini',
      model,
      fallbackMode: false,
    });
  } catch (err) {
    const classified = classifyGeminiError(err);
    console.error('[POST /api/group/assess]', classified.errorCode, classified.detail);
    res.status(classified.status).json({
      error: classified.message,
      errorCode: classified.errorCode,
      canUseFallback: true,
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SpeakBuddy server running on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer();
}
