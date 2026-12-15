import { addDaysISO, toLocalDateISO } from '../core/discipline';
import type { AppState } from '../types/beast';
import { clearAllMemoAudioBlobs } from './memoAudioStore';

const STORAGE_KEY = 'wake_the_beast_state_v1';

export function createDefaultState(autostartSeed = false): AppState {
  const today = toLocalDateISO(new Date());

  if (autostartSeed) {
    return {
      profile: {
        name: 'Jordan',
        biggestGoal: 'Become an AI Engineer',
        futureIdentity: 'A disciplined founder building real-world technology',
        currentMission: 'Master AI and ship daily',
        nonNegotiable: 'Morning deep work before scrolling',
        preferredWakeTime: '06:30',
        motivation: 'Financial independence and making an impact',
        onboardingCompleted: true,
      },
      alarms: [
        {
          id: 'alarm-primary',
          label: 'Morning Lock-In',
          time: '06:30',
          enabled: true,
          repeatDays: [1, 2, 3, 4, 5],
          soundPreset: 'over-the-horizon',
          challengeMode: 'qr-and-move',
          movementType: 'pushups',
          movementTarget: 5,
        },
        {
          id: 'alarm-weekend',
          label: 'Weekend Grind',
          time: '07:30',
          enabled: false,
          repeatDays: [0, 6],
          soundPreset: 'savage-horn',
          challengeMode: 'move-only',
          movementType: 'squats',
          movementTarget: 5,
        },
      ],
      history: [
        {
          id: 'seed-1',
          dateISO: addDaysISO(today, -3),
          completedAtISO: `${addDaysISO(today, -3)}T06:31:00`,
          alarmTime: '06:30',
          stageReached: 1,
          xpEarned: 140,
          movementType: 'pushups',
          movementCount: 5,
        },
        {
          id: 'seed-2',
          dateISO: addDaysISO(today, -2),
          completedAtISO: `${addDaysISO(today, -2)}T06:33:00`,
          alarmTime: '06:30',
          stageReached: 2,
          xpEarned: 155,
          movementType: 'pushups',
          movementCount: 5,
        },
        {
          id: 'seed-3',
          dateISO: addDaysISO(today, -1),
          completedAtISO: `${addDaysISO(today, -1)}T06:30:45`,
          alarmTime: '06:30',
          stageReached: 1,
          xpEarned: 185,
          movementType: 'squats',
          movementCount: 5,
        },
      ],
      xp: 480,
      bestStreak: 3,
      qrStationCode: 'BEAST-UP-7492',
      settings: {
        volume: 0.65,
        ttsEnabled: true,
        ttsRate: 1.05,
        notificationsEnabled: false,
        reducedMotion: false,
        accessibleChallengeDefault: false,
      },
      voiceMemos: [
        {
          id: 'memo-seed-1',
          title: 'Morning Lock-In',
          source: 'cartesia',
          tone: 'hard',
          script:
            "Jordan, get out of bed right now. You didn't set Become an AI Engineer just to sleep through the morning. Honor Morning deep work before scrolling and move.",
          durationSec: 8,
          createdAtISO: `${addDaysISO(today, -1)}T21:30:00`,
          hasStoredAudio: false,
        },
      ],
      activeMemoId: 'memo-seed-1',
    };
  }

  return {
    profile: {
      name: '',
      biggestGoal: '',
      futureIdentity: '',
      currentMission: '',
      nonNegotiable: '',
      preferredWakeTime: '06:30',
      motivation: '',
      onboardingCompleted: false,
    },
    alarms: [
      {
        id: 'alarm-primary',
        label: 'Main Morning Mission',
        time: '06:30',
        enabled: true,
        repeatDays: [1, 2, 3, 4, 5],
        soundPreset: 'over-the-horizon',
        challengeMode: 'qr-and-move',
        movementType: 'pushups',
        movementTarget: 5,
      },
    ],
    history: [],
    xp: 0,
    bestStreak: 0,
    qrStationCode: 'BEAST-UP-7492',
    settings: {
      volume: 0.65,
      ttsEnabled: true,
      ttsRate: 1.05,
      notificationsEnabled: false,
      reducedMotion: false,
      accessibleChallengeDefault: false,
    },
    voiceMemos: [],
    activeMemoId: null,
  };
}

export function loadAppState(autostart = false): AppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const fresh = createDefaultState(autostart);
      if (autostart) {
        saveAppState(fresh);
      }
      return fresh;
    }
    const parsed = JSON.parse(raw) as Partial<AppState>;
    const base = createDefaultState(autostart);
    const merged: AppState = {
      profile: { ...base.profile, ...(parsed.profile ?? {}) },
      alarms: Array.isArray(parsed.alarms) && parsed.alarms.length > 0 ? parsed.alarms : base.alarms,
      history: Array.isArray(parsed.history) ? parsed.history : base.history,
      xp: typeof parsed.xp === 'number' ? parsed.xp : base.xp,
      bestStreak: typeof parsed.bestStreak === 'number' ? parsed.bestStreak : base.bestStreak,
      qrStationCode: typeof parsed.qrStationCode === 'string' && parsed.qrStationCode ? parsed.qrStationCode : base.qrStationCode,
      settings: { ...base.settings, ...(parsed.settings ?? {}) },
      voiceMemos: Array.isArray(parsed.voiceMemos) ? parsed.voiceMemos : base.voiceMemos,
      activeMemoId:
        typeof parsed.activeMemoId === 'string' || parsed.activeMemoId === null
          ? parsed.activeMemoId
          : base.activeMemoId,
    };
    if (autostart && !merged.profile.onboardingCompleted) {
      const seeded = createDefaultState(true);
      saveAppState(seeded);
      return seeded;
    }
    return merged;
  } catch {
    return createDefaultState(autostart);
  }
}

export function saveAppState(state: AppState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function resetAppState(): AppState {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
  void clearAllMemoAudioBlobs();
  return createDefaultState(false);
}
