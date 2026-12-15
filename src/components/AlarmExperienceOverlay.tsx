import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  Check,
  Hand,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  MOVEMENT_OPTIONS,
  calculateChallengeXp,
  calculateCurrentStreak,
  determineAlarmStage,
  getLevelProgress,
  getStageMessages,
  toLocalDateISO,
  verifyStationCode,
} from '../core/discipline';
import {
  createInitialPushupState,
  extractFrameMetrics,
  stepPushupTracker,
} from '../core/pushupDetector';
import type {
  AlarmConfig,
  AlarmFlowView,
  AlarmStage,
  AppSettings,
  ChallengeRecord,
  DailyVoiceMemo,
  MovementType,
  UserProfile,
} from '../types/beast';
import { audioEngine } from '../utils/audioEngine';
import { loadMemoAudioBlob } from '../utils/memoAudioStore';
import { BrandEmblem } from './BrandEmblem';

interface AlarmExperienceOverlayProps {
  alarm: AlarmConfig;
  profile: UserProfile;
  settings: AppSettings;
  qrStationCode: string;
  history: ChallengeRecord[];
  xp: number;
  activeMemo?: DailyVoiceMemo | null;
  isSimulation: boolean;
  onCompleteMission: (result: {
    alarmTime: string;
    stageReached: AlarmStage;
    xpEarned: number;
    movementType: MovementType;
    movementCount: number;
  }) => void;
  onExitSimulation: () => void;
}

const WAVE_HEIGHTS = [0.35, 0.75, 0.5, 0.95, 0.65, 1, 0.55, 0.85, 0.45, 0.9, 0.6, 0.4];

