import React, { useEffect, useRef, useState } from 'react';
import {
  Shuffle,
  Clock,
  Mic,
  Pause,
  Play,
  Square,
  RotateCcw,
  Send,
  Volume2,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Info,
} from 'lucide-react';
import { PRACTICE_TOPICS } from '../data/demoData';
import {
  DifficultyLevel,
  PracticeAttempt,
  PracticeTopic,
  TopicCategory,
} from '../types';
import { formatDuration, normalizeAttempt } from '../utils/storage';
import {
  INDIVIDUAL_PREP_SECONDS,
  INDIVIDUAL_SPEAKING_SECONDS,
  computeRemainingSeconds,
  getAuthoritativeNowMs,
  syncServerClock,
} from '../utils/serverClock';

interface SpeakingStudioViewProps {
  studentId: string;
  nextAttemptNumber: number;
  onAttemptSaved: (attempt: PracticeAttempt) => void;
}

const CATEGORIES: Array<'All' | TopicCategory> = [
  'All',
  'Education',
  'Technology',
  'Environment',
  'Society',
  'Daily Life',
  'Current Issues',
];

const DIFFICULTIES: Array<'All' | DifficultyLevel> = [
  'All',
  'Beginner',
  'Intermediate',
  'Advanced',
];

type RecorderStatus = 'idle' | 'recording' | 'paused' | 'stopped';
type MicAvailability = 'ready' | 'denied' | 'unsupported';
type StudioPhase = 'idle' | 'preparation' | 'speaking' | 'review';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionConstructor(): (new () => SpeechRecognitionLike) | null {
  try {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    return win.SpeechRecognition || win.webkitSpeechRecognition || null;
  } catch {
    return null;
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    try {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const base64 = result.includes(',') ? result.split(',')[1] : result;
        resolve(base64);
      };
      reader.onerror = () => reject(new Error('Failed to encode audio recording.'));
      reader.readAsDataURL(blob);
    } catch {
      reject(new Error('Failed to read audio recording.'));
    }
  });
}

function buildLocalFallbackAttempt(params: {
  studentId: string;
  attemptNumber: number;
  topic: PracticeTopic;
  durationSeconds: number;
  transcript: string;
}): PracticeAttempt {
  const cleanText = params.transcript.trim();
  const words = cleanText ? cleanText.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  const hasConnectors =
    /\b(however|therefore|moreover|because|although|firstly|finally|for instance)\b/i.test(
      cleanText
    );
  const fluencyScore = Math.min(92, Math.max(58, 60 + Math.round(wordCount / 3.5) + (hasConnectors ? 6 : 0)));
  const vocabularyScore = Math.min(92, Math.max(60, 62 + Math.round(wordCount / 4)));
  const grammarScore = Math.min(90, Math.max(60, 61 + (hasConnectors ? 8 : 3) + Math.round(wordCount / 6)));
  const pronunciationScore = Math.min(90, Math.max(62, 64 + Math.round(params.durationSeconds / 8)));
  const overallScore = Math.round(
    (fluencyScore + pronunciationScore + grammarScore + vocabularyScore) / 4
  );

  return {
    id: `att-${Date.now()}`,
    attemptNumber: params.attemptNumber,
    studentId: params.studentId,
    dateISO: new Date().toISOString(),
    topic: params.topic.title,
    category: params.topic.category,
    difficulty: params.topic.difficulty,
    durationSeconds: params.durationSeconds,
    overallScore,
    fluencyScore,
    pronunciationScore,
    grammarScore,
    vocabularyScore,
    proficiencyLevel:
      overallScore >= 85
        ? 'CEFR C1 · MUET Band 5'
        : overallScore >= 75
          ? 'CEFR B2+ · MUET Band 4.5'
          : 'CEFR B2 · MUET Band 4',
    transcript: cleanText || 'Voice recording submitted.',
    summary: `Good effort addressing "${params.topic.title}". Your ideas are clear, and adding specific examples with linking phrases will boost fluency further.`,
    strengths: [
      `Stayed focused on the ${params.topic.category.toLowerCase()} prompt.`,
      'Clear and understandable communication style.',
    ],
    areasForImprovement: [
      'Expand supporting reasons with a concrete example.',
      'Incorporate varied transition markers such as "Moreover" or "On the other hand".',
    ],
    actionableTips: [
      'Structure your next attempt using Point -> Reason -> Example.',
      'Review key topic terms in your Vocabulary Bank before re-recording.',
    ],
    isDemo: false,
  };
}

