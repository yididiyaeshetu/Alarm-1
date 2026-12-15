import { useEffect, useRef, useState } from 'react';
import { Check, Loader2, Mic, Play, Sparkles, Square, Trash2, Wand2 } from 'lucide-react';
import { buildDailyMemoScript } from '../core/discipline';
import type { DailyVoiceMemo, MemoTone, UserProfile } from '../types/beast';
import { audioEngine } from '../utils/audioEngine';
import { deleteMemoAudioBlob, loadMemoAudioBlob, saveMemoAudioBlob } from '../utils/memoAudioStore';

interface VoiceMemoScreenProps {
  profile: UserProfile;
  memos: DailyVoiceMemo[];
  activeMemoId: string | null;
  volume: number;
  onAddMemo: (memo: DailyVoiceMemo, activate: boolean) => void;
  onDeleteMemo: (memoId: string) => void;
  onSelectActiveMemo: (memoId: string | null) => void;
}

const TONE_OPTIONS: Array<{ id: MemoTone; label: string }> = [
  { id: 'hard', label: 'Savage' },
  { id: 'hype', label: 'Hype' },
  { id: 'male-laugh', label: 'Laugh' },
  { id: 'calm', label: 'Calm' },
];

const RECORDING_BARS = [0.4, 0.85, 0.55, 1, 0.7, 0.9, 0.45, 0.75];