export function AlarmExperienceOverlay({
  alarm,
  profile,
  settings,
  qrStationCode,
  history,
  xp,
  activeMemo = null,
  isSimulation,
  onCompleteMission,
  onExitSimulation,
}: AlarmExperienceOverlayProps) {
  const [view, setView] = useState<AlarmFlowView>('stage');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [localVolume, setLocalVolume] = useState(settings.volume);
  const [now, setNow] = useState(() => new Date());

  // QR Scanner state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [codeError, setCodeError] = useState('');
  const [holdProgress, setHoldProgress] = useState(0);
  const [qrCompleted, setQrCompleted] = useState(false);

  // Movement Challenge & Camera Push-Up Tracker state
  const [movementType, setMovementType] = useState<MovementType>(
    settings.accessibleChallengeDefault ? 'stretch-breaths' : alarm.movementType || 'pushups'
  );
  const targetReps = alarm.movementTarget || 5;
  const [repsDone, setRepsDone] = useState(0);
  const [pushupCamActive, setPushupCamActive] = useState(false);
  const [pushupCamError, setPushupCamError] = useState('');
  const [pushupTracker, setPushupTracker] = useState(() => createInitialPushupState());

  const [earnedRecord, setEarnedRecord] = useState<{
    xpEarned: number;
    stageReached: AlarmStage;
    newStreak: number;
    newXp: number;
  } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pushupVideoRef = useRef<HTMLVideoElement | null>(null);
  const pushupCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevFrameRef = useRef<Uint8ClampedArray | null>(null);
  const trackerRef = useRef(createInitialPushupState());
  const streamRef = useRef<MediaStream | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const lastSpokenStageRef = useRef<number>(0);
  const autoStartedPushupRef = useRef(false);

  const activeStage: AlarmStage = determineAlarmStage(elapsedSeconds);
  const stageCopy = getStageMessages(activeStage, profile);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setPushupCamActive(false);
    prevFrameRef.current = null;
  }, []);

  const startCameraScanner = useCallback(async () => {
    setCameraError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Camera unavailable. Enter code or tap out-of-bed check-in.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 60);
    } catch {
      setCameraError('Camera blocked. Enter code or tap out-of-bed check-in.');
    }
  }, []);

  const startPushupCamera = useCallback(async () => {
    setPushupCamError('');
    stopCamera();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setPushupCamError('Camera unavailable — allow camera or switch to accessible breaths.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
      });
      streamRef.current = stream;
      trackerRef.current = { ...createInitialPushupState(), reps: repsDone };
      setPushupTracker(trackerRef.current);
      setPushupCamActive(true);
      window.setTimeout(() => {
        if (pushupVideoRef.current) {
          pushupVideoRef.current.srcObject = stream;
          void pushupVideoRef.current.play();
        }
      }, 60);
    } catch {
      setPushupCamError('Camera blocked — allow camera or switch to accessible breaths.');
    }
  }, [repsDone, stopCamera]);

  const handleFinishMovement = useCallback(() => {
    audioEngine.stopAll();
    stopCamera();
    audioEngine.playSuccessChime(localVolume);

    const todayISO = toLocalDateISO(new Date());
    const currentStreak = calculateCurrentStreak(history, todayISO);
    const nextStreak =
      history.some((h) => h.dateISO === todayISO) ? currentStreak : currentStreak + 1;
    const xpEarned = calculateChallengeXp({
      stageReached: activeStage,
      currentStreak,
      completedQr: qrCompleted,
    });

    setEarnedRecord({
      xpEarned,
      stageReached: activeStage,
      newStreak: nextStreak,
      newXp: xp + xpEarned,
    });
    setView('completed');
    onCompleteMission({
      alarmTime: alarm.time,
      stageReached: activeStage,
      xpEarned,
      movementType,
      movementCount: targetReps,
    });
  }, [activeStage, alarm.time, history, localVolume, movementType, onCompleteMission, qrCompleted, stopCamera, targetReps, xp]);

  // Live clock + escalation + auto-open scanner if user didn't wake in Stage 3
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
      if (view !== 'completed') {
        setElapsedSeconds((prev) => {
          const next = prev + 1;
          if (view === 'stage' && next === 450) {
            setView('qr-scanner');
            void startCameraScanner();
          }
          return next;
        });
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [startCameraScanner, view]);

  // Audio & Stage 2/3 Voice Loop
  useEffect(() => {
    if (view === 'completed') {
      audioEngine.stopAll();
      return;
    }

    if (muted) {
      audioEngine.stopAlarmLoop();
    } else {
      audioEngine.startAlarmLoop(activeStage, alarm.soundPreset, localVolume);
    }

    const playStageVoice = () => {
      if (activeStage === 2 && activeMemo) {
        if (activeMemo.hasStoredAudio) {
          void loadMemoAudioBlob(activeMemo.id).then((blob) => {
            if (blob) {
              void audioEngine.playAudioBlob(blob, localVolume);
            } else {
              audioEngine.speak(activeMemo.script || stageCopy.ttsScript, {
                rate: activeMemo.tone === 'calm' ? 0.98 : 1.08,
                volume: localVolume,
                voiceStyle: activeMemo.tone,
              });
            }
          });
          return;
        }
        audioEngine.speak(activeMemo.script || stageCopy.ttsScript, {
          rate: activeMemo.tone === 'calm' ? 0.98 : 1.08,
          volume: localVolume,
          voiceStyle: activeMemo.tone,
        });
        return;
      }

      audioEngine.speak(stageCopy.ttsScript, {
        rate: activeStage === 3 ? 1.12 : 1.1,
        volume: localVolume,
        voiceStyle: activeStage === 3 ? 'male-laugh' : 'hard',
      });
    };

    if (activeStage === 1) {
      lastSpokenStageRef.current = 1;
    }

    if (settings.ttsEnabled && !muted && activeStage >= 2 && lastSpokenStageRef.current !== activeStage) {
      lastSpokenStageRef.current = activeStage;
      playStageVoice();
    }

    let repeatSpeechTimer: number | null = null;
    if (settings.ttsEnabled && !muted && activeStage >= 2) {
      repeatSpeechTimer = window.setInterval(() => {
        playStageVoice();
      }, activeStage === 3 ? 13000 : 16000);
    }

    return () => {
      if (repeatSpeechTimer !== null) window.clearInterval(repeatSpeechTimer);
    };
  }, [activeMemo, activeStage, alarm.soundPreset, localVolume, muted, settings.ttsEnabled, stageCopy.ttsScript, view]);

  useEffect(() => {
    return () => {
      audioEngine.stopAll();
      stopCamera();
      if (holdTimerRef.current !== null) window.clearInterval(holdTimerRef.current);
    };
  }, [stopCamera]);

  // QR Frame Scanning
  useEffect(() => {
    if (!cameraActive || view !== 'qr-scanner') return;
    let rafId = 0;
    let active = true;

    const scanFrame = () => {
      if (!active) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const decoded = jsQR(imageData.data, imageData.width, imageData.height);
          if (decoded && verifyStationCode(decoded.data, qrStationCode)) {
            stopCamera();
            setQrCompleted(true);
            audioEngine.playTapTick(localVolume);
            setView('movement-challenge');
            return;
          }
        }
      }
      rafId = window.requestAnimationFrame(scanFrame);
    };

    rafId = window.requestAnimationFrame(scanFrame);
    return () => {
      active = false;
      window.cancelAnimationFrame(rafId);
    };
  }, [cameraActive, localVolume, qrStationCode, stopCamera, view]);

  // Live Push-Up Camera Tracking (Hands on Floor + Shoulder Depth)
  useEffect(() => {
    if (!pushupCamActive || view !== 'movement-challenge') return;
    const analysisW = 64;
    const analysisH = 48;
    const intervalId = window.setInterval(() => {
      const video = pushupVideoRef.current;
      const canvas = pushupCanvasRef.current;
      if (!video || !canvas || video.readyState !== video.HAVE_ENOUGH_DATA) return;

      canvas.width = analysisW;
      canvas.height = analysisH;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, analysisW, analysisH);
      const rgba = ctx.getImageData(0, 0, analysisW, analysisH).data;
      const metrics = extractFrameMetrics(rgba, prevFrameRef.current, analysisW, analysisH);
      prevFrameRef.current = new Uint8ClampedArray(rgba);

      const prevState = trackerRef.current;
      const nextState = stepPushupTracker(prevState, metrics, Date.now());
      trackerRef.current = nextState;
      setPushupTracker(nextState);

      if (nextState.reps > prevState.reps) {
        audioEngine.playTapTick(localVolume);
        setRepsDone(nextState.reps);
        if (nextState.reps >= targetReps) {
          handleFinishMovement();
        }
      }
    }, 85);

    return () => window.clearInterval(intervalId);
  }, [handleFinishMovement, localVolume, pushupCamActive, targetReps, view]);

  // Auto-open camera scanner for Scan & Count as soon as movement challenge starts
  useEffect(() => {
    if (view === 'movement-challenge' && movementType !== 'stretch-breaths') {
      if (!autoStartedPushupRef.current) {
        autoStartedPushupRef.current = true;
        void startPushupCamera();
      }
    } else {
      autoStartedPushupRef.current = false;
    }
  }, [movementType, startPushupCamera, view]);

  const handleTapStop = () => {
    setView('movement-challenge');
  };

  const handleOpenScanner = () => {
    setView('qr-scanner');
    void startCameraScanner();
  };

  const handleVerifyManualCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (verifyStationCode(codeInput, qrStationCode)) {
      setCodeError('');
      stopCamera();
      setQrCompleted(true);
      audioEngine.playTapTick(localVolume);
      setView('movement-challenge');
    } else {
      setCodeError(`Enter ${qrStationCode}`);
    }
  };

  const startStandingHold = () => {
    if (holdTimerRef.current !== null) return;
    setHoldProgress(10);
    holdTimerRef.current = window.setInterval(() => {
      setHoldProgress((prev) => {
        if (prev >= 100) {
          if (holdTimerRef.current !== null) {
            window.clearInterval(holdTimerRef.current);
            holdTimerRef.current = null;
          }
          stopCamera();
          audioEngine.playTapTick(localVolume);
          setView('movement-challenge');
          return 100;
        }
        return prev + 15;
      });
    }, 120);
  };

  const stopStandingHold = () => {
    if (holdTimerRef.current !== null) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldProgress(0);
  };

  const handleCountRep = () => {
    const next = repsDone + 1;
    setRepsDone(next);
    trackerRef.current = { ...trackerRef.current, reps: next };
    audioEngine.playTapTick(localVolume);
    if (next >= targetReps) {
      handleFinishMovement();
    }
  };

  const clockString = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const secondsString = String(now.getSeconds()).padStart(2, '0');
  const stageCountdownRem =
    activeStage === 1
      ? Math.max(0, 120 - elapsedSeconds)
      : activeStage === 2
        ? Math.max(0, 420 - elapsedSeconds)
        : Math.max(0, 450 - elapsedSeconds);

  const formatMmSs = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Active morning alarm"
      className="fixed inset-0 z-50 bg-[#121212] text-white flex flex-col justify-between overflow-y-auto px-5 py-6 sm:px-10 sm:py-8"
    >
      {/* Minimal Header */}
      <div className="max-w-3xl w-full mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <BrandEmblem size="sm" className="ring-1 ring-[#D6A84F]/50" />
          <span className="text-xs font-semibold text-[#D6A84F]">
            {view === 'stage'
              ? stageCopy.badge
              : view === 'qr-scanner'
                ? 'Scanner'
                : view === 'movement-challenge'
                  ? `${targetReps} ${MOVEMENT_OPTIONS[movementType].label}`
                  : 'Done'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {view !== 'completed' && (
            <button
              type="button"
              aria-label={
                view === 'movement-challenge'
                  ? muted
                    ? 'Unmute alarm sound'
                    : 'Mute alarm sound'
                  : 'Mute sound — opens push-ups challenge'
              }
              title={
                view === 'movement-challenge'
                  ? 'Toggle sound'
                  : 'To mute the alarm, complete 5 push-ups'
              }
              onClick={() => {
                if (view !== 'movement-challenge') {
                  setView('movement-challenge');
                  return;
                }
                setMuted((m) => !m);
              }}
              className="min-h-[42px] px-3.5 rounded-full bg-[#1E1E1E] border border-[#D6A84F]/25 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {muted ? (
                <VolumeX className="w-4 h-4 text-white/60" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#D6A84F]" aria-hidden="true" />
              )}
              <span>{muted ? 'Muted' : 'Sound'}</span>
            </button>
          )}

          {view !== 'completed' && (
            <button
              type="button"
              disabled
              aria-disabled="true"
              aria-label={isSimulation ? 'Close locked while alarm is active' : 'Close locked until push-ups completed'}
              title="Finish push-ups to stop the alarm"
              className="min-h-[42px] min-w-[42px] rounded-full bg-[#1E1E1E] border border-white/10 text-white/30 opacity-40 flex items-center justify-center cursor-not-allowed"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Main Body */}
      <div className="max-w-2xl w-full mx-auto my-auto py-8">
        {view === 'stage' && (
          <div className="space-y-8 text-center flex flex-col items-center">
            <div className="flex items-center justify-center gap-1.5 h-10" aria-hidden="true">
              {WAVE_HEIGHTS.map((h, idx) => (
                <div
                  key={idx}
                  className="w-1.5 rounded-full animate-wave-bar bg-gradient-to-t from-[#D6A84F] via-[#F57C14] to-[#F3CF7A]"
                  style={{
                    height: `${Math.round(h * 40)}px`,
                    animationDelay: `${idx * 75}ms`,
                  }}
                />
              ))}
            </div>

            <div className="space-y-2">
              <div className="font-mono text-6xl sm:text-8xl font-bold tracking-tight text-white tabular-nums leading-none">
                {clockString}
                <span className="text-3xl sm:text-5xl text-[#F57C14] ml-1.5">:{secondsString}</span>
              </div>
              <p className="font-mono text-xs text-[#D6A84F]/80 tabular-nums">
                {activeStage === 1
                  ? `Stage 2 in ${formatMmSs(stageCountdownRem)}`
                  : activeStage === 2
                    ? `Stage 3 in ${formatMmSs(stageCountdownRem)}`
                    : elapsedSeconds < 450
                      ? `Scanner opens in ${formatMmSs(stageCountdownRem)}`
                      : 'No wake-up detected'}
              </p>
            </div>

            <div className="space-y-2">
              <h1
                className={`font-display font-extrabold tracking-tight leading-none ${
                  activeStage === 3
                    ? 'text-5xl sm:text-8xl bg-gradient-to-r from-[#F3CF7A] via-[#D6A84F] to-[#F57C14] bg-clip-text text-transparent'
                    : activeStage === 2
                      ? 'text-4xl sm:text-5xl text-[#F3CF7A]'
                      : 'text-3xl sm:text-4xl text-white'
                }`}
              >
                {stageCopy.headline}
              </h1>
              {stageCopy.subline && (
                <p className="text-base sm:text-xl text-white/75">{stageCopy.subline}</p>
              )}
            </div>

            <div className="w-full max-w-sm space-y-3 pt-2">
              <button
                type="button"
                onClick={handleTapStop}
                className="w-full min-h-[60px] px-8 py-4 rounded-full bg-gradient-to-r from-[#FF8B1F] via-[#F57C14] to-[#D95F08] ring-1 ring-[#F3CF7A]/50 hover:brightness-110 active:scale-[0.98] text-white font-display font-extrabold text-lg tracking-wide shadow-xl shadow-[#F57C14]/30 transition-all cursor-pointer"
              >
                STOP · DO {targetReps} PUSH-UPS
              </button>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                {([1, 2, 3] as AlarmStage[]).map((stageNum) => (
                  <button
                    key={stageNum}
                    type="button"
                    onClick={() =>
                      setElapsedSeconds(stageNum === 1 ? 0 : stageNum === 2 ? 120 : 420)
                    }
                    className={`min-h-[40px] px-4 rounded-full text-xs font-semibold border cursor-pointer ${
                      activeStage === stageNum
                        ? 'bg-[#D6A84F] text-[#121212] border-[#F3CF7A]'
                        : 'bg-[#1E1E1E] text-white/65 border-white/10 hover:text-white'
                    }`}
                  >
                    Stage {stageNum}
                  </button>
                ))}
                <button
                  type="button"
                  aria-label="Play alarm sound and voice shout"
                  onClick={() => {
                    setMuted(false);
                    audioEngine.startAlarmLoop(activeStage, alarm.soundPreset, localVolume);
                    if (activeStage === 2 && activeMemo) {
                      if (activeMemo.hasStoredAudio) {
                        void loadMemoAudioBlob(activeMemo.id).then((blob) => {
                          if (blob) {
                            void audioEngine.playAudioBlob(blob, localVolume);
                          } else {
                            audioEngine.speak(activeMemo.script || stageCopy.ttsScript, {
                              rate: activeMemo.tone === 'calm' ? 0.98 : 1.08,
                              volume: localVolume,
                              voiceStyle: activeMemo.tone,
                            });
                          }
                        });
                      } else {
                        audioEngine.speak(activeMemo.script || stageCopy.ttsScript, {
                          rate: activeMemo.tone === 'calm' ? 0.98 : 1.08,
                          volume: localVolume,
                          voiceStyle: activeMemo.tone,
                        });
                      }
                    } else if (activeStage >= 2) {
                      audioEngine.speak(stageCopy.ttsScript, {
                        rate: activeStage === 3 ? 1.12 : 1.1,
                        volume: localVolume,
                        voiceStyle: activeStage === 3 ? 'male-laugh' : 'hard',
                      });
                    }
                  }}
                  className="min-h-[40px] px-4 rounded-full text-xs font-semibold bg-[#1E1E1E] text-[#F57C14] border border-[#F57C14]/45 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sound</span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenScanner}
                  className="min-h-[40px] px-4 rounded-full text-xs font-semibold bg-[#1E1E1E] text-[#F3CF7A] border border-[#D6A84F]/35 cursor-pointer"
                >
                  Scanner
                </button>
              </div>
            </div>
          </div>
        )}

        {/* QR Scanner */}
        {view === 'qr-scanner' && (
          <div className="max-w-md mx-auto space-y-5 text-center">
            <h1 className="font-display text-3xl font-extrabold text-white">
              Scan to Wake Up
            </h1>

            <div className="rounded-3xl bg-[#1E1E1E] border border-[#D6A84F]/25 p-5 space-y-4">
              {cameraActive ? (
                <div className="space-y-3">
                  <div className="relative rounded-2xl overflow-hidden bg-black aspect-video border border-[#D6A84F]">
                    <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
                    <canvas ref={canvasRef} className="hidden" />
                  </div>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="w-full min-h-[42px] rounded-full bg-[#2A2A2A] text-xs font-semibold text-white cursor-pointer"
                  >
                    Stop Camera
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void startCameraScanner()}
                  className="w-full min-h-[52px] px-5 rounded-full bg-gradient-to-r from-[#FF8B1F] to-[#F57C14] ring-1 ring-[#F3CF7A]/40 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Camera className="w-4 h-4" aria-hidden="true" />
                  <span>Open Camera Scanner</span>
                </button>
              )}

              {cameraError && <p className="text-xs text-[#F3CF7A]">{cameraError}</p>}

              <form onSubmit={handleVerifyManualCode} className="flex gap-2">
                <input
                  id="station-code-input"
                  aria-label="Station code"
                  type="text"
                  value={codeInput}
                  onChange={(e) => {
                    setCodeInput(e.target.value);
                    if (codeError) setCodeError('');
                  }}
                  placeholder={qrStationCode}
                  className="flex-1 min-h-[44px] px-4 rounded-full bg-[#121212] border border-white/10 text-white font-mono text-sm uppercase placeholder:text-white/30"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-full bg-[#D6A84F] text-[#121212] font-bold text-xs cursor-pointer shrink-0"
                >
                  Verify
                </button>
              </form>
              {codeError && <p className="text-xs text-[#F57C14]">{codeError}</p>}

              <button
                type="button"
                onMouseDown={startStandingHold}
                onMouseUp={stopStandingHold}
                onMouseLeave={stopStandingHold}
                onTouchStart={startStandingHold}
                onTouchEnd={stopStandingHold}
                onClick={() => {
                  if (holdProgress === 0) setView('movement-challenge');
                }}
                className="relative w-full min-h-[48px] rounded-full bg-[#2A2A2A] text-white font-semibold text-xs overflow-hidden cursor-pointer"
              >
                <span
                  className="absolute inset-y-0 left-0 bg-[#D6A84F]/40 transition-all"
                  style={{ width: `${holdProgress}%` }}
                />
                <span className="relative z-10 inline-flex items-center gap-2">
                  <Hand className="w-4 h-4 text-[#D6A84F]" aria-hidden="true" />
                  <span>I&apos;m Up — Start {targetReps} Push-Ups</span>
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Push-Ups Challenge: Scan & Count Only */}
        {view === 'movement-challenge' && (
          <div className="max-w-md mx-auto text-center space-y-5">
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white">
              {targetReps} {MOVEMENT_OPTIONS[movementType].label}
            </h1>

            <div className="rounded-3xl bg-[#1E1E1E] border border-[#D6A84F]/30 p-6 space-y-5">
              <div className="font-mono text-6xl font-bold text-[#F3CF7A] tabular-nums">
                {repsDone}
                <span className="text-white/35 text-4xl"> / {targetReps}</span>
              </div>

              {/* Live Push-Up Camera Scanner (Hands on Floor + Shoulder Depth) */}
              {movementType !== 'stretch-breaths' && (
                pushupCamActive ? (
                  <div className="space-y-3 text-left">
                    <div className="relative rounded-2xl overflow-hidden bg-black aspect-video border-2 border-[#D6A84F]">
                      <video
                        ref={pushupVideoRef}
                        playsInline
                        muted
                        className="w-full h-full object-cover scale-x-[-1]"
                      />
                      <canvas ref={pushupCanvasRef} className="hidden" />

                      {/* Shoulder line overlay */}
                      <div className="absolute inset-x-4 top-[14%] bottom-[30%] border border-dashed border-[#F3CF7A]/60 rounded-xl pointer-events-none flex items-start justify-between p-2">
                        <span className="text-[10px] font-mono font-bold bg-[#121212]/80 text-[#F3CF7A] px-2 py-0.5 rounded">
                          SHOULDER: {pushupTracker.phase === 'down' ? 'DOWN — PRESS UP' : 'UP'}
                        </span>
                        <span className="text-[10px] font-mono bg-[#121212]/80 text-white px-2 py-0.5 rounded tabular-nums">
                          {Math.round(pushupTracker.shoulderDepth * 100)}%
                        </span>
                      </div>

                      {/* Hands stuck on floor zone overlay */}
                      <div
                        className={`absolute inset-x-4 bottom-2 h-[24%] rounded-xl border-2 pointer-events-none flex items-center justify-center ${
                          pushupTracker.handsPlanted
                            ? 'border-[#D6A84F] bg-[#D6A84F]/15'
                            : 'border-[#F57C14] bg-[#F57C14]/15'
                        }`}
                      >
                        <span className="text-[11px] font-mono font-bold bg-[#121212]/85 text-white px-2.5 py-0.5 rounded">
                          {pushupTracker.handsPlanted
                            ? 'HANDS ON FLOOR LOCKED'
                            : 'PUT HANDS STEADY ON FLOOR'}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={stopCamera}
                      className="w-full min-h-[40px] rounded-full bg-[#2A2A2A] text-xs font-semibold text-white/80 cursor-pointer"
                    >
                      Stop Push-Up Camera
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => void startPushupCamera()}
                    className="w-full min-h-[56px] px-5 rounded-full bg-gradient-to-r from-[#FF8B1F] via-[#F57C14] to-[#D95F08] ring-1 ring-[#F3CF7A]/40 hover:brightness-110 text-white font-display font-extrabold text-base inline-flex items-center justify-center gap-2 shadow-xl shadow-[#F57C14]/25 cursor-pointer"
                  >
                    <Camera className="w-5 h-5" aria-hidden="true" />
                    <span>Scan &amp; Count {MOVEMENT_OPTIONS[movementType].label}</span>
                  </button>
                )
              )}

              {pushupCamError && <p className="text-xs text-[#F3CF7A]">{pushupCamError}</p>}

              <div className="h-3 w-full rounded-full hashed-progress-track overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#D6A84F] via-[#F57C14] to-[#F3CF7A] transition-all duration-200"
                  style={{ width: `${Math.min(100, Math.round((repsDone / targetReps) * 100))}%` }}
                />
              </div>

              {movementType === 'stretch-breaths' ? (
                <button
                  type="button"
                  onClick={handleCountRep}
                  className="w-full min-h-[60px] rounded-full bg-gradient-to-r from-[#FF8B1F] via-[#F57C14] to-[#D95F08] ring-1 ring-[#F3CF7A]/40 hover:brightness-110 active:scale-[0.97] text-white font-display font-extrabold text-lg shadow-xl shadow-[#F57C14]/25 transition-all cursor-pointer"
                >
                  COUNT BREATH ({repsDone + 1}/{targetReps})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    stopCamera();
                    setMovementType('stretch-breaths');
                    setRepsDone(0);
                  }}
                  className="min-h-[40px] text-xs text-white/55 hover:text-white underline underline-offset-4 cursor-pointer"
                >
                  Switch to accessible breaths
                </button>
              )}
            </div>
          </div>
        )}

        {/* Mission Completed */}
        {view === 'completed' && earnedRecord && (
          <div className="max-w-md mx-auto text-center space-y-6">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[#D6A84F]/15 border border-[#D6A84F]/50 mx-auto">
              <Sparkles className="w-8 h-8 text-[#F3CF7A]" aria-hidden="true" />
            </div>

            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white">
              MISSION COMPLETED. YOU&apos;RE UP.
            </h1>

            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl bg-[#1E1E1E] border border-[#D6A84F]/20 p-4">
                <p className="text-xs text-white/50">XP</p>
                <p className="font-mono text-xl font-bold text-[#F3CF7A] tabular-nums mt-1">
                  +{earnedRecord.xpEarned}
                </p>
              </div>
              <div className="rounded-2xl bg-[#1E1E1E] border border-white/[0.06] p-4">
                <p className="text-xs text-white/50">Streak</p>
                <p className="font-mono text-xl font-bold text-white tabular-nums mt-1">
                  {earnedRecord.newStreak}d
                </p>
              </div>
              <div className="rounded-2xl bg-[#1E1E1E] border border-[#D6A84F]/20 p-4">
                <p className="text-xs text-white/50">Rank</p>
                <p className="font-display text-sm font-bold text-[#D6A84F] mt-1 truncate">
                  {getLevelProgress(earnedRecord.newXp).current.title}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onExitSimulation}
              className="w-full min-h-[54px] px-8 rounded-full bg-gradient-to-r from-[#F3CF7A] via-[#D6A84F] to-[#B5852A] hover:brightness-110 text-[#121212] font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>Back to Dashboard</span>
            </button>
          </div>
        )}
      </div>

      {/* Volume Footer */}
      <div className="max-w-3xl w-full mx-auto flex items-center justify-center gap-3 text-xs text-white/40">
        {view !== 'completed' && (
          <>
            <span>Volume</span>
            <input
              type="range"
              aria-label="Safe alarm volume"
              min={0.1}
              max={0.85}
              step={0.05}
              value={localVolume}
              onChange={(e) => setLocalVolume(Number(e.target.value))}
              className="w-28 accent-[#D6A84F]"
            />
          </>
        )}
      </div>
    </div>
  );
}
