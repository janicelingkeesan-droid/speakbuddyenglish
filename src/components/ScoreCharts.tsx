import React, { useState } from 'react';
import { PracticeAttempt } from '../types';
import { formatShortDate } from '../utils/storage';

export type SkillLineKey =
  | 'overall'
  | 'fluency'
  | 'pronunciation'
  | 'grammar'
  | 'vocabulary';

interface ProgressionLineChartProps {
  attempts: PracticeAttempt[];
  activeSeries?: SkillLineKey[];
  height?: number;
  selectedAttemptId?: string | null;
  onSelectAttempt?: (attempt: PracticeAttempt) => void;
}

const SERIES_META: Record<
  SkillLineKey,
  { label: string; color: string; strokeWidth: number; dash?: string }
> = {
  overall: { label: 'Overall Score', color: '#1E3A8A', strokeWidth: 2.75 },
  fluency: { label: 'Fluency', color: '#10B981', strokeWidth: 2 },
  pronunciation: { label: 'Pronunciation', color: '#0284C7', strokeWidth: 2 },
  grammar: { label: 'Grammar', color: '#D97706', strokeWidth: 2 },
  vocabulary: { label: 'Vocabulary', color: '#6366F1', strokeWidth: 2 },
};

function getSeriesValue(attempt: PracticeAttempt, key: SkillLineKey): number {
  let raw: unknown;
  switch (key) {
    case 'overall':
      raw = attempt.overallScore;
      break;
    case 'fluency':
      raw = attempt.fluencyScore;
      break;
    case 'pronunciation':
      raw = attempt.pronunciationScore;
      break;
    case 'grammar':
      raw = attempt.grammarScore;
      break;
    case 'vocabulary':
      raw = attempt.vocabularyScore;
      break;
  }
  const num = Number(raw);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, num));
}

