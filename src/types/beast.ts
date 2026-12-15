export type SoundPreset = 'over-the-horizon' | 'dawn-pulse' | 'savage-horn' | 'beast-siren';
export type ChallengeMode = 'qr-and-move' | 'move-only' | 'accessible-hold';
export type MovementType = 'pushups' | 'squats' | 'jumping-jacks' | 'stretch-breaths';
export type AlarmStage = 1 | 2 | 3;

export type MemoTone = 'hard' | 'hype' | 'male-laugh' | 'calm';
export type MemoSource = 'cartesia' | 'recorded';

export type AppScreen =
  | 'welcome'
  | 'onboarding'
  | 'dashboard'
  | 'alarms'
  | 'memos'
  | 'ranks'
  | 'stats'
  | 'settings';

export type AlarmFlowView =
  | 'stage'
  | 'qr-scanner'
  | 'movement-challenge'
  | 'completed';

export interface UserProfile {
  name: string;
  biggestGoal: string;
  futureIdentity: string;
  currentMission: string;
  nonNegotiable: string;
  preferredWakeTime: string;
  motivation: string;
  onboardingCompleted: boolean;
}

export interface AlarmConfig {
  id: string;
  label: string;
  time: string; // "HH:MM" 24h
  enabled: boolean;
  repeatDays: number[]; // 0=Sun..6=Sat; empty means next upcoming occurrence
  soundPreset: SoundPreset;
  challengeMode: ChallengeMode;
  movementType: MovementType;
  movementTarget: number;
}

export interface ChallengeRecord {
  id: string;
  dateISO: string; // YYYY-MM-DD
  completedAtISO: string;
  alarmTime: string;
  stageReached: AlarmStage;
  xpEarned: number;
  movementType: MovementType;
  movementCount: number;
}

export interface AppSettings {
  volume: number; // 0.1 to 0.85 safe cap
  ttsEnabled: boolean;
  ttsRate: number;
  notificationsEnabled: boolean;
  reducedMotion: boolean;
  accessibleChallengeDefault: boolean;
}

export interface DailyVoiceMemo {
  id: string;
  title: string;
  source: MemoSource;
  tone: MemoTone;
  script: string;
  durationSec: number;
  createdAtISO: string;
  hasStoredAudio: boolean;
}

export interface AppState {
  profile: UserProfile;
  alarms: AlarmConfig[];
  history: ChallengeRecord[];
  xp: number;
  bestStreak: number;
  qrStationCode: string;
  settings: AppSettings;
  voiceMemos: DailyVoiceMemo[];
  activeMemoId: string | null;
}

export interface BeastLevelInfo {
  level: number;
  title: string;
  minXp: number;
  maxXp: number | null;
  tagline: string;
}

export interface AchievementBadge {
  id: string;
  title: string;
  description: string;
  xpBonus: number;
  unlocked: boolean;
  progressLabel: string;
}