export function VoiceMemoScreen({
  profile,
  memos,
  activeMemoId,
  volume,
  onAddMemo,
  onDeleteMemo,
  onSelectActiveMemo,
}: VoiceMemoScreenProps) {
  const [mode, setMode] = useState<'cartesia' | 'record'>('cartesia');
  const [tone, setTone] = useState<MemoTone>('hard');
  const [title, setTitle] = useState('Morning Motivation');
  const [script, setScript] = useState(() => buildDailyMemoScript(profile, 'hard'));

  const [generating, setGenerating] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [playingId, setPlayingId] = useState<string | null>(null);

  // Mic recorder state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordSecondsRef = useRef(0);

  const stopRecordingTracks = () => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
  };

  useEffect(() => {
    return () => {
      stopRecordingTracks();
      audioEngine.stopSpeech();
    };
  }, []);

  const handleToneChange = (nextTone: MemoTone) => {
    setTone(nextTone);
    setScript(buildDailyMemoScript(profile, nextTone));
  };

  const handleGenerateCartesia = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedScript = script.trim();
    if (!trimmedScript) {
      setStatusMsg('Write a morning script first.');
      return;
    }
    setGenerating(true);
    setStatusMsg('');

    const { blob, error } = await audioEngine.generateCartesiaBlob(trimmedScript, tone);
    const id = `memo-${Date.now()}`;
    const wordCount = trimmedScript.split(/\s+/).filter(Boolean).length;
    const estDuration = Math.max(3, Math.round(wordCount / 2.4));

    if (blob) {
      await saveMemoAudioBlob(id, blob);
      const newMemo: DailyVoiceMemo = {
        id,
        title: title.trim() || 'Daily AI Memo',
        source: 'cartesia',
        tone,
        script: trimmedScript,
        durationSec: estDuration,
        createdAtISO: new Date().toISOString(),
        hasStoredAudio: true,
      };
      onAddMemo(newMemo, true);
      setGenerating(false);
      setStatusMsg('Saved & set for tomorrow’s alarm.');
      setPlayingId(id);
      void audioEngine.playAudioBlob(blob, volume, () => setPlayingId(null));
      return;
    }

    // Still save script memo cleanly if Cartesia key is missing on local preview
    const fallbackMemo: DailyVoiceMemo = {
      id,
      title: title.trim() || 'Daily AI Memo',
      source: 'cartesia',
      tone,
      script: trimmedScript,
      durationSec: estDuration,
      createdAtISO: new Date().toISOString(),
      hasStoredAudio: false,
    };
    onAddMemo(fallbackMemo, true);
    setGenerating(false);
    setStatusMsg(error ? `${error} Saved script for voice playback.` : 'Saved for tomorrow’s alarm.');
  };

  const handleStartRecording = async () => {
    setStatusMsg('');
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setStatusMsg('Microphone recording is unavailable in this browser.');
      return;
    }

    try {
      audioEngine.stopSpeech();
      setPlayingId(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const mimeCandidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
      const supportedMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m));
      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recordSecondsRef.current = 0;
      setRecordSeconds(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const finalDur = Math.max(1, recordSecondsRef.current);
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        stopRecordingTracks();

        if (blob.size === 0) {
          setStatusMsg('No audio captured. Try again.');
          return;
        }

        const id = `memo-${Date.now()}`;
        void saveMemoAudioBlob(id, blob).then(() => {
          const newMemo: DailyVoiceMemo = {
            id,
            title: title.trim() || 'My Voice Memo',
            source: 'recorded',
            tone: 'hard',
            script: 'Personal microphone recording',
            durationSec: finalDur,
            createdAtISO: new Date().toISOString(),
            hasStoredAudio: true,
          };
          onAddMemo(newMemo, true);
          setStatusMsg('Recording saved & set for tomorrow’s alarm.');
          setPlayingId(id);
          void audioEngine.playAudioBlob(blob, volume, () => setPlayingId(null));
        });
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      recordTimerRef.current = window.setInterval(() => {
        recordSecondsRef.current += 1;
        setRecordSeconds(recordSecondsRef.current);
        if (recordSecondsRef.current >= 45) {
          recorder.stop();
        }
      }, 1000);
    } catch {
      stopRecordingTracks();
      setStatusMsg('Microphone blocked. Allow mic access or generate with Cartesia AI.');
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      stopRecordingTracks();
    }
  };

  const handlePlayMemo = async (memo: DailyVoiceMemo) => {
    if (playingId === memo.id) {
      audioEngine.stopSpeech();
      setPlayingId(null);
      return;
    }

    setPlayingId(memo.id);
    if (memo.hasStoredAudio) {
      const blob = await loadMemoAudioBlob(memo.id);
      if (blob) {
        await audioEngine.playAudioBlob(blob, volume, () => setPlayingId(null));
        return;
      }
    }

    audioEngine.speak(memo.script, {
      rate: memo.tone === 'calm' ? 0.98 : 1.08,
      volume,
      voiceStyle: memo.tone,
    });
    window.setTimeout(() => {
      setPlayingId((cur) => (cur === memo.id ? null : cur));
    }, Math.max(2500, memo.durationSec * 1000));
  };

  const handleDelete = (memoId: string) => {
    if (playingId === memoId) {
      audioEngine.stopSpeech();
      setPlayingId(null);
    }
    void deleteMemoAudioBlob(memoId);
    onDeleteMemo(memoId);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 pt-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
          Daily Voice Memos
        </h1>

        <div className="inline-flex rounded-full bg-[#1E1E1E] border border-white/[0.08] p-1">
          <button
            type="button"
            onClick={() => {
              stopRecordingTracks();
              setMode('cartesia');
              setStatusMsg('');
            }}
            className={`min-h-[38px] px-4 rounded-full text-xs font-semibold cursor-pointer ${
              mode === 'cartesia'
                ? 'bg-gradient-to-r from-[#FF8B1F] to-[#F57C14] text-white'
                : 'text-white/60 hover:text-white'
            }`}
          >
            Cartesia AI
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('record');
              setStatusMsg('');
            }}
            className={`min-h-[38px] px-4 rounded-full text-xs font-semibold cursor-pointer ${
              mode === 'record'
                ? 'bg-gradient-to-r from-[#FF8B1F] to-[#F57C14] text-white'
                : 'text-white/60 hover:text-white'
            }`}
          >
            Record Mic
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-[1.1fr_1fr] gap-6 items-start">
        {/* Creator Studio Card */}
        <div className="rounded-3xl bg-[#1E1E1E] border border-[#D6A84F]/25 p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white text-[#121212] flex items-center justify-center shrink-0">
              {mode === 'cartesia' ? (
                <Sparkles className="w-5 h-5 text-[#F57C14]" aria-hidden="true" />
              ) : (
                <Mic className="w-5 h-5 text-[#F57C14]" aria-hidden="true" />
              )}
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-white">
                {mode === 'cartesia' ? 'AI Voice Generator' : 'Record Morning Note'}
              </h2>
              <p className="text-xs text-white/50">
                {mode === 'cartesia'
                  ? 'Generate custom morning motivation with Cartesia Sonic-3'
                  : 'Record your own voice wake-up reminder (up to 45s)'}
              </p>
            </div>
          </div>

          <div>
            <label htmlFor="memo-title-input" className="block text-xs text-white/55 mb-1.5">
              Memo Title
            </label>
            <input
              id="memo-title-input"
              type="text"
              maxLength={60}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Morning Motivation"
              className="w-full min-h-[44px] px-4 rounded-2xl bg-[#141414] border border-white/[0.08] text-sm text-white"
            />
          </div>

          {mode === 'cartesia' ? (
            <form onSubmit={(e) => void handleGenerateCartesia(e)} className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-white/55">Tone</span>
                  <button
                    type="button"
                    onClick={() => setScript(buildDailyMemoScript(profile, tone))}
                    className="text-xs font-semibold text-[#F3CF7A] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Fill from goals</span>
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {TONE_OPTIONS.map((t) => {
                    const selected = tone === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleToneChange(t.id)}
                        className={`min-h-[40px] rounded-xl text-xs font-semibold border cursor-pointer ${
                          selected
                            ? 'bg-[#D6A84F] text-[#121212] border-[#F3CF7A]'
                            : 'bg-[#141414] text-white/65 border-white/[0.06] hover:text-white'
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs text-white/55 mb-1.5">
                  <label htmlFor="memo-script-input">Motivation Script</label>
                  <span className="font-mono tabular-nums">{script.length}/600</span>
                </div>
                <textarea
                  id="memo-script-input"
                  rows={4}
                  maxLength={600}
                  value={script}
                  onChange={(e) => setScript(e.target.value)}
                  placeholder="Write what you need to hear at 6:30 AM..."
                  className="w-full p-4 rounded-2xl bg-[#141414] border border-white/[0.08] text-sm text-white leading-relaxed resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={generating}
                className="w-full min-h-[52px] px-6 rounded-full bg-gradient-to-r from-[#FF8B1F] via-[#F57C14] to-[#D95F08] ring-1 ring-[#F3CF7A]/40 hover:brightness-110 disabled:opacity-60 text-white font-display font-bold text-sm inline-flex items-center justify-center gap-2 shadow-lg shadow-[#F57C14]/25 cursor-pointer"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Generating Cartesia Voice...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                    <span>Generate &amp; Save Memo</span>
                  </>
                )}
              </button>
            </form>
          ) : (
            <div className="space-y-4 pt-2">
              <div className="rounded-2xl bg-[#141414] border border-white/[0.06] p-6 flex flex-col items-center justify-center gap-4">
                <div className="flex items-center gap-1.5 h-8" aria-hidden="true">
                  {RECORDING_BARS.map((h, i) => (
                    <div
                      key={i}
                      className={`w-1.5 rounded-full bg-gradient-to-t from-[#D6A84F] to-[#F57C14] ${
                        isRecording ? 'animate-wave-bar' : 'opacity-30'
                      }`}
                      style={{
                        height: `${Math.round(h * 32)}px`,
                        animationDelay: `${i * 85}ms`,
                      }}
                    />
                  ))}
                </div>

                <span className="font-mono text-2xl font-bold text-white tabular-nums">
                  00:{String(recordSeconds).padStart(2, '0')}
                </span>

                {!isRecording ? (
                  <button
                    type="button"
                    onClick={() => void handleStartRecording()}
                    className="w-full min-h-[52px] px-6 rounded-full bg-gradient-to-r from-[#FF8B1F] via-[#F57C14] to-[#D95F08] ring-1 ring-[#F3CF7A]/40 hover:brightness-110 text-white font-display font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Mic className="w-4 h-4" aria-hidden="true" />
                    <span>Start Recording</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStopRecording}
                    className="w-full min-h-[52px] px-6 rounded-full bg-[#D6A84F] text-[#121212] font-display font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Square className="w-4 h-4 fill-current" aria-hidden="true" />
                    <span>Stop &amp; Save Memo</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {statusMsg && <p className="text-xs text-[#F3CF7A]">{statusMsg}</p>}
        </div>

        {/* Saved Memos Library */}
        <div className="rounded-3xl bg-[#1E1E1E] border border-white/[0.06] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-white">Saved Daily Memos</h2>
            <span className="text-xs font-mono text-white/50 tabular-nums">{memos.length}</span>
          </div>

          {memos.length === 0 ? (
            <p className="text-sm text-white/55 py-6 text-center">
              No voice memos yet. Generate one with Cartesia AI or record your own.
            </p>
          ) : (
            <div className="space-y-3">
              {memos.map((memo) => {
                const isActive = activeMemoId === memo.id;
                const isPlaying = playingId === memo.id;
                const toneLabel =
                  TONE_OPTIONS.find((t) => t.id === memo.tone)?.label ?? 'Savage';

                return (
                  <div
                    key={memo.id}
                    className={`rounded-2xl p-4 border space-y-2.5 ${
                      isActive
                        ? 'bg-[#252525] border-[#D6A84F]'
                        : 'bg-[#141414] border-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          aria-label={isPlaying ? `Stop ${memo.title}` : `Play ${memo.title}`}
                          onClick={() => void handlePlayMemo(memo)}
                          className="w-10 h-10 rounded-xl bg-white text-[#121212] flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          {isPlaying ? (
                            <Square className="w-4 h-4 fill-current" aria-hidden="true" />
                          ) : (
                            <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white truncate">{memo.title}</p>
                          <p className="text-xs text-white/50">
                            {memo.source === 'cartesia'
                              ? `Cartesia AI · ${toneLabel}`
                              : 'My Recording'}{' '}
                            · {memo.durationSec}s
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onSelectActiveMemo(isActive ? null : memo.id)}
                          className={`min-h-[36px] px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                            isActive
                              ? 'bg-[#D6A84F] text-[#121212]'
                              : 'bg-[#2A2A2A] text-white/75 hover:text-white'
                          }`}
                        >
                          {isActive && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                          <span>{isActive ? 'Alarm On' : 'Use'}</span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${memo.title}`}
                          onClick={() => handleDelete(memo.id)}
                          className="min-h-[36px] min-w-[36px] rounded-full hover:bg-white/10 text-white/45 hover:text-white flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {memo.source === 'cartesia' && (
                      <p className="text-xs text-white/65 line-clamp-2 leading-relaxed">
                        &ldquo;{memo.script}&rdquo;
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