export const ProgressionLineChart: React.FC<ProgressionLineChartProps> = ({
  attempts,
  activeSeries = ['overall'],
  height = 250,
  selectedAttemptId,
  onSelectAttempt,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const safeAttempts = Array.isArray(attempts) ? attempts : [];
  const safeSeries =
    Array.isArray(activeSeries) && activeSeries.length > 0
      ? activeSeries
      : (['overall'] as SkillLineKey[]);

  if (safeAttempts.length === 0) {
    return (
      <div className="flex items-center justify-center h-48 text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
        Complete your first speaking practice to visualize your progression.
      </div>
    );
  }

  const width = 760;
  const padLeft = 42;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 36;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const yTicks = [40, 60, 80, 100];
  const minY = 30;
  const maxY = 100;

  const getX = (idx: number) => {
    if (safeAttempts.length === 1) return padLeft + plotW / 2;
    return padLeft + (idx / (safeAttempts.length - 1)) * plotW;
  };

  const getY = (val: number) => {
    const safeVal = Number.isFinite(val) ? val : 0;
    const clamped = Math.max(minY, Math.min(maxY, safeVal));
    return padTop + ((maxY - clamped) / (maxY - minY)) * plotH;
  };

  const primaryKey: SkillLineKey = safeSeries.includes('overall')
    ? 'overall'
    : safeSeries[0] ?? 'overall';

  const activeHoverIdx =
    hoveredIdx !== null && hoveredIdx < safeAttempts.length ? hoveredIdx : null;

  const hoveredAttempt = activeHoverIdx !== null ? safeAttempts[activeHoverIdx] : null;

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label="Speaking score progression chart across attempts"
      >
        <defs>
          <linearGradient id="sbOverallFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1E3A8A" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Horizontal grid lines */}
        {yTicks.map((tick) => {
          const y = getY(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#E2E8F0"
                strokeDasharray={tick === 100 ? undefined : '4 4'}
                strokeWidth="1"
              />
              <text
                x={padLeft - 10}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-400 text-[11px] font-mono tabular-nums"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* Area under overall score when overall is active */}
        {safeSeries.includes('overall') && safeAttempts.length > 1 && (
          <path
            d={
              safeAttempts
                .map(
                  (a, i) =>
                    `${i === 0 ? 'M' : 'L'} ${getX(i)} ${getY(getSeriesValue(a, 'overall'))}`
                )
                .join(' ') +
              ` L ${getX(safeAttempts.length - 1)} ${padTop + plotH} L ${getX(0)} ${padTop + plotH} Z`
            }
            fill="url(#sbOverallFill)"
          />
        )}

        {/* Active Hover vertical guide */}
        {activeHoverIdx !== null && (
          <line
            x1={getX(activeHoverIdx)}
            y1={padTop}
            x2={getX(activeHoverIdx)}
            y2={padTop + plotH}
            stroke="#CBD5E1"
            strokeWidth="1"
          />
        )}

        {/* Trend lines */}
        {safeSeries.map((seriesKey) => {
          const meta = SERIES_META[seriesKey];
          const pathD = safeAttempts
            .map((a, i) => `${i === 0 ? 'M' : 'L'} ${getX(i)} ${getY(getSeriesValue(a, seriesKey))}`)
            .join(' ');
          return (
            <path
              key={seriesKey}
              d={pathD}
              fill="none"
              stroke={meta.color}
              strokeWidth={meta.strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          );
        })}

        {/* Data nodes & X-axis labels */}
        {safeAttempts.map((attempt, idx) => {
          const x = getX(idx);
          const yPrimary = getY(getSeriesValue(attempt, primaryKey));
          const isSelected = selectedAttemptId === attempt.id;
          const isHovered = activeHoverIdx === idx;
          const showXLabel =
            safeAttempts.length <= 12 ||
            idx === 0 ||
            idx === safeAttempts.length - 1 ||
            idx % Math.ceil(safeAttempts.length / 8) === 0;

          return (
            <g key={attempt.id}>
              {showXLabel && (
                <text
                  x={x}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-slate-500 text-[11px] font-mono tabular-nums"
                >
                  #{attempt.attemptNumber}
                </text>
              )}

              {safeSeries.map((seriesKey) => {
                const cy = getY(getSeriesValue(attempt, seriesKey));
                const color = SERIES_META[seriesKey].color;
                return (
                  <circle
                    key={`${attempt.id}-${seriesKey}`}
                    cx={x}
                    cy={cy}
                    r={isSelected || isHovered ? 5.5 : 4}
                    fill={isSelected ? '#10B981' : '#FFFFFF'}
                    stroke={color}
                    strokeWidth={isSelected || isHovered ? 2.5 : 2}
                    className="transition-all duration-150 pointer-events-none"
                  />
                );
              })}

              {/* Invisible wide hit target for smooth hover & click */}
              <circle
                cx={x}
                cy={yPrimary}
                r={18}
                fill="transparent"
                className={onSelectAttempt ? 'cursor-pointer' : 'cursor-default'}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => onSelectAttempt?.(attempt)}
              />
            </g>
          );
        })}
      </svg>

      {/* Hover Tooltip */}
      {hoveredAttempt && activeHoverIdx !== null && (
        <div
          className="pointer-events-none absolute top-2 z-10 w-60 rounded-xl bg-slate-900 text-white p-3 shadow-lg text-xs"
          style={{
            left: `clamp(8px, calc(${(activeHoverIdx / Math.max(1, safeAttempts.length - 1)) * 100}% - 120px), calc(100% - 248px))`,
          }}
        >
          <div className="flex items-center justify-between text-slate-300 mb-1">
            <span className="font-mono tabular-nums">Attempt #{hoveredAttempt.attemptNumber}</span>
            <span>{formatShortDate(hoveredAttempt.dateISO)}</span>
          </div>
          <div className="font-medium text-white truncate mb-2">{hoveredAttempt.topic}</div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono tabular-nums text-[11px]">
            <div className="flex justify-between">
              <span className="text-slate-400">Overall</span>
              <span className="text-[#A7F3D0] font-semibold">
                {getSeriesValue(hoveredAttempt, 'overall')}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Fluency</span>
              <span>{getSeriesValue(hoveredAttempt, 'fluency')}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Pronunc.</span>
              <span>{getSeriesValue(hoveredAttempt, 'pronunciation')}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Grammar</span>
              <span>{getSeriesValue(hoveredAttempt, 'grammar')}</span>
            </div>
          </div>
          {onSelectAttempt && (
            <div className="mt-2 pt-1.5 border-t border-slate-700 text-[11px] text-[#A7F3D0]">
              Click point to inspect feedback
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface SkillBarChartProps {
  data: Array<{
    skill: string;
    classAvg: number;
    target: number;
  }>;
}

export const SkillComparisonBarChart: React.FC<SkillBarChartProps> = ({ data }) => {
  const safeData = Array.isArray(data) ? data : [];
  if (safeData.length === 0) {
    return (
      <div className="text-sm text-slate-500 py-8 text-center">
        No cohort skill data available yet.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {safeData.map((row) => {
        const safeAvg = Math.max(0, Math.min(100, Number(row.classAvg) || 0));
        const safeTarget = Math.max(0, Math.min(100, Number(row.target) || 75));
        return (
          <div key={row.skill} className="space-y-1.5">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-slate-800">{row.skill}</span>
              <div className="flex items-center gap-3 font-mono tabular-nums text-xs">
                <span className="text-[#1E3A8A] font-semibold">Class Avg: {safeAvg}%</span>
                <span className="text-slate-400">/</span>
                <span className="text-slate-500">Target: {safeTarget}%</span>
              </div>
            </div>
            <div className="relative h-3.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#1E3A8A] transition-all duration-300"
                style={{ width: `${safeAvg}%` }}
              />
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-[#10B981]"
                style={{ left: `${safeTarget}%` }}
                title={`Target benchmark: ${safeTarget}%`}
              />
            </div>
          </div>
        );
      })}
      <div className="flex items-center gap-5 pt-2 text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <span className="w-3 h-2.5 rounded-sm bg-[#1E3A8A] inline-block" />
          <span>Class Average</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-0.5 h-3.5 bg-[#10B981] inline-block" />
          <span>Cohort Target Benchmark (75%)</span>
        </div>
      </div>
    </div>
  );
};
