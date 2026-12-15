import type { AlarmStage, MemoTone, SoundPreset } from '../types/beast';

interface SpeakOptions {
  rate?: number;
  volume?: number;
  voiceStyle?: MemoTone;
}

class BeastAudioEngine {
  private ctx: AudioContext | null = null;
  private masterComp: DynamicsCompressorNode | null = null;
  private loopTimer: number | null = null;
  private activeNodes: Set<AudioNode> = new Set();
  private isSpeaking = false;

  // Cartesia TTS state & in-memory audio cache
  private cartesiaConfigured: boolean | null = null;
  private statusPromise: Promise<boolean> | null = null;
  private ttsCache = new Map<string, ArrayBuffer>();
  private currentAudio: HTMLAudioElement | null = null;
  private currentBufferSource: AudioBufferSourceNode | null = null;
  private speechToken = 0;
  private onStatusListeners = new Set<(status: string) => void>();

  public subscribeSpeechStatus(listener: (status: string) => void): () => void {
    this.onStatusListeners.add(listener);
    return () => {
      this.onStatusListeners.delete(listener);
    };
  }

  private emitSpeechStatus(status: string): void {
    for (const listener of this.onStatusListeners) {
      listener(status);
    }
  }

  private ensureContext(): { ctx: AudioContext; out: AudioNode } | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-16, this.ctx.currentTime);
      comp.knee.setValueAtTime(18, this.ctx.currentTime);
      comp.ratio.setValueAtTime(6, this.ctx.currentTime);
      comp.attack.setValueAtTime(0.004, this.ctx.currentTime);
      comp.release.setValueAtTime(0.15, this.ctx.currentTime);
      comp.connect(this.ctx.destination);
      this.masterComp = comp;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return { ctx: this.ctx, out: this.masterComp ?? this.ctx.destination };
  }

  private clampVolume(volume: number): number {
    return Math.min(0.85, Math.max(0.05, volume));
  }

  private playTone(params: {
    freq: number;
    endFreq?: number;
    durationSec: number;
    type: OscillatorType;
    gainValue: number;
    delaySec?: number;
    attackSec?: number;
    filterCutoff?: number;
    endCutoff?: number;
  }): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;

    const now = ctx.currentTime + (params.delaySec ?? 0);
    const attack = Math.min(params.durationSec * 0.45, params.attackSec ?? 0.025);
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = params.type;
    osc.frequency.setValueAtTime(params.freq, now);
    if (params.endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, params.endFreq),
        now + params.durationSec
      );
    }

    filter.type = 'lowpass';
    filter.Q.setValueAtTime(2.0, now);
    filter.frequency.setValueAtTime(params.filterCutoff ?? 4200, now);
    if (params.endCutoff !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(80, params.endCutoff),
        now + params.durationSec
      );
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(Math.max(0.001, params.gainValue), now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + params.durationSec);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);

    this.activeNodes.add(osc);
    osc.onended = () => {
      this.activeNodes.delete(osc);
    };

    osc.start(now);
    osc.stop(now + params.durationSec + 0.04);
  }

  private playOverTheHorizonMotif(safeVol: number): void {
    const padVol = safeVol * 0.16;
    const chimeVol = safeVol * 0.34;
    const shimmerVol = safeVol * 0.14;

    // Warm Bb major horizon pad underneath
    [233.08, 293.66, 349.23].forEach((freq) => {
      this.playTone({
        freq,
        durationSec: 2.55,
        type: 'sine',
        gainValue: padVol,
        delaySec: 0,
        attackSec: 0.28,
        filterCutoff: 1400,
      });
    });

    // Iconic uplifting 6-note rising & soaring morning motif: Bb4 -> C5 -> F5 -> Bb5 -> G5 -> F5
    const notes: Array<{ freq: number; delay: number; dur: number }> = [
      { freq: 466.16, delay: 0.0, dur: 0.32 },
      { freq: 523.25, delay: 0.22, dur: 0.32 },
      { freq: 698.46, delay: 0.44, dur: 0.5 },
      { freq: 932.33, delay: 0.86, dur: 0.62 },
      { freq: 783.99, delay: 1.38, dur: 0.4 },
      { freq: 698.46, delay: 1.72, dur: 0.88 },
    ];

    notes.forEach((n) => {
      this.playTone({
        freq: n.freq,
        durationSec: n.dur,
        type: 'triangle',
        gainValue: chimeVol,
        delaySec: n.delay,
        attackSec: 0.018,
        filterCutoff: 3600,
        endCutoff: 1800,
      });
      this.playTone({
        freq: n.freq * 2,
        durationSec: n.dur * 0.82,
        type: 'sine',
        gainValue: shimmerVol,
        delaySec: n.delay,
        attackSec: 0.015,
        filterCutoff: 4800,
      });
    });
  }

  private playOverTheHorizonAggressive(safeVol: number, extreme: boolean): void {
    // Recognizable Over the Horizon 6-note motif driven hard for Stage 2 and extreme ("even worse") for Stage 3
    const baseSub = extreme ? safeVol * 0.95 : safeVol * 0.72;
    const brassVol = extreme ? safeVol * 0.62 : safeVol * 0.45;
    const leadVol = extreme ? safeVol * 0.56 : safeVol * 0.42;
    const tempoScale = extreme ? 0.8 : 0.9;

    // Heavy sub-bass Horizon anchor pulse
    this.playTone({
      freq: 116.54,
      endFreq: 58.27,
      durationSec: 0.45,
      type: 'sine',
      gainValue: baseSub,
      delaySec: 0,
      filterCutoff: 420,
    });
    if (extreme) {
      this.playTone({
        freq: 174.61,
        endFreq: 58.27,
        durationSec: 0.45,
        type: 'sine',
        gainValue: baseSub * 0.85,
        delaySec: 0.85,
        filterCutoff: 500,
      });
    }

    const notes: Array<{ freq: number; delay: number; dur: number }> = [
      { freq: 466.16, delay: 0.0, dur: 0.28 },
      { freq: 523.25, delay: 0.2 * tempoScale, dur: 0.28 },
      { freq: 698.46, delay: 0.42 * tempoScale, dur: 0.44 },
      { freq: 932.33, delay: 0.82 * tempoScale, dur: 0.52 },
      { freq: 783.99, delay: 1.3 * tempoScale, dur: 0.36 },
      { freq: 698.46, delay: 1.62 * tempoScale, dur: 0.72 },
    ];

    notes.forEach((n) => {
      // Smooth punchy sawtooth Horizon lead
      this.playTone({
        freq: n.freq,
        durationSec: n.dur,
        type: 'sawtooth',
        gainValue: leadVol,
        delaySec: n.delay,
        attackSec: 0.015,
        filterCutoff: extreme ? 3800 : 2400,
        endCutoff: extreme ? 4600 : 1900,
      });
      // Detuned aggressive octave / brass stack
      this.playTone({
        freq: n.freq * (extreme ? 1.006 : 0.5),
        durationSec: n.dur,
        type: 'sawtooth',
        gainValue: brassVol * 0.65,
        delaySec: n.delay,
        attackSec: 0.015,
        filterCutoff: extreme ? 3200 : 1800,
      });
      if (extreme) {
        // Sharp high urgency harmonic for Stage 3
        this.playTone({
          freq: n.freq * 2,
          durationSec: n.dur * 0.65,
          type: 'square',
          gainValue: safeVol * 0.22,
          delaySec: n.delay,
          attackSec: 0.01,
          filterCutoff: 3600,
        });
      }
    });
  }

  public triggerAlarmBurst(stage: AlarmStage, preset: SoundPreset, volume: number): void {
    const duckFactor = this.isSpeaking ? 0.3 : 1;
    const safeVol = this.clampVolume(volume) * duckFactor;

    if (stage === 1) {
      if (preset === 'over-the-horizon') {
        this.playOverTheHorizonMotif(safeVol);
        return;
      }

      // Classic worldwide digital alarm clock 4-beep pattern
      const freq = preset === 'savage-horn' ? 987.77 : preset === 'beast-siren' ? 1046.5 : 880;
      const beepVol = safeVol * 0.36;
      for (let i = 0; i < 4; i++) {
        this.playTone({
          freq,
          durationSec: 0.1,
          type: 'square',
          gainValue: beepVol,
          delaySec: i * 0.16,
          filterCutoff: 3200,
        });
      }
      return;
    }

    if (stage === 2) {
      // Stage 2: Same Over the Horizon alarm melody driven hard & bold
      this.playOverTheHorizonAggressive(safeVol, false);
      return;
    }

    // Stage 3: Same Over the Horizon alarm melody pushed even harder & faster ("even worse")
    this.playOverTheHorizonAggressive(safeVol, true);
  }

  public startAlarmLoop(stage: AlarmStage, preset: SoundPreset, volume: number): void {
    this.stopAlarmLoop();
    this.triggerAlarmBurst(stage, preset, volume);
    const intervalMs =
      stage === 1 ? (preset === 'over-the-horizon' ? 3050 : 1400) : stage === 2 ? 2450 : 1950;
    this.loopTimer = window.setInterval(() => {
      this.triggerAlarmBurst(stage, preset, volume);
    }, intervalMs);
  }

  public stopAlarmLoop(): void {
    if (this.loopTimer !== null) {
      window.clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    for (const node of this.activeNodes) {
      try {
        (node as OscillatorNode).stop();
      } catch {
        // Ignore already stopped
      }
    }
    this.activeNodes.clear();
  }

  public playSuccessChime(volume: number): void {
    const safeVol = this.clampVolume(volume) * 0.38;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      this.playTone({
        freq,
        durationSec: i === 3 ? 0.48 : 0.2,
        type: 'triangle',
        gainValue: safeVol,
        delaySec: i * 0.11,
      });
    });
  }

  public playTapTick(volume: number): void {
    const safeVol = this.clampVolume(volume) * 0.3;
    this.playTone({ freq: 660, endFreq: 880, durationSec: 0.09, type: 'sine', gainValue: safeVol });
  }

  public async checkCartesiaStatus(): Promise<boolean> {
    if (this.cartesiaConfigured !== null) {
      return this.cartesiaConfigured;
    }
    if (this.statusPromise) {
      return this.statusPromise;
    }
    if (typeof window === 'undefined') {
      this.cartesiaConfigured = false;
      return false;
    }
    this.statusPromise = fetch('/api/tts', { method: 'GET' })
      .then(async (res) => {
        if (!res.ok) return false;
        const data = (await res.json()) as { configured?: unknown };
        return data.configured === true;
      })
      .catch(() => false)
      .then((configured) => {
        this.cartesiaConfigured = configured;
        this.statusPromise = null;
        return configured;
      });
    return this.statusPromise;
  }

  private stopActiveAudioOnly(): void {
    if (this.currentBufferSource) {
      try {
        this.currentBufferSource.onended = null;
        this.currentBufferSource.stop();
        this.currentBufferSource.disconnect();
      } catch {
        // Ignore already stopped
      }
      this.currentBufferSource = null;
    }
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
      } catch {
        // Ignore
      }
      this.currentAudio = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    this.isSpeaking = false;
  }

  private async playBufferViaContext(
    bytes: ArrayBuffer,
    volume: number,
    token: number,
    onEnded?: () => void
  ): Promise<boolean> {
    const audioCtxBundle = this.ensureContext();
    if (!audioCtxBundle) return false;
    const { ctx, out } = audioCtxBundle;

    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const decoded = await ctx.decodeAudioData(bytes.slice(0));
      if (token !== this.speechToken) return true;

      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = decoded;
      gain.gain.setValueAtTime(this.clampVolume(volume), ctx.currentTime);
      source.connect(gain);
      gain.connect(out);

      this.currentBufferSource = source;
      this.isSpeaking = true;

      source.onended = () => {
        if (this.currentBufferSource === source) {
          this.currentBufferSource = null;
        }
        if (token === this.speechToken) {
          this.isSpeaking = false;
        }
        onEnded?.();
      };

      source.start(0);
      return true;
    } catch {
      return false;
    }
  }

  private speakBrowser(text: string, options: SpeakOptions | undefined, token: number): void {
    if (
      token !== this.speechToken ||
      !text.trim() ||
      typeof window === 'undefined' ||
      !('speechSynthesis' in window)
    ) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const spokenText = text.replace(/\[laughter\]/gi, 'Ha ha!');
      const utterance = new SpeechSynthesisUtterance(spokenText);
      const style = options?.voiceStyle ?? 'hard';
      const baseRate = options?.rate ?? 1.06;

      utterance.rate =
        style === 'male-laugh'
          ? Math.min(1.12, Math.max(0.98, baseRate))
          : Math.min(1.18, Math.max(1.04, baseRate));
      utterance.pitch = style === 'male-laugh' ? 0.84 : 0.94;
      utterance.volume = Math.min(0.85, Math.max(0.25, options?.volume ?? 0.85));

      const voices = window.speechSynthesis.getVoices();
      const naturalMale =
        voices.find(
          (v) =>
            v.lang.startsWith('en') &&
            /google.*male|microsoft (guy|ryan|mark|andrew|david)|daniel|alex|arthur/i.test(v.name)
        ) ||
        voices.find((v) => v.lang.startsWith('en') && /male|guy|david|daniel|george/i.test(v.name)) ||
        voices.find((v) => v.lang.startsWith('en') && /natural|google/i.test(v.name)) ||
        voices.find((v) => v.lang.startsWith('en'));

      if (naturalMale) utterance.voice = naturalMale;

      this.isSpeaking = true;
      utterance.onend = () => {
        if (token === this.speechToken) {
          this.isSpeaking = false;
        }
      };
      utterance.onerror = () => {
        if (token === this.speechToken) {
          this.isSpeaking = false;
        }
      };

      window.speechSynthesis.speak(utterance);
    } catch {
      this.isSpeaking = false;
    }
  }

  public speak(text: string, options?: SpeakOptions): void {
    const cleaned = text.trim();
    if (!cleaned || typeof window === 'undefined') return;

    // Unlock AudioContext synchronously during user interaction before async TTS fetch
    this.ensureContext();
    const token = ++this.speechToken;
    this.stopActiveAudioOnly();

    void this.playWithCartesiaOrFallback(cleaned, options, token);
  }

  private async playWithCartesiaOrFallback(
    text: string,
    options: SpeakOptions | undefined,
    token: number
  ): Promise<void> {
    const style = options?.voiceStyle ?? 'hard';
    const configured = await this.checkCartesiaStatus();
    if (token !== this.speechToken) return;

    if (!configured) {
      this.emitSpeechStatus('Browser fallback (CARTESIA_API_KEY not set on server)');
      this.speakBrowser(text, options, token);
      return;
    }

    const cacheKey = `${style}:${text}`;
    let wavBytes = this.ttsCache.get(cacheKey);

    if (!wavBytes) {
      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ transcript: text, voiceStyle: style }),
        });
        if (token !== this.speechToken) return;

        const contentType = res.headers.get('content-type') ?? '';
        if (!res.ok || !contentType.includes('audio/')) {
          let detail = `Cartesia error (${res.status})`;
          try {
            const errJson = (await res.json()) as { upstreamStatus?: number };
            if (errJson.upstreamStatus === 401 || errJson.upstreamStatus === 403) {
              detail = 'Cartesia rejected API key (401/403) — using browser voice';
            } else if (errJson.upstreamStatus) {
              detail = `Cartesia error (${errJson.upstreamStatus}) — using browser voice`;
            }
          } catch {
            // Keep generic detail
          }
          this.emitSpeechStatus(detail);
          this.speakBrowser(text, options, token);
          return;
        }
        wavBytes = await res.arrayBuffer();
        if (token !== this.speechToken) return;
        this.ttsCache.set(cacheKey, wavBytes);
      } catch {
        this.emitSpeechStatus('Cartesia network error — using browser voice');
        this.speakBrowser(text, options, token);
        return;
      }
    }

    const targetVolume = options?.volume ?? 0.85;
    this.emitSpeechStatus('Playing Cartesia Sonic-3 (Male Voice)');
    const playedViaCtx = await this.playBufferViaContext(wavBytes, targetVolume, token);
    if (playedViaCtx || token !== this.speechToken) return;

    const blobUrl = URL.createObjectURL(new Blob([wavBytes], { type: 'audio/wav' }));
    try {
      const audio = new Audio(blobUrl);
      audio.volume = this.clampVolume(targetVolume);
      this.currentAudio = audio;
      this.isSpeaking = true;

      const cleanup = () => {
        URL.revokeObjectURL(blobUrl);
        if (token === this.speechToken) {
          this.isSpeaking = false;
          this.currentAudio = null;
        }
      };

      audio.onended = cleanup;
      audio.onerror = () => {
        cleanup();
        if (token === this.speechToken) {
          this.emitSpeechStatus('Audio decode fallback — using browser voice');
          this.speakBrowser(text, options, token);
        }
      };

      await audio.play();
    } catch {
      URL.revokeObjectURL(blobUrl);
      if (token === this.speechToken) {
        this.isSpeaking = false;
        this.currentAudio = null;
        this.speakBrowser(text, options, token);
      }
    }
  }

  public async generateCartesiaBlob(
    text: string,
    voiceStyle: MemoTone
  ): Promise<{ blob: Blob | null; error?: string }> {
    const cleaned = text.trim();
    if (!cleaned) {
      return { blob: null, error: 'Enter a motivation script first.' };
    }

    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript: cleaned, voiceStyle }),
      });

      const contentType = res.headers.get('content-type') ?? '';
      if (!res.ok || !contentType.includes('audio/')) {
        let message = `Cartesia unavailable (${res.status})`;
        try {
          const data = (await res.json()) as { upstreamStatus?: number; error?: string };
          if (res.status === 503) {
            message = 'CARTESIA_API_KEY is not configured yet.';
          } else if (data.upstreamStatus === 401 || data.upstreamStatus === 403) {
            message = 'Cartesia rejected the API key.';
          } else if (data.error) {
            message = data.error;
          }
        } catch {
          // Ignore JSON parse errors
        }
        return { blob: null, error: message };
      }

      const wavBytes = await res.arrayBuffer();
      const blob = new Blob([wavBytes], { type: 'audio/wav' });
      const cacheKey = `${voiceStyle}:${cleaned}`;
      this.ttsCache.set(cacheKey, wavBytes);
      return { blob };
    } catch {
      return { blob: null, error: 'Network error reaching Cartesia.' };
    }
  }

  public async playAudioBlob(
    blob: Blob,
    volume = 0.85,
    onEnded?: () => void
  ): Promise<boolean> {
    this.ensureContext();
    const token = ++this.speechToken;
    this.stopActiveAudioOnly();

    try {
      const bytes = await blob.arrayBuffer();
      if (token !== this.speechToken) return false;
      const playedViaCtx = await this.playBufferViaContext(bytes, volume, token, onEnded);
      if (playedViaCtx) return true;
    } catch {
      // Fall through to HTMLAudioElement
    }

    if (token !== this.speechToken) return false;

    const objectUrl = URL.createObjectURL(blob);
    try {
      const audio = new Audio(objectUrl);
      audio.volume = this.clampVolume(volume);
      this.currentAudio = audio;
      this.isSpeaking = true;

      const cleanup = () => {
        URL.revokeObjectURL(objectUrl);
        if (token === this.speechToken) {
          this.isSpeaking = false;
          this.currentAudio = null;
        }
        onEnded?.();
      };

      audio.onended = cleanup;
      audio.onerror = cleanup;
      await audio.play();
      return true;
    } catch {
      URL.revokeObjectURL(objectUrl);
      if (token === this.speechToken) {
        this.isSpeaking = false;
        this.currentAudio = null;
      }
      onEnded?.();
      return false;
    }
  }

  public stopSpeech(): void {
    this.speechToken += 1;
    this.stopActiveAudioOnly();
  }

  public stopAll(): void {
    this.stopAlarmLoop();
    this.stopSpeech();
  }
}

export const audioEngine = new BeastAudioEngine();
