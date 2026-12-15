import { Award, BarChart3, CheckCircle2, Flame, Lock, Trophy } from 'lucide-react';
import {
  BEAST_LEVELS,
  MOVEMENT_OPTIONS,
  calculateCurrentStreak,
  computeAchievements,
  getLevelProgress,
  getWeeklyStats,
  toLocalDateISO,
} from '../core/discipline';
import type { AppScreen, AppState } from '../types/beast';

interface RanksAndStatsScreenProps {
  state: AppState;
  activeTab: 'ranks' | 'stats';
  onTabChange: (screen: Extract<AppScreen, 'ranks' | 'stats'>) => void;
}

export function RanksAndStatsScreen({
  state,
  activeTab,
  onTabChange,
}: RanksAndStatsScreenProps) {
  const todayISO = toLocalDateISO(new Date());
  const progress = getLevelProgress(state.xp);
  const currentStreak = calculateCurrentStreak(state.history, todayISO);
  const achievements = computeAchievements(state.history, state.xp, state.bestStreak);
  const weekly = getWeeklyStats(state.history, todayISO);
  const maxWeeklyXp = Math.max(200, ...weekly.map((w) => w.xp));

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 pt-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
          {activeTab === 'ranks' ? 'Beast Ranks' : 'Weekly Stats'}
        </h1>

        <div
          role="tablist"
          aria-label="Ranks and statistics views"
          className="inline-flex p-1 rounded-full bg-[#1E1E1E] border border-white/[0.06]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'ranks'}
            onClick={() => onTabChange('ranks')}
            className={`min-h-[40px] px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'ranks' ? 'bg-[#F57C14] text-white' : 'text-white/60 hover:text-white'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Ranks</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'stats'}
            onClick={() => onTabChange('stats')}
            className={`min-h-[40px] px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'stats' ? 'bg-[#F57C14] text-white' : 'text-white/60 hover:text-white'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Stats</span>
          </button>
        </div>
      </div>

      {activeTab === 'ranks' ? (
        <div className="space-y-6">
          <div className="grid lg:grid-cols-[1.6fr_0.9fr] gap-4">
            <section className="rounded-3xl bg-[#1E1E1E] border border-[#D6A84F]/25 p-6 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-[#F57C14] font-semibold">
                    Level {progress.current.level} · {state.xp} XP
                  </p>
                  <h2 className="font-display text-2xl font-extrabold text-white mt-0.5">
                    {progress.current.title}
                  </h2>
                </div>
                <span className="font-display text-3xl font-bold text-white tabular-nums">
                  {progress.percent}%
                </span>
              </div>
              <div className="h-5 w-full rounded-xl hashed-progress-track overflow-hidden p-0.5">
                <div
                  className="h-full rounded-lg bg-gradient-to-r from-[#D6A84F] via-[#F57C14] to-[#F3CF7A]"
                  style={{ width: `${Math.max(6, progress.percent)}%` }}
                />
              </div>
            </section>

            <section className="rounded-3xl bg-[#1E1E1E] border border-[#D6A84F]/25 p-6 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white text-[#121212] flex items-center justify-center shrink-0">
                    <Flame className="w-5 h-5 text-[#F57C14]" aria-hidden="true" />
                  </div>
                  <span className="text-sm font-semibold text-white">Streak</span>
                </div>
                <span className="text-xs font-mono text-[#F3CF7A] tabular-nums">
                  Best {state.bestStreak}d
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-3">
                <span className="font-display text-4xl font-extrabold text-white tabular-nums leading-none">
                  {currentStreak}d
                </span>
                <span className="text-xs text-white/55">
                  {currentStreak > 0 ? 'Keep the chain alive' : 'Complete today to start'}
                </span>
              </div>
            </section>
          </div>

          <section className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {BEAST_LEVELS.map((lvl) => {
              const unlocked = state.xp >= lvl.minXp;
              const isCurrent = progress.current.level === lvl.level;
              return (
                <div
                  key={lvl.level}
                  className={`rounded-2xl p-4 border flex items-center justify-between gap-3 ${
                    isCurrent
                      ? 'bg-[#252525] border-[#F57C14]'
                      : unlocked
                        ? 'bg-[#1E1E1E] border-white/[0.06]'
                        : 'bg-[#161616] border-white/[0.04] opacity-55'
                  }`}
                >
                  <div>
                    <p className="text-xs font-mono text-[#F57C14] tabular-nums">
                      LVL {lvl.level} · {lvl.minXp} XP
                    </p>
                    <h3 className="font-display text-base font-bold text-white mt-0.5">
                      {lvl.title}
                    </h3>
                  </div>
                  {unlocked ? (
                    <CheckCircle2 className="w-5 h-5 text-[#F57C14] shrink-0" aria-hidden="true" />
                  ) : (
                    <Lock className="w-4 h-4 text-white/35 shrink-0" aria-hidden="true" />
                  )}
                </div>
              );
            })}
          </section>

          <section className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {achievements.map((badge) => (
              <div
                key={badge.id}
                className={`rounded-2xl p-4 border flex items-start gap-3.5 ${
                  badge.unlocked
                    ? 'bg-[#1E1E1E] border-[#F57C14]/50'
                    : 'bg-[#161616] border-white/[0.05] opacity-65'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-white text-[#121212] flex items-center justify-center shrink-0">
                  <Award className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-bold text-white truncate">
                      {badge.title}
                    </h3>
                    <span className="text-xs font-mono text-[#F57C14] shrink-0">
                      +{badge.xpBonus}
                    </span>
                  </div>
                  <p className="text-xs text-white/55 mt-0.5">{badge.progressLabel}</p>
                </div>
              </div>
            ))}
          </section>
        </div>
      ) : (
        <div className="space-y-6">
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-[#1E1E1E] border border-white/[0.06] p-4">
              <p className="text-xs text-white/55 flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-[#F57C14]" aria-hidden="true" />
                <span>Streak</span>
              </p>
              <p className="font-display text-3xl font-bold text-white tabular-nums mt-1">
                {currentStreak}d
              </p>
            </div>
            <div className="rounded-2xl bg-[#1E1E1E] border border-white/[0.06] p-4">
              <p className="text-xs text-white/55">Best</p>
              <p className="font-display text-3xl font-bold text-white tabular-nums mt-1">
                {state.bestStreak}d
              </p>
            </div>
            <div className="rounded-2xl bg-[#1E1E1E] border border-white/[0.06] p-4">
              <p className="text-xs text-white/55">Cleared</p>
              <p className="font-display text-3xl font-bold text-white tabular-nums mt-1">
                {state.history.length}
              </p>
            </div>
            <div className="rounded-2xl bg-[#1E1E1E] border border-white/[0.06] p-4">
              <p className="text-xs text-white/55">Total XP</p>
              <p className="font-display text-3xl font-bold text-[#F57C14] tabular-nums mt-1">
                {state.xp}
              </p>
            </div>
          </section>

          <section className="rounded-3xl bg-[#1E1E1E] border border-white/[0.06] p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-white">7-Day Consistency</h2>
            <div className="grid grid-cols-7 gap-2 sm:gap-4 h-44 items-end pt-2">
              {weekly.map((day) => {
                const heightPct = day.xp > 0 ? Math.max(18, Math.round((day.xp / maxWeeklyXp) * 100)) : 10;
                return (
                  <div key={day.dateISO} className="h-full flex flex-col justify-end items-center gap-2">
                    <span className="text-[11px] font-mono text-white/50 tabular-nums">
                      {day.xp > 0 ? day.xp : '—'}
                    </span>
                    <div
                      className={`w-full max-w-[40px] rounded-xl ${
                        day.completed
                          ? 'bg-gradient-to-t from-[#D95F08] to-[#FF8B1F]'
                          : 'hashed-progress-track'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                    <span className="text-xs text-white/65">{day.dayShort}</span>
                  </div>
                );
              })}
            </div>
          </section>

          {state.history.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="font-display text-base font-bold text-white">Recent Missions</h2>
              {state.history
                .slice()
                .reverse()
                .slice(0, 6)
                .map((rec) => (
                  <div
                    key={rec.id}
                    className="rounded-2xl bg-[#1E1E1E] border border-white/[0.06] px-4 py-3 flex items-center justify-between gap-4"
                  >
                    <div>
                      <p className="text-sm font-semibold text-white">
                        {rec.dateISO} · {rec.alarmTime}
                      </p>
                      <p className="text-xs text-white/50">
                        {rec.movementCount} {MOVEMENT_OPTIONS[rec.movementType].label} · Stage {rec.stageReached}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-bold text-[#F57C14] tabular-nums">
                      +{rec.xpEarned} XP
                    </span>
                  </div>
                ))}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
