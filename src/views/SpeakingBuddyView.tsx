import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Send,
  Volume2,
  BookmarkPlus,
  Check,
  RotateCcw,
  Loader2,
  AlertCircle,
  Info,
  MessageCircle,
} from 'lucide-react';
import { BuddyMessage, BuddyScenario, SmartFeedback, VocabularyWord } from '../types';
import { loadBuddyChats, saveBuddyChats } from '../utils/storage';

interface SpeakingBuddyViewProps {
  userLevel: string;
  storageScopeKey?: string;
  savedWordTexts: string[];
  onSaveVocabularyWord: (word: Omit<VocabularyWord, 'id' | 'addedAtISO'>) => void;
}

const SCENARIOS: Array<{
  id: BuddyScenario;
  starterPrompt: string;
  suggestions: string[];
}> = [
  {
    id: 'Everyday Campus Life',
    starterPrompt: 'Chatting between lectures or at the campus cafe',
    suggestions: [
      'Pretty busy! I have two group presentations coming up this week.',
      'I’m trying to manage my time better between lectures and part-time study.',
    ],
  },
  {
    id: 'MUET-Style Discussion',
    starterPrompt: 'Academic group discussion & structured viewpoints',
    suggestions: [
      'I believe it helps students build empathy, though scheduling can be tough.',
      'In my opinion, encouraging voluntary clubs works better than making it mandatory.',
    ],
  },
  {
    id: 'Casual Small Talk',
    starterPrompt: 'Light everyday conversation on food, hobbies, or plans',
    suggestions: [
      'I recently started cooking simple meals at home instead of ordering delivery.',
      'On weekends I enjoy going for a morning walk and listening to podcasts.',
    ],
  },
];

interface SpeechRecognitionAlt {
  transcript: string;
}
interface SpeechRecognitionRes {
  isFinal: boolean;
  0: SpeechRecognitionAlt;
}
interface SpeechRecognitionEvt {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionRes>;
}
interface SpeechRecognitionErrEvt {
  error?: string;
}
interface SpeechRecInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: SpeechRecognitionEvt) => void) | null;
  onerror: ((e: SpeechRecognitionErrEvt) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRec(): (new () => SpeechRecInstance) | null {
  try {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecInstance;
      webkitSpeechRecognition?: new () => SpeechRecInstance;
    };
    return win.SpeechRecognition || win.webkitSpeechRecognition || null;
  } catch {
    return null;
  }
}

