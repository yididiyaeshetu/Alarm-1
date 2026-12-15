import type {
  AchievementBadge,
  AlarmConfig,
  AlarmStage,
  BeastLevelInfo,
  ChallengeRecord,
  MemoTone,
  MovementType,
  UserProfile,
} from '../types/beast';

export const BEAST_LEVELS: BeastLevelInfo[] = [
  { level: 1, title: 'The Sleeper', minXp: 0, maxXp: 150, tagline: 'Waking up to the mission.' },
  { level: 2, title: 'The Beginner', minXp: 150, maxXp: 400, tagline: 'First reps in the bank.' },
  { level: 3, title: 'The Grinder', minXp: 400, maxXp: 800, tagline: 'No snooze, pure momentum.' },
  { level: 4, title: 'The Disciplined', minXp: 800, maxXp: 1400, tagline: 'Motivation is optional now.' },
  { level: 5, title: 'The Beast', minXp: 1400, maxXp: 2200, tagline: 'Built before 7 AM.' },
  { level: 6, title: 'The Unstoppable', minXp: 2200, maxXp: null, tagline: 'Your future self is proud.' },
];

export const DAILY_STATUS_MESSAGES = [
  'Building your future, one morning at a time.',
  'Consistency looks good on you.',
  "Today's mission: SHOW UP.",
  "You're becoming someone your younger self would admire.",
  'Bro, the bed is NOT your future.',
  'Main character energy. Let’s go.',
  'Your dreams aren’t going to build themselves.',
  'No more tomorrow. Today is the day.',
];

export const MOVEMENT_OPTIONS: Record<
  MovementType,
  { label: string; unit: string; accessible: boolean; instruction: string }
> = {
  pushups: {
    label: 'Push-Ups',
    unit: 'reps',
    accessible: false,
    instruction: 'Drop and knock out clean reps. Tap each rep as you lock out.',
  },
  squats: {
    label: 'Bodyweight Squats',
    unit: 'reps',
    accessible: false,
    instruction: 'Feet shoulder-width, full depth, stand tall. Tap on every rep.',
  },
  'jumping-jacks': {
    label: 'Jumping Jacks',
    unit: 'reps',
    accessible: false,
    instruction: 'Get the blood moving fast. Tap every rep until cleared.',
  },
  'stretch-breaths': {
    label: 'Seated Reach & Power Breaths',
    unit: 'cycles',
    accessible: true,
    instruction: 'Accessible mode: Sit upright, reach overhead, and complete deep power breaths.',
  },
};

export function getBeastLevel(xp: number): BeastLevelInfo {
  const safeXp = Math.max(0, xp);
  for (let i = BEAST_LEVELS.length - 1; i >= 0; i--) {
    if (safeXp >= BEAST_LEVELS[i].minXp) {
      return BEAST_LEVELS[i];
    }
  }
  return BEAST_LEVELS[0];
}

export function getLevelProgress(xp: number): {
  current: BeastLevelInfo;
  next: BeastLevelInfo | null;
  percent: number;
  xpIntoLevel: number;
  xpNeededForNext: number;
} {
  const safeXp = Math.max(0, xp);
  const current = getBeastLevel(safeXp);
  const nextIndex = BEAST_LEVELS.findIndex((l) => l.level === current.level) + 1;
  const next = nextIndex < BEAST_LEVELS.length ? BEAST_LEVELS[nextIndex] : null;
  if (!next || current.maxXp === null) {
    return {
      current,
      next: null,
      percent: 100,
      xpIntoLevel: safeXp - current.minXp,
      xpNeededForNext: 0,
    };
  }
  const span = next.minXp - current.minXp;
  const into = safeXp - current.minXp;
  return {
    current,
    next,
    percent: Math.min(100, Math.max(0, Math.round((into / span) * 100))),
    xpIntoLevel: into,
    xpNeededForNext: Math.max(0, next.minXp - safeXp),
  };
}

export function toLocalDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(dateISO: string, deltaDays: number): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return toLocalDateISO(dt);
}

export function calculateCurrentStreak(history: ChallengeRecord[], todayISO: string): number {
  if (history.length === 0) return 0;
  const completedDates = new Set(history.map((h) => h.dateISO));
  let cursor = todayISO;
  if (!completedDates.has(cursor)) {
    const yesterday = addDaysISO(todayISO, -1);
    if (!completedDates.has(yesterday)) {
      return 0;
    }
    cursor = yesterday;
  }
  let streak = 0;
  while (completedDates.has(cursor)) {
    streak += 1;
    cursor = addDaysISO(cursor, -1);
  }
  return streak;
}

