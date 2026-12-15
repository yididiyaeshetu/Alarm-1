import { useEffect, useState } from 'react';
import { Download, Play, Plus, QrCode, RefreshCw, Trash2, Volume2 } from 'lucide-react';
import QRCode from 'qrcode';
import { MOVEMENT_OPTIONS, formatTime12Or24 } from '../core/discipline';
import type { AlarmConfig, ChallengeMode, MovementType, SoundPreset } from '../types/beast';
import { audioEngine } from '../utils/audioEngine';

interface AlarmSetupScreenProps {
  alarms: AlarmConfig[];
  qrStationCode: string;
  volume: number;
  onSaveAlarm: (alarm: AlarmConfig) => void;
  onDeleteAlarm: (alarmId: string) => void;
  onToggleAlarm: (alarmId: string) => void;
  onRegenerateQrCode: () => void;
  onTestAlarm: (alarmId: string) => void;
}

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const SOUND_LABELS: Array<{ id: SoundPreset; name: string }> = [
  { id: 'over-the-horizon', name: 'Over the Horizon' },
  { id: 'dawn-pulse', name: 'Dawn Pulse' },
  { id: 'savage-horn', name: 'Savage Horn' },
  { id: 'beast-siren', name: 'Beast Siren' },
];

export function AlarmSetupScreen({
  alarms,
  qrStationCode,
  volume,
  onSaveAlarm,
  onDeleteAlarm,
  onToggleAlarm,
  onRegenerateQrCode,
  onTestAlarm,
}: AlarmSetupScreenProps) {
  const [selectedId, setSelectedId] = useState<string>(alarms[0]?.id ?? '');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const activeAlarm = alarms.find((a) => a.id === selectedId) ?? alarms[0];

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(qrStationCode, {
      width: 240,
      margin: 2,
      color: { dark: '#121212', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [qrStationCode]);

  const handleAddAlarm = () => {
    const newAlarm: AlarmConfig = {
      id: `alarm-${Date.now()}`,
      label: 'Morning Grind',
      time: '06:00',
      enabled: true,
      repeatDays: [1, 2, 3, 4, 5],
      soundPreset: 'over-the-horizon',
      challengeMode: 'qr-and-move',
      movementType: 'pushups',
      movementTarget: 5,
    };
    onSaveAlarm(newAlarm);
    setSelectedId(newAlarm.id);
  };

  const updateField = <K extends keyof AlarmConfig>(key: K, value: AlarmConfig[K]) => {
    if (!activeAlarm) return;
    onSaveAlarm({ ...activeAlarm, [key]: value });
  };

  const toggleDay = (dayIdx: number) => {
    if (!activeAlarm) return;
    const exists = activeAlarm.repeatDays.includes(dayIdx);
    const nextDays = exists
      ? activeAlarm.repeatDays.filter((d) => d !== dayIdx)
      : [...activeAlarm.repeatDays, dayIdx].sort((a, b) => a - b);
    updateField('repeatDays', nextDays);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 pt-6 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
          Alarms
        </h1>
        <button
          type="button"
          onClick={handleAddAlarm}
          className="min-h-[44px] px-5 py-2 rounded-full bg-[#F57C14] hover:bg-[#ff8a24] text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>New Alarm</span>
        </button>
      </div>

      <div className="grid lg:grid-cols-[0.9fr_1.3fr] gap-6 items-start">
        <div className="space-y-4">
          <div className="space-y-3">
            {alarms.map((alarm) => {
              const fmt = formatTime12Or24(alarm.time);
              const isSelected = activeAlarm?.id === alarm.id;
              return (
                <div
                  key={alarm.id}
                  className={`rounded-2xl p-4 border transition-colors flex items-center justify-between gap-3 ${
                    isSelected
                      ? 'bg-[#252525] border-[#F57C14]'
                      : 'bg-[#1E1E1E] border-white/[0.06]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(alarm.id)}
                    className="flex-1 text-left cursor-pointer min-h-[44px]"
                  >
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-mono text-2xl font-bold text-white tabular-nums">
                        {fmt.main}
                      </span>
                      <span className="text-xs font-medium text-white/55">{fmt.period}</span>
                    </div>
                    <p className="text-xs text-white/55 mt-0.5">
                      {alarm.label} ·{' '}
                      {alarm.repeatDays.length === 0
                        ? 'Next'
                        : alarm.repeatDays.length === 7
                          ? 'Daily'
                          : alarm.repeatDays.map((d) => DAY_LABELS[d]).join(', ')}
                    </p>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={alarm.enabled}
                      aria-label={`Toggle ${alarm.label}`}
                      onClick={() => onToggleAlarm(alarm.id)}
                      className={`min-h-[40px] px-4 rounded-full text-xs font-semibold cursor-pointer ${
                        alarm.enabled ? 'bg-[#F57C14] text-white' : 'bg-[#2C2C2C] text-white/55'
                      }`}
                    >
                      {alarm.enabled ? 'On' : 'Off'}
                    </button>
                    {alarms.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Delete ${alarm.label}`}
                        onClick={() => onDeleteAlarm(alarm.id)}
                        className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 text-white/50 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="rounded-3xl bg-[#1E1E1E] border border-white/[0.06] p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white text-[#121212] flex items-center justify-center shrink-0">
                <QrCode className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-white">QR Station</h2>
                <p className="text-xs text-white/50 font-mono">{qrStationCode}</p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt={`QR Code for station ${qrStationCode}`}
                  className="w-24 h-24 rounded-xl bg-white p-1 shrink-0"
                />
              )}
              <div className="flex flex-wrap gap-2">
                {qrDataUrl && (
                  <a
                    href={qrDataUrl}
                    download={`wake-the-beast-qr-${qrStationCode}.png`}
                    className="min-h-[40px] px-4 py-2 rounded-full bg-white text-[#121212] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Save QR</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={onRegenerateQrCode}
                  className="min-h-[40px] px-4 py-2 rounded-full bg-[#2A2A2A] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>New</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {activeAlarm && (
          <div className="rounded-3xl bg-[#1E1E1E] border border-white/[0.06] p-6 space-y-5">
            <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
              <h2 className="font-display text-lg font-bold text-white">Edit Alarm</h2>
              <button
                type="button"
                onClick={() => onTestAlarm(activeAlarm.id)}
                className="min-h-[40px] px-4 py-2 rounded-full bg-[#F57C14] hover:bg-[#ff8a24] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Test</span>
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="alarm-label-input" className="block text-xs text-white/55 mb-1.5">
                  Label
                </label>
                <input
                  id="alarm-label-input"
                  type="text"
                  value={activeAlarm.label}
                  onChange={(e) => updateField('label', e.target.value)}
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-[#141414] border border-white/[0.08] text-sm text-white"
                />
              </div>
              <div>
                <label htmlFor="alarm-time-input" className="block text-xs text-white/55 mb-1.5">
                  Time
                </label>
                <input
                  id="alarm-time-input"
                  type="time"
                  value={activeAlarm.time}
                  onChange={(e) => updateField('time', e.target.value)}
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-[#141414] border border-white/[0.08] font-mono text-lg font-bold text-white tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs text-white/55">Repeat</span>
              <div className="grid grid-cols-7 gap-1.5">
                {DAY_LABELS.map((day, idx) => {
                  const active = activeAlarm.repeatDays.includes(idx);
                  return (
                    <button
                      key={day}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleDay(idx)}
                      className={`min-h-[42px] rounded-xl text-xs font-semibold cursor-pointer ${
                        active ? 'bg-[#F57C14] text-white' : 'bg-[#141414] text-white/55'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs text-white/55">Sound</span>
              <div className="grid sm:grid-cols-2 gap-2">
                {SOUND_LABELS.map((preset) => {
                  const selected = activeAlarm.soundPreset === preset.id;
                  return (
                    <div
                      key={preset.id}
                      className={`rounded-2xl p-3 border flex items-center justify-between gap-2 ${
                        selected ? 'border-[#F57C14] bg-[#F57C14]/10' : 'border-white/[0.06] bg-[#141414]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => updateField('soundPreset', preset.id)}
                        className="text-xs font-semibold text-white text-left cursor-pointer"
                      >
                        {preset.name}
                      </button>
                      <button
                        type="button"
                        aria-label={`Preview ${preset.name}`}
                        onClick={() => audioEngine.triggerAlarmBurst(1, preset.id, volume)}
                        className="min-h-[36px] min-w-[36px] rounded-xl bg-white/10 flex items-center justify-center text-[#F57C14] cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs text-white/55">Challenge</span>
              <div className="grid sm:grid-cols-3 gap-2">
                {(
                  [
                    { id: 'qr-and-move', title: 'QR + Move' },
                    { id: 'move-only', title: 'Move Only' },
                    { id: 'accessible-hold', title: 'Accessible' },
                  ] as Array<{ id: ChallengeMode; title: string }>
                ).map((mode) => {
                  const selected = activeAlarm.challengeMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => {
                        if (mode.id === 'accessible-hold') {
                          onSaveAlarm({
                            ...activeAlarm,
                            challengeMode: mode.id,
                            movementType: 'stretch-breaths',
                          });
                        } else {
                          updateField('challengeMode', mode.id);
                        }
                      }}
                      className={`min-h-[44px] rounded-2xl px-3 text-xs font-semibold border cursor-pointer ${
                        selected
                          ? 'bg-[#F57C14] text-white border-[#F57C14]'
                          : 'bg-[#141414] text-white/75 border-white/[0.06]'
                      }`}
                    >
                      {mode.title}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid sm:grid-cols-[1.3fr_0.7fr] gap-4">
              <div>
                <label htmlFor="movement-select" className="block text-xs text-white/55 mb-1.5">
                  Movement
                </label>
                <select
                  id="movement-select"
                  value={activeAlarm.movementType}
                  onChange={(e) => updateField('movementType', e.target.value as MovementType)}
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-[#141414] border border-white/[0.08] text-sm text-white"
                >
                  {(Object.keys(MOVEMENT_OPTIONS) as MovementType[]).map((key) => (
                    <option key={key} value={key}>
                      {MOVEMENT_OPTIONS[key].label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="target-reps-select" className="block text-xs text-white/55 mb-1.5">
                  Reps
                </label>
                <select
                  id="target-reps-select"
                  value={activeAlarm.movementTarget}
                  onChange={(e) => updateField('movementTarget', Number(e.target.value))}
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-[#141414] border border-white/[0.08] font-mono text-sm font-bold text-white"
                >
                  {[5, 10, 15, 20].map((count) => (
                    <option key={count} value={count}>
                      {count}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
