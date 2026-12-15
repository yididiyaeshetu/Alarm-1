import { useEffect, useState } from 'react';
import { Accessibility, AlertTriangle, Bell, RotateCcw, Volume2 } from 'lucide-react';
import type { AppSettings } from '../types/beast';
import { audioEngine } from '../utils/audioEngine';

interface SettingsScreenProps {
  settings: AppSettings;
  userGoal: string;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onEditOnboarding: () => void;
  onResetAllData: () => void;
}

export function SettingsScreen({
  settings,
  userGoal,
  onUpdateSettings,
  onEditOnboarding,
  onResetAllData,
}: SettingsScreenProps) {
  const [notifStatus, setNotifStatus] = useState<string>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'Unsupported';
    }
    return window.Notification.permission;
  });
  const [confirmReset, setConfirmReset] = useState(false);
  const [cartesiaReady, setCartesiaReady] = useState<boolean | null>(null);
  const [voiceTestNote, setVoiceTestNote] = useState<string>('');

  useEffect(() => {
    let active = true;
    void audioEngine.checkCartesiaStatus().then((ready) => {
      if (active) setCartesiaReady(ready);
    });
    const unsubscribe = audioEngine.subscribeSpeechStatus((msg) => {
      if (active) setVoiceTestNote(msg);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const requestNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifStatus('Unsupported');
      return;
    }
    try {
      const result = await window.Notification.requestPermission();
      setNotifStatus(result);
      onUpdateSettings({ notificationsEnabled: result === 'granted' });
    } catch {
      setNotifStatus('Blocked');
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-8 pt-6 space-y-5">
      <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
        Settings
      </h1>

      <section className="rounded-3xl bg-[#1E1E1E] border border-white/[0.06] p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white text-[#121212] flex items-center justify-center shrink-0">
            <Volume2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="font-display text-base font-bold text-white">Sound &amp; Voice</h2>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs text-white/60 mb-2">
            <label htmlFor="settings-volume">Safe Volume Cap</label>
            <span className="font-mono text-white tabular-nums">
              {Math.round(settings.volume * 100)}%
            </span>
          </div>
          <input
            id="settings-volume"
            type="range"
            min={0.1}
            max={0.85}
            step={0.05}
            value={settings.volume}
            onChange={(e) => onUpdateSettings({ volume: Number(e.target.value) })}
            className="w-full accent-[#F57C14]"
          />
        </div>

        <div className="flex items-center justify-between gap-4 pt-2 border-t border-white/[0.06]">
          <span className="text-sm font-medium text-white">Voice callouts (TTS)</span>
          <button
            type="button"
            role="switch"
            aria-checked={settings.ttsEnabled}
            onClick={() => onUpdateSettings({ ttsEnabled: !settings.ttsEnabled })}
            className={`min-h-[40px] px-4 rounded-full text-xs font-semibold cursor-pointer ${
              settings.ttsEnabled ? 'bg-[#F57C14] text-white' : 'bg-[#2A2A2A] text-white/60'
            }`}
          >
            {settings.ttsEnabled ? 'On' : 'Off'}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() =>
              audioEngine.speak(
                `Get up right now! You said you wanted ${userGoal || 'greatness'}. Move!`,
                { rate: 1.12, volume: settings.volume, voiceStyle: 'hard' }
              )
            }
            className="min-h-[42px] px-4 rounded-full bg-[#2A2A2A] hover:bg-[#343434] text-xs font-semibold text-white cursor-pointer"
          >
            Test Voice Coach
          </button>
          <p className="text-xs text-white/55">
            {voiceTestNote
              ? voiceTestNote
              : cartesiaReady === null
                ? 'Checking Cartesia AI Voice...'
                : cartesiaReady
                  ? 'Cartesia AI Voice: Active'
                  : 'Browser Voice Fallback (Add CARTESIA_API_KEY for Cartesia Sonic)'}
          </p>
        </div>
      </section>

      <section className="rounded-3xl bg-[#1E1E1E] border border-white/[0.06] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white text-[#121212] flex items-center justify-center shrink-0">
              <Accessibility className="w-5 h-5" aria-hidden="true" />
            </div>
            <span className="text-sm font-medium text-white">Accessible movement default</span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.accessibleChallengeDefault}
            onClick={() =>
              onUpdateSettings({
                accessibleChallengeDefault: !settings.accessibleChallengeDefault,
              })
            }
            className={`min-h-[40px] px-4 rounded-full text-xs font-semibold cursor-pointer ${
              settings.accessibleChallengeDefault
                ? 'bg-[#F57C14] text-white'
                : 'bg-[#2A2A2A] text-white/60'
            }`}
          >
            {settings.accessibleChallengeDefault ? 'On' : 'Off'}
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 pt-3 border-t border-white/[0.06]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white text-[#121212] flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-medium text-white">Notifications</p>
              <p className="text-xs text-white/50">{notifStatus}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={requestNotifications}
            className="min-h-[40px] px-4 rounded-full bg-[#2A2A2A] text-xs font-semibold text-white cursor-pointer"
          >
            Allow
          </button>
        </div>
      </section>

      <section className="rounded-3xl bg-[#1E1E1E] border border-white/[0.06] p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2.5 text-[#F57C14]">
          <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-white">
            Browser Alarm Limitations
          </h2>
        </div>
        <p className="text-xs text-white/65 leading-relaxed">
          Browsers pause timers and block audio when your phone is locked or closed. For guaranteed wake-ups, pair a native Clock alarm with an iOS Shortcut (&ldquo;When Alarm Stopped → Open URL&rdquo;) or package with Capacitor local notifications (<code className="text-white">SCHEDULE_EXACT_ALARM</code>).
        </p>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <button
          type="button"
          onClick={onEditOnboarding}
          className="min-h-[44px] px-5 rounded-full bg-[#1E1E1E] border border-white/[0.08] text-xs font-semibold text-white cursor-pointer"
        >
          Edit My Goals
        </button>

        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="min-h-[44px] px-5 rounded-full bg-[#1E1E1E] border border-white/[0.08] text-xs font-semibold text-white/70 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setConfirmReset(false);
                onResetAllData();
              }}
              className="min-h-[44px] px-4 rounded-full bg-[#F57C14] text-white text-xs font-bold cursor-pointer"
            >
              Confirm Reset
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="min-h-[44px] px-4 rounded-full bg-[#2A2A2A] text-white text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