export const SpeakingBuddyView: React.FC<SpeakingBuddyViewProps> = ({
  userLevel,
  storageScopeKey = 'demo',
  savedWordTexts,
  onSaveVocabularyWord,
}) => {
  const [scenario, setScenario] = useState<BuddyScenario>('Everyday Campus Life');
  const [messagesByScenario, setMessagesByScenario] = useState<
    Record<BuddyScenario, BuddyMessage[]>
  >(() => loadBuddyChats(storageScopeKey));

  useEffect(() => {
    setMessagesByScenario(loadBuddyChats(storageScopeKey));
  }, [storageScopeKey]);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    type: 'warning' | 'error' | 'info';
    text: string;
    retryMessage?: string;
    canUseFallback?: boolean;
  } | null>(null);
  const [listening, setListening] = useState(false);
  const [voiceSupported] = useState<boolean>(() => Boolean(getSpeechRec()));

  const recognitionRef = useRef<SpeechRecInstance | null>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const currentMessages = messagesByScenario[scenario] ?? [];
  const currentScenarioMeta = SCENARIOS.find((s) => s.id === scenario) ?? SCENARIOS[0];

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [currentMessages.length, sending, scenario]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (activeAudioRef.current) {
        try {
          activeAudioRef.current.pause();
        } catch {
          // ignore
        }
      }
      try {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      } catch {
        // ignore
      }
    };
  }, []);

  const handleToggleVoiceInput = () => {
    if (sending) return;
    setNotice(null);

    if (listening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }

    const SpeechRec = getSpeechRec();
    if (!SpeechRec) {
      setNotice({
        type: 'warning',
        text: 'Voice-to-text is not supported in this browser. You can type your message directly below.',
      });
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = 'en-US';

      rec.onresult = (event) => {
        try {
          let transcriptText = '';
          for (let i = 0; i < event.results.length; i++) {
            transcriptText += event.results[i]?.[0]?.transcript ?? '';
          }
          setInput(transcriptText);
        } catch {
          // Ignore partial speech event errors
        }
      };
      rec.onerror = (evt) => {
        setListening(false);
        const errCode = evt?.error;
        setNotice({
          type: 'warning',
          text:
            errCode === 'not-allowed' || errCode === 'service-not-allowed'
              ? 'Microphone permission was denied. Allow mic access or type your message below.'
              : 'Could not hear clearly from the microphone. Please try again or type your message below.',
        });
      };
      rec.onend = () => {
        setListening(false);
      };

      recognitionRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
      setNotice({
        type: 'warning',
        text: 'Unable to start voice input. You can type your message directly below.',
      });
    }
  };

  const handleSpeakAloud = async (msgId: string, text: string) => {
    if (activeAudioRef.current) {
      try {
        activeAudioRef.current.pause();
      } catch {
        // ignore
      }
      activeAudioRef.current = null;
    }
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore
    }

    if (speakingMsgId === msgId) {
      setSpeakingMsgId(null);
      return;
    }

    setSpeakingMsgId(msgId);
    try {
      const response = await fetch('/api/buddy/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });

      let data: Record<string, unknown> | null = null;
      try {
        data = (await response.json()) as Record<string, unknown>;
      } catch {
        data = null;
      }

      if (response.ok && data && typeof data.audioBase64 === 'string') {
        const mime = typeof data.mimeType === 'string' ? data.mimeType : 'audio/wav';
        const audio = new Audio(`data:${mime};base64,${data.audioBase64}`);
        activeAudioRef.current = audio;
        audio.onended = () => setSpeakingMsgId(null);
        audio.onerror = () => setSpeakingMsgId(null);
        await audio.play();
        return;
      }

      const ttsErr =
        data && typeof data.error === 'string'
          ? data.error
          : 'Gemini voice synthesis is unavailable right now.';
      setNotice({
        type: 'info',
        text: `${ttsErr} Playing with browser speech synthesis instead.`,
      });
    } catch {
      setNotice({
        type: 'info',
        text: 'Network error contacting Gemini TTS. Playing with browser speech synthesis instead.',
      });
    }

    // Explicit browser SpeechSynthesis fallback if Gemini TTS fails
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'en-US';
        utterance.rate = 0.98;
        utterance.onend = () => setSpeakingMsgId(null);
        utterance.onerror = () => setSpeakingMsgId(null);
        window.speechSynthesis.speak(utterance);
        return;
      }
    } catch {
      // ignore
    }
    setSpeakingMsgId(null);
  };

  const handleResetChat = () => {
    if (sending) return;
    setNotice(null);
    setMessagesByScenario((prev) => {
      const next = {
        ...prev,
        [scenario]: [],
      };
      saveBuddyChats(next, storageScopeKey);
      return next;
    });
  };

  const sendMessage = async (
    textToSend?: string,
    options?: { useFallback?: boolean; skipUserEcho?: boolean }
  ) => {
    if (sending) return;
    const content = (textToSend ?? input).trim();
    if (!content) {
      setNotice({
        type: 'warning',
        text: 'Please speak or type a message before sending.',
      });
      return;
    }

    if (listening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setListening(false);
    }

    setNotice(null);

    const priorMessages = currentMessages;
    if (!options?.skipUserEcho) {
      const userMsg: BuddyMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: content,
        timestampISO: new Date().toISOString(),
      };
      setMessagesByScenario((prev) => {
        const next = {
          ...prev,
          [scenario]: [...prev[scenario], userMsg],
        };
        saveBuddyChats(next, storageScopeKey);
        return next;
      });
      if (!textToSend) setInput('');
    }

    setSending(true);

    try {
      const response = await fetch('/api/buddy/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenario,
          userLevel: userLevel || 'CEFR B2 · MUET Band 4',
          history: priorMessages
            .filter((m) => !(options?.skipUserEcho && m.role === 'user' && m.text === content))
            .map((m) => ({ role: m.role, text: m.text })),
          message: content,
          useFallback: Boolean(options?.useFallback),
        }),
      });

      let data: Record<string, unknown> | null = null;
      try {
        data = (await response.json()) as Record<string, unknown>;
      } catch {
        data = null;
      }

      if (!response.ok || !data || typeof data.reply !== 'string') {
        const errText =
          data && typeof data.error === 'string'
            ? data.error
            : 'Unable to reach Gemini AI Speaking Buddy right now. Please try again.';
        setNotice({
          type: 'error',
          text: errText,
          retryMessage: content,
          canUseFallback: data?.canUseFallback !== false && response.status !== 400,
        });
        return;
      }

      const source: 'gemini' | 'fallback' =
        data.source === 'fallback' || data.fallbackMode ? 'fallback' : 'gemini';

      const aiMsg: BuddyMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: data.reply,
        timestampISO: new Date().toISOString(),
        smartFeedback: (data.smartFeedback as SmartFeedback) ?? undefined,
        source,
      };

      setMessagesByScenario((prev) => {
        const next = {
          ...prev,
          [scenario]: [...prev[scenario], aiMsg],
        };
        saveBuddyChats(next, storageScopeKey);
        return next;
      });

      if (source === 'fallback') {
        setNotice({
          type: 'info',
          text: 'Displayed a Simulated Offline Fallback reply (not live Gemini AI).',
        });
      }
    } catch {
      setNotice({
        type: 'error',
        text: 'Network error while contacting Gemini AI Speaking Buddy. Check your connection and retry, or generate an offline fallback reply.',
        retryMessage: content,
        canUseFallback: true,
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Scenario Selector Pills */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="text-xs text-slate-500 mb-1">
              Real-Time Gemini Conversation Partner · Never speak alone.
            </div>
            <h1 className="text-2xl font-display font-bold text-slate-900">
              AI Speaking Buddy
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Practice natural dialogue with gentle grammar nudges and vocabulary upgrades after every turn.
            </p>
          </div>

          <button
            type="button"
            disabled={sending}
            onClick={handleResetChat}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-50 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap self-start lg:self-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            New Conversation
          </button>
        </div>

        {/* Scenario Selector Pills */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500 mr-1">Scenario:</span>
          {SCENARIOS.map((s) => {
            const active = s.id === scenario;
            return (
              <button
                key={s.id}
                type="button"
                disabled={sending}
                onClick={() => {
                  setScenario(s.id);
                  setNotice(null);
                }}
                className={`px-3.5 py-2 rounded-full text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-60 ${
                  active
                    ? 'bg-[#1E3A8A] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                {s.id}
              </button>
            );
          })}
          <span className="text-xs text-slate-400 ml-auto hidden sm:inline">
            {currentScenarioMeta.starterPrompt}
          </span>
        </div>
      </div>

      {/* Chat Viewport */}
      <div className="bg-white rounded-2xl border border-slate-200 flex flex-col h-[560px]">
        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {currentMessages.length === 0 && !sending && (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto py-8">
              <div className="w-12 h-12 rounded-2xl bg-[#F4F8FD] border border-blue-100 flex items-center justify-center text-[#1E3A8A] mb-3">
                <MessageCircle className="w-6 h-6" />
              </div>
              <h3 className="text-base font-display font-bold text-slate-900">
                Start a conversation in {scenario}
              </h3>
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                Your chat history is empty. Type a message, use the microphone, or choose a quick starter below to begin practicing with SpeakBuddy.
              </p>
            </div>
          )}

          {currentMessages.map((msg) => {
            const isUser = msg.role === 'user';
            const fb = msg.smartFeedback;
            const upgrade = fb?.vocabularyUpgrade;
            const alreadySaved =
              upgrade &&
              savedWordTexts.some(
                (w) => w.toLowerCase() === upgrade.word.toLowerCase()
              );

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-2xl rounded-2xl px-4 py-3.5 text-sm leading-relaxed ${
                    isUser
                      ? 'bg-[#1E3A8A] text-white'
                      : 'bg-[#F4F8FD] border border-blue-100 text-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-4 mb-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs font-semibold ${
                          isUser ? 'text-[#A7F3D0]' : 'text-[#1E3A8A]'
                        }`}
                      >
                        {isUser ? 'You' : 'SpeakBuddy'}
                      </span>
                      {!isUser && msg.source === 'gemini' && (
                        <span className="text-[11px] text-emerald-700 font-medium">
                          · Live Gemini AI
                        </span>
                      )}
                      {!isUser && msg.source === 'fallback' && (
                        <span className="text-[11px] text-amber-700 font-medium">
                          · Simulated Offline Fallback
                        </span>
                      )}
                    </div>
                    {!isUser && (
                      <button
                        type="button"
                        onClick={() => void handleSpeakAloud(msg.id, msg.text)}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-[#1E3A8A] transition-colors"
                        title="Listen with Gemini voice"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>{speakingMsgId === msg.id ? 'Playing...' : 'Listen'}</span>
                      </button>
                    )}
                  </div>
                  <p>{msg.text}</p>
                </div>

                {/* 💡 Smart Feedback Card */}
                {!isUser && fb && (
                  <div className="mt-2 max-w-2xl w-full rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] p-4 text-xs text-emerald-950 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-sm text-emerald-950">
                        💡 Smart Feedback
                      </span>
                      <span className="text-emerald-800 font-medium">
                        {msg.source === 'fallback'
                          ? 'Offline Fallback Note'
                          : fb.hasCorrection
                            ? 'Gentle Polish'
                            : 'Natural Phrasing'}
                      </span>
                    </div>

                    <p className="text-emerald-900 leading-relaxed">{fb.praise}</p>

                    {fb.hasCorrection && fb.originalPhrase && fb.improvedPhrase && (
                      <div className="pt-2 border-t border-[#A7F3D0]/80 space-y-1">
                        <div className="text-emerald-900">
                          <span className="text-slate-500">You said: </span>
                          <span className="line-through text-slate-600">
                            “{fb.originalPhrase}”
                          </span>
                        </div>
                        <div className="text-emerald-950 font-medium">
                          <span className="text-emerald-700">Try instead: </span>
                          “{fb.improvedPhrase}”
                        </div>
                        {fb.grammarNote && (
                          <p className="text-emerald-800/90 pt-0.5">{fb.grammarNote}</p>
                        )}
                      </div>
                    )}

                    {upgrade && (
                      <div className="pt-2 border-t border-[#A7F3D0]/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div>
                          <div className="font-semibold text-emerald-950">
                            Vocabulary Upgrade:{' '}
                            <span className="text-[#1E3A8A]">{upgrade.word}</span>{' '}
                            <span className="font-mono text-[11px] font-normal text-emerald-800">
                              {upgrade.pronunciation}
                            </span>
                          </div>
                          <div className="text-emerald-900 mt-0.5">{upgrade.meaning}</div>
                          <div className="text-emerald-800 italic mt-0.5">
                            “{upgrade.example}”
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={Boolean(alreadySaved)}
                          onClick={() =>
                            onSaveVocabularyWord({
                              word: upgrade.word,
                              pronunciation: upgrade.pronunciation,
                              definition: upgrade.meaning,
                              example: upgrade.example,
                              category: scenario,
                            })
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition-colors whitespace-nowrap ${
                            alreadySaved
                              ? 'bg-white/70 text-emerald-800 border border-[#A7F3D0]'
                              : 'bg-[#10B981] hover:bg-emerald-600 text-white'
                          }`}
                        >
                          {alreadySaved ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              Saved
                            </>
                          ) : (
                            <>
                              <BookmarkPlus className="w-3.5 h-3.5" />
                              Save Word
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {sending && (
            <div className="flex items-start">
              <div className="rounded-2xl px-4 py-3 bg-[#F4F8FD] border border-blue-100 text-xs text-slate-600 flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#1E3A8A]" />
                <span>SpeakBuddy is thinking and preparing feedback...</span>
              </div>
            </div>
          )}

          <div ref={chatEndRef} />
        </div>

        {/* Starter Suggestions (shown when conversation is fresh) */}
        {currentMessages.length <= 2 && !sending && (
          <div className="px-6 py-2.5 border-t border-slate-100 bg-slate-50/60 flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-400">Quick starters:</span>
            {currentScenarioMeta.suggestions.map((sug, idx) => (
              <button
                key={idx}
                type="button"
                disabled={sending}
                onClick={() => void sendMessage(sug)}
                className="text-xs px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#1E3A8A] disabled:opacity-50 text-slate-700 transition-colors text-left"
              >
                {sug}
              </button>
            ))}
          </div>
        )}

        {/* Friendly Notice / Error with Explicit Retry or Fallback */}
        {notice && (
          <div
            className={`px-6 py-2.5 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
              notice.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-900'
                : notice.type === 'warning'
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-blue-50 border-blue-200 text-[#1E3A8A]'
            }`}
          >
            <div className="flex items-center gap-2">
              {notice.type === 'error' || notice.type === 'warning' ? (
                <AlertCircle
                  className={`w-4 h-4 shrink-0 ${
                    notice.type === 'error' ? 'text-red-600' : 'text-amber-600'
                  }`}
                />
              ) : (
                <Info className="w-4 h-4 text-[#1E3A8A] shrink-0" />
              )}
              <span>{notice.text}</span>
            </div>

            {notice.type === 'error' && notice.retryMessage && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={sending}
                  onClick={() =>
                    void sendMessage(notice.retryMessage, {
                      useFallback: false,
                      skipUserEcho: true,
                    })
                  }
                  className="px-2.5 py-1 rounded-lg bg-[#1E3A8A] text-white font-semibold hover:bg-[#172554] whitespace-nowrap"
                >
                  Retry Live Gemini
                </button>
                {notice.canUseFallback && (
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() =>
                      void sendMessage(notice.retryMessage, {
                        useFallback: true,
                        skipUserEcho: true,
                      })
                    }
                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-800 font-semibold hover:bg-slate-50 whitespace-nowrap"
                  >
                    Use Offline Fallback
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="p-4 border-t border-slate-200 flex items-center gap-2.5"
        >
          <button
            type="button"
            disabled={sending}
            onClick={handleToggleVoiceInput}
            className={`p-2.5 rounded-xl border transition-colors shrink-0 disabled:opacity-50 ${
              listening
                ? 'bg-red-50 border-red-300 text-red-600'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
            aria-label={listening ? 'Stop voice input' : 'Start voice input'}
            title={
              !voiceSupported
                ? 'Voice-to-text unavailable in this browser (type below)'
                : listening
                  ? 'Listening... click to stop'
                  : 'Speak with voice-to-text'
            }
          >
            {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (notice?.type === 'warning') setNotice(null);
            }}
            placeholder={
              listening
                ? 'Listening to your voice...'
                : voiceSupported
                  ? `Reply in "${scenario}" or click the mic to speak...`
                  : `Type your reply in "${scenario}"...`
            }
            className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
          />

          <button
            type="submit"
            disabled={!input.trim() || sending}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1E3A8A] hover:bg-[#172554] disabled:opacity-45 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            {sending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span className="hidden sm:inline">Sending...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Send</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
