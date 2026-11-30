import React, { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Flame, Trophy } from 'lucide-react';
import { ActivityDaySummary, getKuchingDateKey } from '../utils/storage';

interface ActivityCalendarProps {
  activityMap: Record<string, ActivityDaySummary>;
  currentStreak: number;
  longestStreak: number;
  totalActiveDays: number;
  loading?: boolean;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function getMonthLabel(year: number, monthIndex: number): string {
  try {
    return new Date(Date.UTC(year, monthIndex, 1)).toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  } catch {
    return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  }
}

export const ActivityCalendar: React.FC<ActivityCalendarProps> = ({
  activityMap,
  currentStreak,
  longestStreak,
  totalActiveDays,
  loading = false,
}) => {
  const todayKuching = getKuchingDateKey();
  const [todayYear, todayMonth] = todayKuching.split('-').map(Number);

  const [viewYear, setViewYear] = useState<number>(todayYear);
  const [viewMonth, setViewMonth] = useState<number>((todayMonth || 1) - 1);
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKuching);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    const isAtCurrentMonth = viewYear === todayYear && viewMonth === (todayMonth || 1) - 1;
    if (isAtCurrentMonth) return;
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const calendarCells = useMemo(() => {
    const firstDayUtc = new Date(Date.UTC(viewYear, viewMonth, 1));
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
    // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
    const startOffset = (firstDayUtc.getUTCDay() + 6) % 7;

    const cells: Array<{
      dateKey: string | null;
      dayNum: number | null;
      summary: ActivityDaySummary | null;
      isToday: boolean;
      isFuture: boolean;
    }> = [];

    for (let i = 0; i < startOffset; i += 1) {
      cells.push({
        dateKey: null,
        dayNum: null,
        summary: null,
        isToday: false,
        isFuture: false,
      });
    }

    const ymPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateKey = `${ymPrefix}-${String(day).padStart(2, '0')}`;
      const summary = activityMap[dateKey] ?? null;
      cells.push({
        dateKey,
        dayNum: day,
        summary,
        isToday: dateKey === todayKuching,
        isFuture: dateKey > todayKuching,
      });
    }

    return cells;
  }, [activityMap, todayKuching, viewMonth, viewYear]);

  const monthActiveCount = useMemo(() => {
    const prefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`;
    return Object.values(activityMap).filter(
      (item) => item.dateKey.startsWith(prefix) && item.totalCount > 0
    ).length;
  }, [activityMap, viewMonth, viewYear]);

  const selectedSummary = activityMap[selectedDateKey] ?? null;
  const isCurrentMonthView =
    viewYear === todayYear && viewMonth === (todayMonth || 1) - 1;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-[#10B981] flex items-center gap-1.5 mb-1">
            <CalendarIcon className="w-3.5 h-3.5" />
            <span>Speaking Activity Calendar · Asia/Kuching (UTC+8)</span>
          </div>
          <h2 className="text-lg font-display font-bold text-slate-900">
            Daily Speaking Streak & Activity Heatmap
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Tracks completed individual recordings and assessed group speaking sessions per day.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 flex items-center gap-2">
            <Flame className="w-4 h-4 text-amber-500" />
            <div>
              <div className="text-[10px] font-semibold text-amber-900">Current</div>
              <div className="text-sm font-mono font-bold text-amber-950 tabular-nums">
                {currentStreak}d
              </div>
            </div>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#10B981]" />
            <div>
              <div className="text-[10px] font-semibold text-emerald-900">Longest</div>
              <div className="text-sm font-mono font-bold text-emerald-950 tabular-nums">
                {longestStreak}d
              </div>
            </div>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-[#F4F8FD] border border-blue-100">
            <div className="text-[10px] font-semibold text-slate-500">Active Days</div>
            <div className="text-sm font-mono font-bold text-[#1E3A8A] tabular-nums">
              {totalActiveDays}
            </div>
          </div>
        </div>
      </div>

      {/* Month Navigation */}
      <div className="flex items-center justify-between border-t border-slate-100 pt-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrevMonth}
            className="p-2 rounded-lg border border-slate-200 hover:border-[#1E3A8A] text-slate-600 hover:text-[#1E3A8A] transition-colors"
            aria-label="Previous month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-display font-bold text-slate-900 min-w-[140px] text-center">
            {getMonthLabel(viewYear, viewMonth)}
          </span>
          <button
            type="button"
            disabled={isCurrentMonthView}
            onClick={handleNextMonth}
            className="p-2 rounded-lg border border-slate-200 hover:border-[#1E3A8A] disabled:opacity-40 text-slate-600 hover:text-[#1E3A8A] transition-colors"
            aria-label="Next month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <span className="text-xs text-slate-500 font-mono tabular-nums">
          {monthActiveCount} active {monthActiveCount === 1 ? 'day' : 'days'} this month
        </span>
      </div>

      {loading ? (
        <div className="grid grid-cols-7 gap-2 animate-pulse">
          {Array.from({ length: 28 }, (_, i) => (
            <div key={i} className="h-11 rounded-xl bg-slate-100" />
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-semibold text-slate-400">
            {WEEKDAYS.map((wd) => (
              <div key={wd}>{wd}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-2">
            {calendarCells.map((cell, idx) => {
              if (!cell.dateKey || !cell.dayNum) {
                return <div key={`empty-${idx}`} className="h-11" />;
              }

              const count = cell.summary?.totalCount ?? 0;
              const isSelected = selectedDateKey === cell.dateKey;

              let tileClass = 'bg-slate-50 border-slate-200 text-slate-600';
              if (cell.isFuture) {
                tileClass = 'bg-white border-slate-100 text-slate-300';
              } else if (count >= 3) {
                tileClass = 'bg-[#10B981] border-[#059669] text-white font-bold';
              } else if (count === 2) {
                tileClass = 'bg-[#6EE7B7] border-[#34D399] text-emerald-950 font-bold';
              } else if (count === 1) {
                tileClass = 'bg-[#D1FAE5] border-[#A7F3D0] text-emerald-900 font-semibold';
              }

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  disabled={cell.isFuture}
                  onClick={() => setSelectedDateKey(cell.dateKey!)}
                  title={
                    cell.summary
                      ? `${cell.dateKey}: ${cell.summary.individualCount} individual, ${cell.summary.groupCount} group`
                      : `${cell.dateKey}: No speaking activity`
                  }
                  className={`h-11 rounded-xl border text-xs flex flex-col items-center justify-center transition-all relative ${tileClass} ${
                    isSelected ? 'ring-2 ring-[#1E3A8A] ring-offset-1' : ''
                  } ${cell.isToday && !isSelected ? 'border-[#1E3A8A]' : ''}`}
                >
                  <span className="font-mono tabular-nums">{cell.dayNum}</span>
                  {count > 0 && (
                    <span className="text-[9px] leading-none opacity-85 font-mono">
                      {count}×
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Selected Day Detail & Legend */}
      <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="text-slate-600">
          <span className="font-mono font-semibold text-[#1E3A8A]">{selectedDateKey}</span>
          {' · '}
          {selectedSummary ? (
            <span>
              <strong className="text-slate-900">{selectedSummary.totalCount}</strong>{' '}
              completed {selectedSummary.totalCount === 1 ? 'practice' : 'practices'} (
              {selectedSummary.individualCount} individual · {selectedSummary.groupCount} group)
            </span>
          ) : (
            <span className="text-slate-500">No completed speaking practices recorded on this day.</span>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 shrink-0">
          <span>Less</span>
          <span className="w-3.5 h-3.5 rounded bg-slate-100 border border-slate-200 inline-block" />
          <span className="w-3.5 h-3.5 rounded bg-[#D1FAE5] border border-[#A7F3D0] inline-block" />
          <span className="w-3.5 h-3.5 rounded bg-[#6EE7B7] border border-[#34D399] inline-block" />
          <span className="w-3.5 h-3.5 rounded bg-[#10B981] border border-[#059669] inline-block" />
          <span>More</span>
        </div>
      </div>
    </div>
  );
};
