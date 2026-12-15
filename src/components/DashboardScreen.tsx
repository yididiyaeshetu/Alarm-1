import { useEffect, useState } from 'react';
import { AlarmClock, CheckCircle2, Flame, Mic, Pencil, Play, Trophy } from 'lucide-react';
import {
  calculateCurrentStreak,
  formatTime12Or24,
  getLevelProgress,
  getNextAlarmOccurrence,
  toLocalDateISO,
} from '../core/discipline';
import type { AppScreen, AppState } from '../types/beast';
import { BrandEmblem } from './BrandEmblem';

interface DashboardScreenProps {
  state: AppState;
  onActivateTomorrowAlarm: () => void;
  onToggleAlarm: (alarmId: string) => void;
  onQuickTimeChange: (alarmId: string, time: string) => void;
  onTestAlarm: () => void;
  onEditGoals: () => void;
  onNavigate: (screen: AppScreen) => void;
}

export function DashboardScreen({
  state,
  onActivateTomorrowAlarm,
  onToggleAlarm,
  onTestAlarm,
  onEditGoals,
  onNavigate,
}: DashboardScreenProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const todayISO = toLocalDateISO(now);
  const currentStreak = calculateCurrentStreak(state.history, todayISO);
  const levelProgress = getLevelProgress(state.xp);
  const nextOccurrence = getNextAlarmOccurrence(state.alarms, now);
  const primaryAlarm = state.alarms[0];

  const liveHours = String(now.getHours()).padStart(2, '0');
  const liveMins = String(now.getMinutes()).padStart(2, '0');
  const primaryArmed = primaryAlarm?.enabled ?? false;
  const formattedPrimary = primaryAlarm ? formatTime12Or24(primaryAlarm.time) : { main: '06:30', period: 'AM' };
  const activeMemo = state.voiceMemos.find((m) => m.id === state.activeMemoId) ?? null;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 pt-6 space-y-4">
      {/* Simple User Strip */}
      <section className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <BrandEmblem size="sm" className="rounded-full ring-1 ring-[#D6A84F]/60" />
          <div className="min-w-0">
            <h1 className="font-display text-base sm:text-lg font-bold text-white truncate">
              {state.profile.name || 'Legend'}
            </h1>
            <p className="text-xs text-[#D6A84F] truncate">
              {levelProgress.current.title}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onEditGoals}
          aria-label="Edit personal goals"
          className="min-h-[44px] min-w-[44px] rounded-full bg-[#1E1E1E] border border-[#D6A84F]/25 hover:border-[#D6A84F]/60 flex items-center justify-center text-white/80 cursor-pointer shrink-0"
        >
          <Pencil className="w-4 h-4" aria-hidden="true" />
        </button>
      </section>

      {/* Main Grid */}
      <section className="grid lg:grid-cols-2 gap-4">
        {/* Next Alarm Card with subtle luxury gold & orange glow */}
        <div className="relative overflow-hidden rounded-3xl bg-[#1E1E1E] border border-[#D6A84F]/30 p-6 flex flex-col justify-between gap-6">
          <div
            aria-hidden="true"
            className="absolute -top-24 -right-24 w-56 h-56 rounded-full bg-gradient-to-br from-[#F3CF7A]/15 via-[#F57C14]/15 to-transparent blur-3xl pointer-events-none"
          />

          <div className="relative flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white text-[#121212] flex items-center justify-center shrink-0">
                <AlarmClock className="w-5 h-5" aria-hidden="true" />
              </div>
              <span className="text-sm font-medium text-white/90">Next Alarm</span>
            </div>
            <span className="text-xs font-mono text-[#F3CF7A] tabular-nums">
              {nextOccurrence ? nextOccurrence.formattedCountdown : 'Off'}
            </span>
          </div>

          <div className="relative flex items-baseline justify-between gap-4">
            <div
              data-testid="live-digital-clock"
              className="font-mono text-5xl sm:text-6xl font-bold tracking-tight text-white tabular-nums leading-none"
            >
              {liveHours}:{liveMins}
            </div>
            <span className="text-xs font-medium text-white/55">
              {formattedPrimary.main} {formattedPrimary.period}
            </span>
          </div>

          <div className="relative space-y-2">
            <button
              type="button"
              onClick={onActivateTomorrowAlarm}
              className={`w-full min-h-[52px] px-6 py-3.5 rounded-full font-semibold text-sm sm:text-base transition-all active:scale-[0.98] cursor-pointer ${
                primaryArmed
                  ? 'bg-gradient-to-r from-[#FF8B1F] via-[#F57C14] to-[#D95F08] ring-1 ring-[#F3CF7A]/40 text-white shadow-lg shadow-[#F57C14]/25'
                  : 'bg-[#2A2A2A] hover:bg-[#333333] text-white border border-white/10'
              }`}
            >
              {primaryArmed
                ? `Tomorrow's alarm on · ${formattedPrimary.main} ${formattedPrimary.period}`
                : "Activate tomorrow's alarm"}
            </button>

            <button
              type="button"
              onClick={onTestAlarm}
              className="w-full min-h-[40px] text-xs font-medium text-[#D6A84F] hover:text-[#F3CF7A] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Test wake-up</span>
            </button>
          </div>
        </div>

        {/* Right: Rank Progress + Streak & Missions */}
        <div className="flex flex-col gap-4">
          <button
            type="button"
            onClick={() => onNavigate('ranks')}
            className="rounded-3xl bg-[#1E1E1E] border border-[#D6A84F]/20 hover:border-[#D6A84F]/50 p-6 text-left space-y-4 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white text-[#121212] flex items-center justify-center shrink-0">
                  <Trophy className="w-5 h-5 text-[#B5852A]" aria-hidden="true" />
                </div>
                <span className="text-sm font-medium text-white/90">
                  Level {levelProgress.current.level} · {levelProgress.current.title}
                </span>
              </div>
              <span className="text-xs font-mono text-[#F3CF7A] tabular-nums">
                {state.xp} XP
              </span>
            </div>

            <div className="flex items-end justify-between">
              <span className="font-display text-5xl font-bold text-white tabular-nums leading-none">
                {levelProgress.percent}%
              </span>
              <span className="text-xs text-white/50 tabular-nums">
                {levelProgress.next
                  ? `${levelProgress.xpNeededForNext} XP left`
                  : 'Max rank'}
              </span>
            </div>

            <div className="h-6 w-full rounded-xl hashed-progress-track overflow-hidden p-0.5">
              <div
                className="h-full rounded-lg bg-gradient-to-r from-[#D6A84F] via-[#F57C14] to-[#F3CF7A] transition-all duration-300"
                style={{ width: `${Math.max(6, levelProgress.percent)}%` }}
              />
            </div>
          </button>

          <div className="grid grid-cols-2 gap-4 flex-1">
            <div className="rounded-3xl bg-[#1E1E1E] border border-white/[0.06] p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white text-[#121212] flex items-center justify-center shrink-0">
                  <Flame className="w-5 h-5 text-[#F57C14]" aria-hidden="true" />
                </div>
                <span className="text-sm font-medium text-white/85">Streak</span>
              </div>
              <span className="font-display text-4xl font-bold text-white tabular-nums">
                {currentStreak}d
              </span>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('stats')}
              className="rounded-3xl bg-[#1E1E1E] border border-white/[0.06] hover:border-[#D6A84F]/40 p-5 flex flex-col justify-between gap-3 text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white text-[#121212] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                </div>
                <span className="text-sm font-medium text-white/85">Missions</span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="font-display text-4xl font-bold text-white tabular-nums">
                  {state.history.length}
                </span>
                <span className="text-xs text-[#D6A84F] font-medium">Stats →</span>
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* Ultra-Simple Alarm Row */}
      {primaryAlarm && (
        <section className="rounded-2xl bg-[#1E1E1E] border border-white/[0.06] px-4 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white text-[#121212] flex items-center justify-center shrink-0">
              <AlarmClock className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">{primaryAlarm.label}</p>
              <p className="text-xs text-white/50 tabular-nums">
                {formattedPrimary.main} {formattedPrimary.period} · 5 push-ups
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('alarms')}
            className="min-h-[40px] px-4 rounded-full bg-[#2A2A2A] hover:bg-[#333333] text-xs font-semibold text-[#F3CF7A] cursor-pointer shrink-0"
          >
            Edit
          </button>
        </section>
      )}

      {/* Daily Voice Memo Row */}
      <section className="rounded-2xl bg-[#1E1E1E] border border-[#D6A84F]/20 px-4 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-white text-[#121212] flex items-center justify-center shrink-0">
            <Mic className="w-5 h-5 text-[#F57C14]" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white truncate">
              {activeMemo ? activeMemo.title : 'Daily Voice Memo'}
            </p>
            <p className="text-xs text-white/50 truncate">
              {activeMemo
                ? activeMemo.source === 'cartesia'
                  ? 'Cartesia AI morning callout ready'
                  : `Personal recording · ${activeMemo.durationSec}s`
                : 'Record or generate with Cartesia AI'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('memos')}
          className="min-h-[40px] px-4 rounded-full bg-[#2A2A2A] hover:bg-[#333333] text-xs font-semibold text-[#F3CF7A] cursor-pointer shrink-0"
        >
          {activeMemo ? 'Studio' : 'Create'}
        </button>
      </section>
    </div>
  );
}