export function calculateLongestStreak(history: ChallengeRecord[]): number {
  if (history.length === 0) return 0;
  const uniqueDates = Array.from(new Set(history.map((h) => h.dateISO))).sort();
  let longest = 1;
  let current = 1;
  for (let i = 1; i < uniqueDates.length; i++) {
    if (addDaysISO(uniqueDates[i - 1], 1) === uniqueDates[i]) {
      current += 1;
      if (current > longest) longest = current;
    } else {
      current = 1;
    }
  }
  return longest;
}

export function getWeeklyStats(
  history: ChallengeRecord[],
  todayISO: string
): Array<{
  dateISO: string;
  dayShort: string;
  completed: boolean;
  xp: number;
  bestStage: AlarmStage | null;
}> {
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const result = [];
  for (let offset = -6; offset <= 0; offset++) {
    const dateISO = addDaysISO(todayISO, offset);
    const [y, m, d] = dateISO.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const records = history.filter((r) => r.dateISO === dateISO);
    const xp = records.reduce((sum, r) => sum + r.xpEarned, 0);
    const bestStage =
      records.length > 0
        ? (Math.min(...records.map((r) => r.stageReached)) as AlarmStage)
        : null;
    result.push({
      dateISO,
      dayShort: dayNames[dt.getDay()],
      completed: records.length > 0,
      xp,
      bestStage,
    });
  }
  return result;
}

export function calculateChallengeXp(params: {
  stageReached: AlarmStage;
  currentStreak: number;
  completedQr: boolean;
}): number {
  const base = 100;
  const speedBonus = params.stageReached === 1 ? 40 : params.stageReached === 2 ? 20 : 10;
  const streakBonus = Math.min(params.currentStreak * 10, 60);
  const qrBonus = params.completedQr ? 25 : 0;
  return base + speedBonus + streakBonus + qrBonus;
}

export function determineAlarmStage(elapsedSeconds: number): AlarmStage {
  // Stage 2 triggers 2m (120s) after Stage 1; Stage 3 triggers 5m (300s) after Stage 2 => 420s total
  if (elapsedSeconds >= 420) return 3;
  if (elapsedSeconds >= 120) return 2;
  return 1;
}

