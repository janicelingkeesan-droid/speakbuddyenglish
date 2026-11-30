import React from 'react';
import {
  Mic,
  UsersRound,
  MessageCircle,
  ArrowRight,
  Clock,
  Sparkles,
  Award,
} from 'lucide-react';
import { AppView } from '../types';

interface SpeakingHubViewProps {
  totalIndividual: number;
  totalGroup: number;
  onNavigate: (view: AppView) => void;
}

export const SpeakingHubView: React.FC<SpeakingHubViewProps> = ({
  totalIndividual,
  totalGroup,
  onNavigate,
}) => {
  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6">
        <div className="text-xs font-semibold text-[#10B981] mb-1">
          MUET & CEFR Speaking Practice Hub
        </div>
        <h1 className="text-2xl font-display font-bold text-slate-900">
          Choose Your Speaking Mode
        </h1>
        <p className="text-sm text-slate-600 mt-1 max-w-2xl">
          Practice solo MUET presentations, collaborate in peer group discussions, or warm up with your AI Speaking Buddy.
        </p>
      </div>

      {/* 3 Core Speaking Options */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* A. Individual Speaking */}
        <div className="bg-white rounded-2xl border border-slate-200 hover:border-[#1E3A8A]/40 shadow-xs p-6 flex flex-col justify-between transition-colors">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="w-11 h-11 rounded-2xl bg-[#1E3A8A] text-[#A7F3D0] flex items-center justify-center">
                <Mic className="w-5 h-5" />
              </div>
              <span className="text-xs font-mono font-semibold text-[#1E3A8A] bg-[#F4F8FD] border border-blue-100 px-2.5 py-1 rounded-lg tabular-nums">
                {totalIndividual} completed
              </span>
            </div>

            <h2 className="text-lg font-display font-bold text-slate-900">
              Individual Speaking
            </h2>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              Record solo responses across 12 curated MUET & CEFR prompts with Gemini audio transcription and structured scoring.
            </p>

            <div className="mt-4 pt-4 border-t border-slate-100 space-y-2 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                <span>Preparation & timed speaking recorder</span>
              </div>
              <div className="flex items-center gap-2">
                <Award className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0" />
                <span>Fluency, Pronunciation, Grammar & Vocabulary scores</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('practice')}
            className="mt-6 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1E3A8A] hover:bg-[#172554] text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <span>Start Individual Speaking</span>
            <ArrowRight className="w-4 h-4 text-[#A7F3D0]" />
          </button>
        </div>

        {/* B. Group Speaking */}
        <div className="bg-white rounded-2xl border border-slate-200 hover:border-[#10B981]/50 shadow-xs p-6 flex flex-col justify-between transition-colors">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="w-11 h-11 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#10B981] flex items-center justify-center">
                <UsersRound className="w-5 h-5" />
              </div>
              <span className="text-xs font-mono font-semibold text-emerald-900 bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-1 rounded-lg tabular-nums">
                {totalGroup} sessions
              </span>
            </div>

            <h2 className="text-lg font-display font-bold text-slate-900">
              Group Speaking
            </h2>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              Practice MUET Part 2 collaborative discussions with classmates, turn-taking feedback, and moderator prompts.
            </p>

            <div className="mt-4 pt-4 border-t border-slate-100 space-y-2 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <UsersRound className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                <span>Collaborative 3–4 student MUET discussion practice</span>
              </div>
              <div className="flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0" />
                <span>Contribution & teamwork evaluation</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('group')}
            className="mt-6 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <span>Open Group Speaking</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* C. AI Speaking Buddy */}
        <div className="bg-white rounded-2xl border border-slate-200 hover:border-[#1E3A8A]/40 shadow-xs p-6 flex flex-col justify-between transition-colors">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="w-11 h-11 rounded-2xl bg-[#F4F8FD] border border-blue-100 text-[#1E3A8A] flex items-center justify-center">
                <MessageCircle className="w-5 h-5" />
              </div>
              <span className="text-xs font-semibold text-[#1E3A8A] bg-[#F4F8FD] border border-blue-100 px-2.5 py-1 rounded-lg">
                Gemini Voice + Chat
              </span>
            </div>

            <h2 className="text-lg font-display font-bold text-slate-900">
              AI Speaking Buddy
            </h2>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              Warm up in low-pressure back-and-forth conversations with natural voice playback, grammar tips, and vocabulary upgrades.
            </p>

            <div className="mt-4 pt-4 border-t border-slate-100 space-y-2 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <MessageCircle className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                <span>Everyday Campus, MUET Discussion & Small Talk</span>
              </div>
              <div className="flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0" />
                <span>Save new words straight to your Vocabulary Bank</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('buddy')}
            className="mt-6 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#1E3A8A] bg-white hover:bg-[#F4F8FD] text-[#1E3A8A] text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <span>Chat with Buddy</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