export const SpeakingStudioView: React.FC<SpeakingStudioViewProps> = ({
  studentId,
  nextAttemptNumber,
  onAttemptSaved,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'All' | TopicCategory>('All');
  const [selectedDifficulty, setSelectedDifficulty] = useState<'All' | DifficultyLevel>('All');
  const [selectedTopic, setSelectedTopic] = useState<PracticeTopic>(PRACTICE_TOPICS[0]);

  // Stage 6.1 Authoritative Timed Individual Speaking Phases
  const [studioPhase, setStudioPhase] = useState<StudioPhase>('idle');
  const [prepDeadlineMs, setPrepDeadlineMs] = useState<number | null>(null);
  const [prepSecondsLeft, setPrepSecondsLeft] = useState<number>(INDIVIDUAL_PREP_SECONDS);
  const [speakingDeadlineMs, setSpeakingDeadlineMs] = useState<number | null>(null);
  const [speakingSecondsLeft, setSpeakingSecondsLeft] = useState<number>(
    INDIVIDUAL_SPEAKING_SECONDS
  );

  // Recorder & audio state
  const [recorderStatus, setRecorderStatus] = useState<RecorderStatus>('idle');
  const [micAvailability, setMicAvailability] = useState<MicAvailability>(() => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      return 'unsupported';
    }
    return 'ready';
  });
  const [speechRecSupported] = useState<boolean>(() => Boolean(getSpeechRecognitionConstructor()));
  const [recordSeconds, setRecordSeconds] = useState<number>(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<string>('');
  const [interimTranscript, setInterimTranscript] = useState<string>('');
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [levelBars, setLevelBars] = useState<number[]>(new Array(18).fill(14));

  // Submission & transcription state
  const [transcribing, setTranscribing] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitNotice, setSubmitNotice] = useState<{
    type: 'warning' | 'error' | 'info';
    text: string;
    canUseFallback?: boolean;
  } | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const prepTransitionLockRef = useRef<boolean>(false);
  const speakingStopLockRef = useRef<boolean>(false);

  const filteredTopics = PRACTICE_TOPICS.filter((t) => {
    const catOk = selectedCategory === 'All' || t.category === selectedCategory;
    const diffOk = selectedDifficulty === 'All' || t.difficulty === selectedDifficulty;
    return catOk && diffOk;
  });

  const combinedTranscript = [transcript.trim(), interimTranscript.trim()]
    .filter(Boolean)
    .join(' ')
    .trim();

  const wordCount = combinedTranscript
    ? combinedTranscript.split(/\s+/).filter(Boolean).length
    : 0;

  const hasValidAudio = Boolean(audioBlob && audioBlob.size > 800);
  const hasValidInput = hasValidAudio || wordCount >= 3;

  // Sync server clock on mount for authoritative countdown drift correction
  useEffect(() => {
    void syncServerClock();
  }, []);

  // Authoritative 2:00 Preparation countdown -> auto-start 3:00 Speaking + MediaRecorder
  useEffect(() => {
    if (studioPhase !== 'preparation' || !prepDeadlineMs) return;
    prepTransitionLockRef.current = false;

    const tick = () => {
      const rem = computeRemainingSeconds(prepDeadlineMs, getAuthoritativeNowMs());
      setPrepSecondsLeft(rem);
      if (rem <= 0 && !prepTransitionLockRef.current) {
        prepTransitionLockRef.current = true;
        const startMs = getAuthoritativeNowMs();
        speakingStopLockRef.current = false;
        setPrepDeadlineMs(null);
        setSpeakingDeadlineMs(startMs + INDIVIDUAL_SPEAKING_SECONDS * 1000);
        setSpeakingSecondsLeft(INDIVIDUAL_SPEAKING_SECONDS);
        setStudioPhase('speaking');
        void handleStartRecording(true);
      }
    };

    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studioPhase, prepDeadlineMs]);

  // Authoritative 3:00 Speaking countdown -> auto-stop MediaRecorder at 0:00
  useEffect(() => {
    if (studioPhase !== 'speaking' || !speakingDeadlineMs) return;

    const tick = () => {
      const rem = computeRemainingSeconds(speakingDeadlineMs, getAuthoritativeNowMs());
      setSpeakingSecondsLeft(rem);
      if (rem <= 0 && !speakingStopLockRef.current) {
        speakingStopLockRef.current = true;
        handleStopRecording();
        setSpeakingDeadlineMs(null);
        setStudioPhase('review');
      }
    };

    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studioPhase, speakingDeadlineMs]);

  // Recording elapsed duration timer
  useEffect(() => {
    if (recorderStatus !== 'recording') return;
    const id = window.setInterval(() => {
      setRecordSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [recorderStatus]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanupAudioResources();
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cleanupAudioResources = () => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        audioCtxRef.current.close().catch(() => {});
      } catch {
        // Ignore
      }
      audioCtxRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }
    if (streamRef.current) {
      try {
        streamRef.current.getTracks().forEach((track) => track.stop());
      } catch {
        // Ignore
      }
      streamRef.current = null;
    }
    setLevelBars(new Array(18).fill(14));
  };

  const handleRandomTopic = () => {
    if (studioPhase === 'preparation' || studioPhase === 'speaking' || submitting) return;
    const pool = filteredTopics.length > 0 ? filteredTopics : PRACTICE_TOPICS;
    const others = pool.filter((t) => t.id !== selectedTopic.id);
    const chosen = (others.length > 0 ? others : pool)[
      Math.floor(Math.random() * (others.length > 0 ? others.length : pool.length))
    ];
    setSelectedTopic(chosen);
    setPrepDeadlineMs(null);
    setPrepSecondsLeft(INDIVIDUAL_PREP_SECONDS);
    setSpeakingDeadlineMs(null);
    setSpeakingSecondsLeft(INDIVIDUAL_SPEAKING_SECONDS);
    setStudioPhase('idle');
  };

  const handleStartTimedPrep = async () => {
    if (submitting || studioPhase === 'speaking') return;
    handleResetRecording();
    const { serverNowMs } = await syncServerClock(true);
    setPrepDeadlineMs(serverNowMs + INDIVIDUAL_PREP_SECONDS * 1000);
    setPrepSecondsLeft(INDIVIDUAL_PREP_SECONDS);
    setSpeakingDeadlineMs(null);
    setSpeakingSecondsLeft(INDIVIDUAL_SPEAKING_SECONDS);
    setStudioPhase('preparation');
  };

  const handleSkipPrepStartSpeaking = async () => {
    if (submitting) return;
    const { serverNowMs } = await syncServerClock(false);
    speakingStopLockRef.current = false;
    setPrepDeadlineMs(null);
    setPrepSecondsLeft(0);
    setSpeakingDeadlineMs(serverNowMs + INDIVIDUAL_SPEAKING_SECONDS * 1000);
    setSpeakingSecondsLeft(INDIVIDUAL_SPEAKING_SECONDS);
    setStudioPhase('speaking');
    await handleStartRecording(true);
  };

  const startVisualizer = (stream: MediaStream) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        try {
          analyser.getByteFrequencyData(dataArray);
          const bars = Array.from({ length: 18 }, (_, i) => {
            const val = dataArray[i % dataArray.length] ?? 0;
            return Math.max(12, Math.min(100, Math.round((val / 255) * 100)));
          });
          setLevelBars(bars);
          animFrameRef.current = requestAnimationFrame(tick);
        } catch {
          // Stop frame loop silently
        }
      };
      tick();
    } catch {
      // Visualizer optional
    }
  };

  const startSpeechRecognition = () => {
    const SpeechRec = getSpeechRecognitionConstructor();
    if (!SpeechRec) return;
    try {
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-US';
      rec.onresult = (event) => {
        try {
          let finalAdd = '';
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const res = event.results[i];
            const textChunk = res?.[0]?.transcript ?? '';
            if (res.isFinal) {
              finalAdd += textChunk + ' ';
            } else {
              interim += textChunk;
            }
          }
          if (finalAdd.trim()) {
            setTranscript((prev) =>
              prev ? `${prev.trim()} ${finalAdd.trim()}` : finalAdd.trim()
            );
          }
          setInterimTranscript(interim);
        } catch {
          // Ignore partial speech event errors
        }
      };
      rec.onerror = (evt) => {
        const errCode = evt?.error;
        if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
          setMicNotice(
            'Live speech-to-text is blocked by browser permissions. Your audio is still recording—or type directly in the transcript box below.'
          );
        }
      };
      rec.onend = () => {
        recognitionRef.current = null;
      };
      rec.start();
      recognitionRef.current = rec;
    } catch {
      // SpeechRecognition unsupported or blocked; MediaRecorder + manual transcript still work
    }
  };

  const handleStartRecording = async (fromTimedPhase = false) => {
    if (submitting) return;
    setSubmitNotice(null);
    setMicNotice(null);
    setPrepDeadlineMs(null);

    if (!fromTimedPhase && studioPhase !== 'speaking') {
      speakingStopLockRef.current = false;
      const startMs = getAuthoritativeNowMs();
      setSpeakingDeadlineMs(startMs + INDIVIDUAL_SPEAKING_SECONDS * 1000);
      setSpeakingSecondsLeft(INDIVIDUAL_SPEAKING_SECONDS);
      setStudioPhase('speaking');
    }

    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }
    setAudioBlob(null);
    audioChunksRef.current = [];
    setRecordSeconds(0);

    try {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function' ||
        typeof MediaRecorder === 'undefined'
      ) {
        setMicAvailability('unsupported');
        setMicNotice(
          'Audio recording is not supported in this browser. Type your speaking response directly in the transcript box below for full AI assessment.'
        );
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      setMicAvailability('ready');

      let preferredMime = '';
      try {
        if (MediaRecorder.isTypeSupported('audio/webm')) {
          preferredMime = 'audio/webm';
        } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
          preferredMime = 'audio/mp4';
        }
      } catch {
        preferredMime = '';
      }

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        cleanupAudioResources();
        setRecorderStatus('idle');
        setMicNotice(
          'Your browser interrupted audio recording. Please type or edit your response in the transcript box below.'
        );
      };

      recorder.onstop = () => {
        try {
          const mime = recorder.mimeType || 'audio/webm';
          const blob = new Blob(audioChunksRef.current, { type: mime });
          if (blob.size > 0) {
            setAudioBlob(blob);
            setAudioUrl(URL.createObjectURL(blob));
            if (blob.size > 800 && !transcript.trim()) {
              void transcribeAudioWithGemini(blob);
            }
          }
        } catch {
          setMicNotice('Could not finalize audio playback, but you can submit your transcript below.');
        } finally {
          cleanupAudioResources();
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecorderStatus('recording');
      startVisualizer(stream);
      startSpeechRecognition();
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      const isDenied = name === 'NotAllowedError' || name === 'PermissionDeniedError';
      setMicAvailability(isDenied ? 'denied' : 'unsupported');
      setMicNotice(
        isDenied
          ? 'Microphone permission was denied. Allow mic access in your browser settings or type your response in the transcript box below.'
          : 'Microphone was unavailable. You can type your speaking response directly in the transcript box below.'
      );
      setRecorderStatus('idle');
    }
  };

  const handlePauseResume = () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;

    try {
      if (recorderStatus === 'recording' && recorder.state === 'recording') {
        recorder.pause();
        if (recognitionRef.current) {
          try {
            recognitionRef.current.stop();
          } catch {
            // ignore
          }
        }
        setRecorderStatus('paused');
      } else if (recorderStatus === 'paused' && recorder.state === 'paused') {
        recorder.resume();
        startSpeechRecognition();
        setRecorderStatus('recording');
      }
    } catch {
      setMicNotice('Could not pause/resume recording. You can stop and submit or edit your transcript.');
    }
  };

  const handleStopRecording = () => {
    try {
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        recorder.stop();
      } else {
        cleanupAudioResources();
      }
    } catch {
      cleanupAudioResources();
    }
    setInterimTranscript('');
    setRecorderStatus('stopped');
    setSpeakingDeadlineMs(null);
    setStudioPhase((prev) => (prev === 'speaking' ? 'review' : prev));
  };

  const handleResetRecording = () => {
    if (submitting) return;
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch {
      // ignore
    }
    cleanupAudioResources();
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }
    setAudioBlob(null);
    setRecordSeconds(0);
    setTranscript('');
    setInterimTranscript('');
    setRecorderStatus('idle');
    setSubmitNotice(null);
    setPrepDeadlineMs(null);
    setPrepSecondsLeft(INDIVIDUAL_PREP_SECONDS);
    setSpeakingDeadlineMs(null);
    setSpeakingSecondsLeft(INDIVIDUAL_SPEAKING_SECONDS);
    setStudioPhase('idle');
  };

  const transcribeAudioWithGemini = async (blob: Blob, overwrite = false) => {
    if (transcribing || blob.size <= 800) return;
    setTranscribing(true);
    setMicNotice(null);
    try {
      const audioBase64 = await blobToBase64(blob);
      const response = await fetch('/api/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          audioMimeType: blob.type || 'audio/webm',
        }),
      });
      let data: Record<string, unknown> | null = null;
      try {
        data = (await response.json()) as Record<string, unknown>;
      } catch {
        data = null;
      }

      if (!response.ok || !data || typeof data.transcript !== 'string') {
        const errMsg =
          data && typeof data.error === 'string'
            ? data.error
            : 'Audio transcription via Gemini failed. You can still type your transcript below or submit the audio directly.';
        setMicNotice(errMsg);
        return;
      }

      const nextTranscript = String(data.transcript);
      setInterimTranscript('');
      setTranscript((prev) => (overwrite || !prev.trim() ? nextTranscript : prev));
    } catch {
      setMicNotice(
        'Could not reach the Gemini transcription service. You can type your response below or submit the recording directly.'
      );
    } finally {
      setTranscribing(false);
    }
  };

  const handleSubmitAssessment = async (useFallback = false) => {
    if (submitting) return;

    if (!hasValidInput) {
      setSubmitNotice({
        type: 'warning',
        text: 'Please capture an audio recording or enter at least 3 spoken words before submitting for AI assessment.',
      });
      return;
    }

    setSubmitting(true);
    setSubmitNotice(null);

    const estimatedDuration =
      recordSeconds > 0
        ? recordSeconds
        : Math.max(15, Math.round(wordCount * 0.45));

    try {
      let audioBase64: string | undefined;
      let audioMimeType: string | undefined;

      if (!useFallback && hasValidAudio && audioBlob) {
        try {
          audioBase64 = await blobToBase64(audioBlob);
          audioMimeType = audioBlob.type || 'audio/webm';
        } catch {
          // Proceed with transcript if base64 fails
        }
      }

      const response = await fetch('/api/assess', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: selectedTopic.title,
          category: selectedTopic.category,
          difficulty: selectedTopic.difficulty,
          durationSeconds: estimatedDuration,
          transcript: combinedTranscript,
          audioBase64,
          audioMimeType,
          useFallback,
        }),
      });

      let data: Record<string, unknown> | null = null;
      try {
        data = (await response.json()) as Record<string, unknown>;
      } catch {
        data = null;
      }

      if (!response.ok || !data) {
        const errorText =
          data && typeof data.error === 'string'
            ? data.error
            : 'Unable to reach the Gemini speaking assessment service right now. Please try again.';
        setSubmitNotice({
          type: response.status === 400 ? 'warning' : 'error',
          text: errorText,
          canUseFallback: data?.canUseFallback !== false && response.status !== 400,
        });
        return;
      }

      const normalized = normalizeAttempt(
        {
          id: `att-${Date.now()}`,
          attemptNumber: nextAttemptNumber,
          studentId,
          dateISO: new Date().toISOString(),
          topic: selectedTopic.title,
          category: selectedTopic.category,
          difficulty: selectedTopic.difficulty,
          durationSeconds: estimatedDuration,
          overallScore: data.overallScore,
          fluencyScore: data.fluencyScore,
          pronunciationScore: data.pronunciationScore,
          grammarScore: data.grammarScore,
          vocabularyScore: data.vocabularyScore,
          proficiencyLevel: data.proficiencyLevel,
          transcript: data.transcript || combinedTranscript,
          summary: data.summary,
          strengths: data.strengths,
          areasForImprovement: data.areasForImprovement,
          actionableTips: data.actionableTips,
          isDemo: false,
          source: data.source === 'fallback' || data.fallbackMode ? 'fallback' : 'gemini',
        },
        nextAttemptNumber
      );

      if (normalized) {
        onAttemptSaved(normalized);
        handleResetRecording();
        if (normalized.source === 'fallback') {
          setSubmitNotice({
            type: 'info',
            text: 'Saved using Simulated Offline Fallback (not live Gemini AI).',
          });
        }
      }
    } catch {
      if (useFallback) {
        const fallback = buildLocalFallbackAttempt({
          studentId,
          attemptNumber: nextAttemptNumber,
          topic: selectedTopic,
          durationSeconds: estimatedDuration,
          transcript: combinedTranscript,
        });
        onAttemptSaved({ ...fallback, source: 'fallback' });
        handleResetRecording();
        setSubmitNotice({
          type: 'info',
          text: 'Saved using Simulated Offline Fallback (not live Gemini AI).',
        });
      } else {
        setSubmitNotice({
          type: 'error',
          text: 'Network connection failed while contacting Gemini AI. Check your connection and retry, or use an offline fallback preview.',
          canUseFallback: true,
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const micStatusLabel =
    recorderStatus === 'recording'
      ? 'Recording live'
      : recorderStatus === 'paused'
        ? 'Recording paused'
        : micAvailability === 'denied'
          ? 'Mic blocked · Text fallback ready'
          : micAvailability === 'unsupported'
            ? 'Mic unavailable · Text fallback ready'
            : speechRecSupported
              ? 'Mic & live transcript ready'
              : 'Mic ready · Type transcript optional';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs text-slate-500 mb-1">
            Speaking Practice & Recording Studio · Attempt #{nextAttemptNumber}
          </div>
          <h1 className="text-2xl font-display font-bold text-slate-900">
            Practice Studio
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Pick a topic, take a quick prep moment, record your response, and get instant Gemini AI scoring.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRandomTopic}
          disabled={submitting}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#ECFDF5] hover:bg-[#D1FAE5] disabled:opacity-50 border border-[#A7F3D0] text-emerald-950 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <Shuffle className="w-4 h-4 text-[#10B981]" />
          Random Topic
        </button>
      </div>

      {/* Main 2-Zone Studio Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Zone: Topic Selector */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 flex flex-col">
          <h2 className="text-base font-display font-bold text-slate-900 mb-3">
            1. Choose a Speaking Topic
          </h2>

          {/* Category Filter */}
          <div className="flex flex-wrap gap-1.5 mb-3">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  selectedCategory === cat
                    ? 'bg-[#1E3A8A] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Difficulty Segmented Filter */}
          <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100 mb-4">
            {DIFFICULTIES.map((diff) => (
              <button
                key={diff}
                type="button"
                onClick={() => setSelectedDifficulty(diff)}
                className={`py-1.5 px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  selectedDifficulty === diff
                    ? 'bg-white text-[#1E3A8A] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {diff}
              </button>
            ))}
          </div>

          {/* Topic List */}
          <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
            {filteredTopics.length === 0 ? (
              <div className="text-sm text-slate-500 py-8 text-center">
                No topics match that filter. Try switching difficulty to All.
              </div>
            ) : (
              filteredTopics.map((topic) => {
                const active = topic.id === selectedTopic.id;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => {
                      if (studioPhase === 'preparation' || studioPhase === 'speaking' || submitting) {
                        return;
                      }
                      setSelectedTopic(topic);
                      setPrepDeadlineMs(null);
                      setPrepSecondsLeft(INDIVIDUAL_PREP_SECONDS);
                      setSpeakingDeadlineMs(null);
                      setSpeakingSecondsLeft(INDIVIDUAL_SPEAKING_SECONDS);
                      setStudioPhase('idle');
                    }}
                    className={`w-full text-left p-3.5 rounded-xl border transition-colors ${
                      active
                        ? 'bg-[#F4F8FD] border-[#1E3A8A]'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-1">
                      <span>
                        {topic.category} · {topic.difficulty}
                      </span>
                      <span className="font-mono tabular-nums">
                        ~{topic.recommendedSeconds}s
                      </span>
                    </div>
                    <div
                      className={`text-sm font-semibold ${
                        active ? 'text-[#1E3A8A]' : 'text-slate-900'
                      }`}
                    >
                      {topic.title}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Zone: Prompt, Prep Timer & Audio Studio */}
        <div className="lg:col-span-7 space-y-6">
          {/* Active Prompt Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="text-xs text-slate-500">
                {selectedTopic.category} · {selectedTopic.difficulty} · Target{' '}
                <span className="font-mono tabular-nums">
                  {selectedTopic.recommendedSeconds}s
                </span>
              </div>
              <div className="text-xs font-medium text-[#10B981]">
                Prompt Ready
              </div>
            </div>

            <h2 className="text-xl font-display font-bold text-slate-900">
              {selectedTopic.title}
            </h2>
            <p className="mt-2 text-sm text-slate-700 leading-relaxed">
              {selectedTopic.prompt}
            </p>

            <div className="mt-4 pt-4 border-t border-slate-100">
              <div className="text-xs font-semibold text-slate-500 mb-2">
                Guiding Points
              </div>
              <ul className="space-y-1.5">
                {selectedTopic.guidingPoints.map((pt, idx) => (
                  <li key={idx} className="text-sm text-slate-600 flex items-start gap-2">
                    <span className="text-[#10B981] font-bold">·</span>
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Authoritative 2:00 Prep -> 3:00 Speaking Timed Session Bar */}
            <div className="mt-5 pt-4 border-t border-slate-100 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-[#F4F8FD] text-[#1E3A8A]">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">
                      {studioPhase === 'speaking'
                        ? 'Speaking Time Remaining (Auto-stops at 0:00)'
                        : studioPhase === 'preparation'
                          ? 'Preparation Countdown (2:00 -> Auto-starts Speaking)'
                          : 'MUET Individual Timed Session (2:00 Prep · 3:00 Speak)'}
                    </div>
                    <div className="text-lg font-mono font-bold text-slate-900 tabular-nums">
                      {studioPhase === 'speaking'
                        ? formatDuration(speakingSecondsLeft)
                        : formatDuration(prepSecondsLeft)}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {studioPhase === 'idle' || studioPhase === 'review' ? (
                    <>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleStartTimedPrep()}
                        className="px-3.5 py-2 rounded-xl bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-[#172554] transition-colors whitespace-nowrap"
                      >
                        Start 2:00 Prep
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleSkipPrepStartSpeaking()}
                        className="px-3 py-2 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-emerald-950 text-xs font-semibold hover:bg-[#D1FAE5] transition-colors whitespace-nowrap"
                      >
                        Skip Prep → Start 3:00 Speaking
                      </button>
                    </>
                  ) : studioPhase === 'preparation' ? (
                    <button
                      type="button"
                      onClick={() => void handleSkipPrepStartSpeaking()}
                      className="px-3.5 py-2 rounded-xl bg-[#10B981] hover:bg-emerald-600 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                    >
                      Skip Prep → Start Speaking Now
                    </button>
                  ) : (
                    <span className="px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                      Speaking Phase Active
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Audio Recorder & Transcript Fallback Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-display font-bold text-slate-900">
                  2. Record & Submit Response
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {micStatusLabel}
                </p>
              </div>
              <div className="flex items-center gap-4 shrink-0 text-right">
                {studioPhase === 'speaking' && (
                  <div>
                    <div className="text-xs text-red-500 font-medium">Remaining</div>
                    <div className="text-xl font-mono font-bold text-red-600 tabular-nums">
                      {formatDuration(speakingSecondsLeft)}
                    </div>
                  </div>
                )}
                <div>
                  <div className="text-xs text-slate-400">Elapsed</div>
                  <div className="text-xl font-mono font-bold text-[#1E3A8A] tabular-nums">
                    {formatDuration(recordSeconds)}
                  </div>
                </div>
              </div>
            </div>

            {/* Waveform Meter */}
            <div
              className="h-20 rounded-xl bg-[#F4F8FD] border border-blue-100 px-4 flex items-center justify-center gap-1.5"
              aria-label="Audio level visualizer"
            >
              {levelBars.map((bar, idx) => (
                <div
                  key={idx}
                  className={`w-1.5 rounded-full transition-all duration-75 ${
                    recorderStatus === 'recording'
                      ? 'bg-[#10B981]'
                      : recorderStatus === 'paused'
                        ? 'bg-amber-400'
                        : 'bg-[#1E3A8A]/25'
                  }`}
                  style={{
                    height: `${recorderStatus === 'recording' ? bar : 18}%`,
                  }}
                />
              ))}
            </div>

            {/* Recorder Action Controls */}
            <div className="flex flex-wrap items-center gap-2.5">
              {recorderStatus === 'idle' || recorderStatus === 'stopped' ? (
                <button
                  type="button"
                  disabled={submitting || studioPhase === 'preparation'}
                  onClick={() => void handleStartRecording(false)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1E3A8A] hover:bg-[#172554] disabled:opacity-50 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <Mic className="w-4 h-4 text-[#A7F3D0]" />
                  {studioPhase === 'speaking'
                    ? 'Start Microphone Now'
                    : recorderStatus === 'stopped'
                      ? 'Re-record'
                      : 'Record Now'}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handlePauseResume}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    {recorderStatus === 'recording' ? (
                      <>
                        <Pause className="w-4 h-4" />
                        Pause
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4" />
                        Resume
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleStopRecording}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    <Square className="w-4 h-4 fill-current" />
                    Stop
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={handleResetRecording}
                disabled={submitting || (recorderStatus === 'idle' && !transcript && !audioBlob)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 text-sm font-medium transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                Reset
              </button>

              {recorderStatus === 'recording' && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 ml-auto">
                  <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse" />
                  Recording live
                </span>
              )}
              {hasValidAudio && recorderStatus === 'stopped' && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 ml-auto">
                  <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                  Audio captured ({Math.round((audioBlob?.size ?? 0) / 1024)} KB)
                </span>
              )}
            </div>

            {/* Replay Audio Player + Gemini Transcribe */}
            {audioUrl && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex items-center gap-2 shrink-0">
                  <Volume2 className="w-4 h-4 text-[#1E3A8A] shrink-0" />
                  <span className="text-xs font-medium text-slate-700 whitespace-nowrap">
                    Replay Recording
                  </span>
                </div>
                <audio controls src={audioUrl} className="w-full h-8" />
                {audioBlob && (
                  <button
                    type="button"
                    disabled={transcribing || submitting}
                    onClick={() => void transcribeAudioWithGemini(audioBlob, true)}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#1E3A8A] text-xs font-semibold text-[#1E3A8A] disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {transcribing ? 'Transcribing...' : 'Transcribe with Gemini'}
                  </button>
                )}
              </div>
            )}

            {micNotice && (
              <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{micNotice}</span>
              </div>
            )}

            {/* Editable Transcript / Written Fallback Input */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="studio-transcript"
                  className="text-xs font-semibold text-slate-700"
                >
                  Spoken Transcript / Direct Text Input
                </label>
                <span className="text-xs text-slate-400 font-mono tabular-nums">
                  {transcribing ? 'Transcribing audio... · ' : ''}
                  {wordCount} {wordCount === 1 ? 'word' : 'words'}
                </span>
              </div>
              <textarea
                id="studio-transcript"
                rows={4}
                value={
                  interimTranscript
                    ? `${transcript}${transcript ? ' ' : ''}${interimTranscript}`
                    : transcript
                }
                onChange={(e) => {
                  setInterimTranscript('');
                  setTranscript(e.target.value);
                  if (submitNotice?.type === 'warning') {
                    setSubmitNotice(null);
                  }
                }}
                placeholder="Speak into your microphone or type/edit your speaking response directly here..."
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
              />
            </div>

            {submitNotice && (
              <div
                className={`p-3.5 rounded-xl border text-xs space-y-2.5 ${
                  submitNotice.type === 'error'
                    ? 'bg-red-50 border-red-200 text-red-900'
                    : submitNotice.type === 'warning'
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-blue-50 border-blue-200 text-[#1E3A8A]'
                }`}
              >
                <div className="flex items-start gap-2">
                  {submitNotice.type === 'error' || submitNotice.type === 'warning' ? (
                    <AlertCircle
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        submitNotice.type === 'error' ? 'text-red-600' : 'text-amber-600'
                      }`}
                    />
                  ) : (
                    <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#1E3A8A]" />
                  )}
                  <span>{submitNotice.text}</span>
                </div>
                {submitNotice.type === 'error' && (
                  <div className="flex flex-wrap items-center gap-2 pl-6">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleSubmitAssessment(false)}
                      className="px-3 py-1.5 rounded-lg bg-[#1E3A8A] text-white font-semibold hover:bg-[#172554] transition-colors whitespace-nowrap"
                    >
                      Retry Live Gemini
                    </button>
                    {submitNotice.canUseFallback && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleSubmitAssessment(true)}
                        className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-800 font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap"
                      >
                        Use Offline Fallback Evaluation
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Submit Button */}
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <span className="text-xs text-slate-400">
                {recorderStatus === 'recording'
                  ? 'Stop recording to submit.'
                  : !hasValidInput
                    ? 'Record audio or type your response to enable scoring.'
                    : 'Ready for instant AI scoring.'}
              </span>
              <button
                type="button"
                disabled={submitting || recorderStatus === 'recording'}
                onClick={() => void handleSubmitAssessment(false)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#10B981] hover:bg-emerald-600 disabled:opacity-50 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Scoring with AI...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    Submit for AI Assessment
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
