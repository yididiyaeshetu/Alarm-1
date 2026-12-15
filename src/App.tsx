import { useEffect, useRef, useState } from 'react';
import {
  calculateCurrentStreak,
  calculateLongestStreak,
  computeAchievements,
  toLocalDateISO,
} from './core/discipline';
import type {
  AlarmConfig,
  AlarmStage,
  AppScreen,
  AppSettings,
  AppState,
  DailyVoiceMemo,
  MovementType,
  UserProfile,
} from './types/beast';
import { loadAppState, resetAppState, saveAppState } from './utils/storage';
import { AlarmExperienceOverlay } from './components/AlarmExperienceOverlay';
import { AlarmSetupScreen } from './components/AlarmSetupScreen';
import { DashboardScreen } from './components/DashboardScreen';
import { NavigationShell } from './components/NavigationShell';
import { OnboardingScreen } from './components/OnboardingScreen';
import { RanksAndStatsScreen } from './components/RanksAndStatsScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { VoiceMemoScreen } from './components/VoiceMemoScreen';
import { WelcomeScreen } from './components/WelcomeScreen';

export default function App() {
  const isAutostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [state, setState] = useState<AppState>(() => loadAppState(isAutostart));
  const [screen, setScreen] = useState<AppScreen>(() =>
    state.profile.onboardingCompleted ? 'dashboard' : 'welcome'
  );
  const [activeAlarmModal, setActiveAlarmModal] = useState<{
    alarm: AlarmConfig;
    isSimulation: boolean;
  } | null>(null);

  const lastFiredMinuteRef = useRef<string>('');

  useEffect(() => {
    saveAppState(state);
  }, [state]);

  // Foreground alarm watcher while tab is open
  useEffect(() => {
    if (!state.profile.onboardingCompleted) return;
    const id = window.setInterval(() => {
      if (activeAlarmModal) return;
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const minuteKey = `${toLocalDateISO(now)}-${hhmm}`;
      if (lastFiredMinuteRef.current === minuteKey) return;

      const day = now.getDay();
      const match = state.alarms.find((a) => {
        if (!a.enabled) return false;
        if (a.time !== hhmm) return false;
        if (a.repeatDays.length > 0 && !a.repeatDays.includes(day)) return false;
        return true;
      });

      if (match) {
        lastFiredMinuteRef.current = minuteKey;
        setActiveAlarmModal({ alarm: match, isSimulation: false });
        if (
          state.settings.notificationsEnabled &&
          typeof window !== 'undefined' &&
          'Notification' in window &&
          window.Notification.permission === 'granted'
        ) {
          try {
            new window.Notification('WAKE THE BEAST', {
              body: `Get up! Your mission: ${state.profile.currentMission || state.profile.biggestGoal}`,
            });
          } catch {
            // Ignore notification errors
          }
        }
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeAlarmModal, state.alarms, state.profile.biggestGoal, state.profile.currentMission, state.profile.onboardingCompleted, state.settings.notificationsEnabled]);

  const handleCompleteOnboarding = (profile: UserProfile) => {
    setState((prev) => {
      const updatedAlarms = prev.alarms.map((alarm, index) =>
        index === 0 ? { ...alarm, time: profile.preferredWakeTime, enabled: true } : alarm
      );
      return {
        ...prev,
        profile,
        alarms: updatedAlarms,
      };
    });
    setScreen('dashboard');
  };

  const handleToggleAlarm = (alarmId: string) => {
    setState((prev) => ({
      ...prev,
      alarms: prev.alarms.map((a) => (a.id === alarmId ? { ...a, enabled: !a.enabled } : a)),
    }));
  };

  const handleActivateTomorrowAlarm = () => {
    const primary = state.alarms[0];
    if (!primary) return;
    handleToggleAlarm(primary.id);
  };

  const handleSaveAlarm = (alarm: AlarmConfig) => {
    setState((prev) => {
      const exists = prev.alarms.some((a) => a.id === alarm.id);
      return {
        ...prev,
        alarms: exists
          ? prev.alarms.map((a) => (a.id === alarm.id ? alarm : a))
          : [...prev.alarms, alarm],
      };
    });
  };

  const handleDeleteAlarm = (alarmId: string) => {
    setState((prev) => ({
      ...prev,
      alarms: prev.alarms.filter((a) => a.id !== alarmId),
    }));
  };

  const handleQuickTimeChange = (alarmId: string, time: string) => {
    setState((prev) => ({
      ...prev,
      alarms: prev.alarms.map((a) => (a.id === alarmId ? { ...a, time, enabled: true } : a)),
    }));
  };

  const handleRegenerateQrCode = () => {
    const code = `BEAST-UP-${Math.floor(1000 + Math.random() * 9000)}`;
    setState((prev) => ({ ...prev, qrStationCode: code }));
  };

  const handleCompleteMission = (result: {
    alarmTime: string;
    stageReached: AlarmStage;
    xpEarned: number;
    movementType: MovementType;
    movementCount: number;
  }) => {
    setState((prev) => {
      const todayISO = toLocalDateISO(new Date());
      const newRecord = {
        id: `mission-${Date.now()}`,
        dateISO: todayISO,
        completedAtISO: new Date().toISOString(),
        alarmTime: result.alarmTime,
        stageReached: result.stageReached,
        xpEarned: result.xpEarned,
        movementType: result.movementType,
        movementCount: result.movementCount,
      };
      const nextHistory = [...prev.history, newRecord];
      const currentStreak = calculateCurrentStreak(nextHistory, todayISO);
      const longestStreak = Math.max(
        prev.bestStreak,
        currentStreak,
        calculateLongestStreak(nextHistory)
      );

      // Award newly unlocked badge bonus XP automatically
      const prevUnlocked = new Set(
        computeAchievements(prev.history, prev.xp, prev.bestStreak)
          .filter((b) => b.unlocked)
          .map((b) => b.id)
      );
      const baseNewXp = prev.xp + result.xpEarned;
      const badgeBonus = computeAchievements(nextHistory, baseNewXp, longestStreak)
        .filter((b) => b.unlocked && !prevUnlocked.has(b.id))
        .reduce((sum, b) => sum + b.xpBonus, 0);

      return {
        ...prev,
        history: nextHistory,
        xp: baseNewXp + badgeBonus,
        bestStreak: longestStreak,
      };
    });
  };

  const handleUpdateSettings = (patch: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const handleResetAll = () => {
    const fresh = resetAppState();
    setState(fresh);
    setScreen('welcome');
  };

  const handleAddMemo = (memo: DailyVoiceMemo, activate: boolean) => {
    setState((prev) => ({
      ...prev,
      voiceMemos: [memo, ...prev.voiceMemos],
      activeMemoId: activate ? memo.id : prev.activeMemoId,
    }));
  };

  const handleDeleteMemo = (memoId: string) => {
    setState((prev) => {
      const remaining = prev.voiceMemos.filter((m) => m.id !== memoId);
      return {
        ...prev,
        voiceMemos: remaining,
        activeMemoId: prev.activeMemoId === memoId ? (remaining[0]?.id ?? null) : prev.activeMemoId,
      };
    });
  };

  const handleSelectActiveMemo = (memoId: string | null) => {
    setState((prev) => ({
      ...prev,
      activeMemoId: memoId,
    }));
  };

  const launchTestAlarm = (alarmId?: string) => {
    const target =
      (alarmId ? state.alarms.find((a) => a.id === alarmId) : undefined) ?? state.alarms[0];
    if (!target) return;
    setActiveAlarmModal({ alarm: target, isSimulation: true });
  };

  const activeMemo = state.voiceMemos.find((m) => m.id === state.activeMemoId) ?? null;

  if (screen === 'welcome') {
    return <WelcomeScreen onStart={() => setScreen('onboarding')} />;
  }

  if (screen === 'onboarding') {
    return (
      <OnboardingScreen
        initialProfile={state.profile}
        onComplete={handleCompleteOnboarding}
        onBack={() =>
          setScreen(state.profile.onboardingCompleted ? 'dashboard' : 'welcome')
        }
      />
    );
  }

  return (
    <>
      <NavigationShell
        activeScreen={screen}
        onNavigate={setScreen}
        onTestAlarm={() => launchTestAlarm()}
      >
        {screen === 'dashboard' && (
          <DashboardScreen
            state={state}
            onActivateTomorrowAlarm={handleActivateTomorrowAlarm}
            onToggleAlarm={handleToggleAlarm}
            onQuickTimeChange={handleQuickTimeChange}
            onTestAlarm={() => launchTestAlarm()}
            onEditGoals={() => setScreen('onboarding')}
            onNavigate={setScreen}
          />
        )}

        {screen === 'alarms' && (
          <AlarmSetupScreen
            alarms={state.alarms}
            qrStationCode={state.qrStationCode}
            volume={state.settings.volume}
            onSaveAlarm={handleSaveAlarm}
            onDeleteAlarm={handleDeleteAlarm}
            onToggleAlarm={handleToggleAlarm}
            onRegenerateQrCode={handleRegenerateQrCode}
            onTestAlarm={launchTestAlarm}
          />
        )}

        {screen === 'memos' && (
          <VoiceMemoScreen
            profile={state.profile}
            memos={state.voiceMemos}
            activeMemoId={state.activeMemoId}
            volume={state.settings.volume}
            onAddMemo={handleAddMemo}
            onDeleteMemo={handleDeleteMemo}
            onSelectActiveMemo={handleSelectActiveMemo}
          />
        )}

        {(screen === 'ranks' || screen === 'stats') && (
          <RanksAndStatsScreen
            state={state}
            activeTab={screen}
            onTabChange={setScreen}
          />
        )}

        {screen === 'settings' && (
          <SettingsScreen
            settings={state.settings}
            userGoal={state.profile.biggestGoal}
            onUpdateSettings={handleUpdateSettings}
            onEditOnboarding={() => setScreen('onboarding')}
            onResetAllData={handleResetAll}
          />
        )}
      </NavigationShell>

      {activeAlarmModal && (
        <AlarmExperienceOverlay
          alarm={activeAlarmModal.alarm}
          profile={state.profile}
          settings={state.settings}
          qrStationCode={state.qrStationCode}
          history={state.history}
          xp={state.xp}
          activeMemo={activeMemo}
          isSimulation={activeAlarmModal.isSimulation}
          onCompleteMission={handleCompleteMission}
          onExitSimulation={() => setActiveAlarmModal(null)}
        />
      )}
    </>
  );
}