export function formatCountdown(diffMs: number): string {
  const totalSec = Math.max(0, Math.floor(diffMs / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

export function formatTime12Or24(timeHHMM: string): { main: string; period: string } {
  const [hStr, mStr] = timeHHMM.split(':');
  const h = Number(hStr);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return {
    main: `${String(h12).padStart(2, '0')}:${mStr}`,
    period,
  };
}

export function getNextAlarmOccurrence(
  alarms: AlarmConfig[],
  now: Date
): {
  alarm: AlarmConfig;
  triggerDate: Date;
  diffMs: number;
  formattedCountdown: string;
} | null {
  const enabled = alarms.filter((a) => a.enabled);
  if (enabled.length === 0) return null;

  let best: { alarm: AlarmConfig; triggerDate: Date; diffMs: number } | null = null;

  for (const alarm of enabled) {
    const [hh, mm] = alarm.time.split(':').map(Number);
    for (let dayOffset = 0; dayOffset <= 7; dayOffset++) {
      const candidate = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + dayOffset,
        hh,
        mm,
        0,
        0
      );
      if (candidate.getTime() <= now.getTime()) continue;
      if (alarm.repeatDays.length > 0 && !alarm.repeatDays.includes(candidate.getDay())) {
        continue;
      }
      const diffMs = candidate.getTime() - now.getTime();
      if (!best || diffMs < best.diffMs) {
        best = { alarm, triggerDate: candidate, diffMs };
      }
      break;
    }
  }

  if (!best) return null;
  return {
    ...best,
    formattedCountdown: formatCountdown(best.diffMs),
  };
}

export function getDailyStatusMessage(dateISO: string, profile: UserProfile): string {
  const hash = dateISO.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  if (profile.currentMission.trim() && hash % 4 === 0) {
    return `Today’s mission: ${profile.currentMission}.`;
  }
  return DAILY_STATUS_MESSAGES[hash % DAILY_STATUS_MESSAGES.length];
}

export function getStageMessages(
  stage: AlarmStage,
  profile: UserProfile
): {
  badge: string;
  headline: string;
  subline: string;
  ttsScript: string;
} {
  const name = profile.name.trim() || 'Bro';
  const goal = profile.biggestGoal.trim() || 'your biggest goal';
  const nonNeg = profile.nonNegotiable.trim() || 'showing up';

  if (stage === 1) {
    return {
      badge: 'Stage 1',
      headline: `Wake up, ${name}.`,
      subline: 'Time to move.',
      ttsScript: '',
    };
  }

  if (stage === 2) {
    return {
      badge: 'Stage 2',
      headline: 'GET UP RIGHT NOW.',
      subline: `Stop sleeping on ${goal}.`,
      ttsScript: `${name}, get up right now! Stop lying in bed acting tired. You said you wanted ${goal}, and nobody is coming to hand it to you. Get out of bed!`,
    };
  }

  return {
    badge: 'Stage 3',
    headline: 'BROOOOW...',
    subline: '',
    ttsScript: `Haha... brooo! Are you SERIOUSLY still lying in that bed right now?! [laughter] Wake up!! Look at the clock! You swore you wouldn't quit on ${nonNeg}! Stop being soft, get off that pillow RIGHT NOW, and give me five push-ups! MOVE!`,
  };
}

export function computeAchievements(
  history: ChallengeRecord[],
  xp: number,
  bestStreak: number
): AchievementBadge[] {
  const totalCompleted = history.length;
  const stage1Wins = history.filter((h) => h.stageReached === 1).length;
  const level = getBeastLevel(xp).level;

  return [
    {
      id: 'first-dawn',
      title: 'First Dawn',
      description: 'Complete your first morning wake-up mission.',
      xpBonus: 50,
      unlocked: totalCompleted >= 1,
      progressLabel: `${Math.min(totalCompleted, 1)}/1 mornings`,
    },
    {
      id: 'quick-draw',
      title: 'Beat the Reality Check',
      description: 'Shut down an alarm in Stage 1 before 2 minutes.',
      xpBonus: 75,
      unlocked: stage1Wins >= 1,
      progressLabel: `${Math.min(stage1Wins, 1)}/1 fast wins`,
    },
    {
      id: 'three-day-lock',
      title: '3-Day Lock-In',
      description: 'Hold a 3-day morning discipline streak.',
      xpBonus: 100,
      unlocked: bestStreak >= 3,
      progressLabel: `${Math.min(bestStreak, 3)}/3 days`,
    },
    {
      id: 'seven-day-beast',
      title: '7-Day Beast Week',
      description: 'Show up seven mornings in a row.',
      xpBonus: 200,
      unlocked: bestStreak >= 7,
      progressLabel: `${Math.min(bestStreak, 7)}/7 days`,
    },
    {
      id: 'ten-missions',
      title: 'Mission Machine',
      description: 'Clear 10 total morning challenges.',
      xpBonus: 150,
      unlocked: totalCompleted >= 10,
      progressLabel: `${Math.min(totalCompleted, 10)}/10 missions`,
    },
    {
      id: 'level-four',
      title: 'The Disciplined',
      description: 'Reach Beast Level 4 (800 XP).',
      xpBonus: 250,
      unlocked: level >= 4,
      progressLabel: `${Math.min(xp, 800)}/800 XP`,
    },
  ];
}

export function verifyStationCode(scanned: string, expected: string): boolean {
  const cleanScanned = scanned.trim().toUpperCase();
  const cleanExpected = expected.trim().toUpperCase();
  if (!cleanScanned || !cleanExpected) return false;
  return cleanScanned === cleanExpected;
}

export function buildDailyMemoScript(profile: UserProfile, tone: MemoTone): string {
  const name = profile.name.trim() || 'Bro';
  const goal = profile.biggestGoal.trim() || 'your biggest goal';
  const mission = profile.currentMission.trim() || 'your daily mission';
  const nonNeg = profile.nonNegotiable.trim() || 'showing up early';
  const motivation = profile.motivation.trim() || 'building a life you respect';

  if (tone === 'male-laugh') {
    return `Haha... ${name}, you really thought you were gonna hit snooze today? Remember ${nonNeg}. Stand up right now and earn ${goal}.`;
  }
  if (tone === 'hype') {
    return `Yo ${name}! Today is built for ${mission}. Nobody is outworking you today. Lock in for ${motivation} and go dominate!`;
  }
  if (tone === 'calm') {
    return `Good morning, ${name}. Breathe, stand tall, and remember who you are becoming: ${goal}. Today's priority is ${mission}. Let's begin.`;
  }
  return `${name}, get out of bed right now. You didn't set ${goal} just to sleep through the morning. Honor ${nonNeg} and move.`;
}
