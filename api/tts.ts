const CARTESIA_API_URL = 'https://api.cartesia.ai/tts/bytes';
const CARTESIA_VERSION = '2026-08-14';
// Kiefer - Assured Tone (Cartesia official deep male voice)
const DEFAULT_MALE_VOICE_ID = '228fca29-3a0a-435c-8728-5cb483251068';
const ALLOWED_STYLES = new Set(['hard', 'male-laugh', 'hype', 'calm']);

interface ApiReq {
  method?: string;
  body?: unknown;
}

interface ApiRes {
  status: (code: number) => ApiRes;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
  send: (body: unknown) => void;
}

function parseRequestBody(raw: unknown): { transcript?: unknown; voiceStyle?: unknown } {
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (typeof parsed === 'object' && parsed !== null) {
        return parsed as { transcript?: unknown; voiceStyle?: unknown };
      }
    } catch {
      return {};
    }
  }
  if (typeof raw === 'object' && raw !== null) {
    return raw as { transcript?: unknown; voiceStyle?: unknown };
  }
  return {};
}

function formatCartesiaTranscript(text: string, voiceStyle: string): string {
  if (voiceStyle === 'male-laugh') {
    const replaced = text.replace(/^ha(ha)+\.*\s*/i, '[laughter] ');
    return replaced.includes('[laughter]') ? replaced : `[laughter] ${replaced}`;
  }
  return text.replace(/\[laughter\]/gi, '');
}

async function callCartesia(params: {
  apiKey: string;
  transcript: string;
  voiceId: string;
  voiceStyle: string;
  minimal?: boolean;
}): Promise<Response> {
  const payload: Record<string, unknown> = {
    model_id: 'sonic-3',
    transcript: params.transcript,
    language: 'en',
    voice: {
      mode: 'id',
      id: params.voiceId,
    },
    output_format: {
      container: 'wav',
      encoding: 'pcm_s16le',
      sample_rate: 44100,
    },
  };

  if (!params.minimal) {
    const configByStyle: Record<string, { speed: number; volume: number; emotion: string }> = {
      'male-laugh': { speed: 1.12, volume: 1.3, emotion: 'angry' },
      hype: { speed: 1.08, volume: 1.15, emotion: 'excited' },
      calm: { speed: 0.96, volume: 1.05, emotion: 'determined' },
      hard: { speed: 1.12, volume: 1.2, emotion: 'angry' },
    };
    payload.generation_config = configByStyle[params.voiceStyle] ?? configByStyle.hard;
  }

  return fetch(CARTESIA_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
      'Cartesia-Version': CARTESIA_VERSION,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
}

export default async function handler(req: ApiReq, res: ApiRes) {
  if (req.method === 'GET') {
    return res.status(200).json({
      provider: 'cartesia',
      model: 'sonic-3',
      voiceId: process.env.CARTESIA_VOICE_ID?.trim() || DEFAULT_MALE_VOICE_ID,
      configured: Boolean(process.env.CARTESIA_API_KEY?.trim()),
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.CARTESIA_API_KEY?.trim();
  if (!apiKey) {
    return res.status(503).json({
      fallback: true,
      error: 'CARTESIA_API_KEY is not configured',
    });
  }

  const body = parseRequestBody(req.body);
  const rawTranscript = typeof body.transcript === 'string' ? body.transcript.trim() : '';
  if (!rawTranscript || rawTranscript.length > 600) {
    return res.status(400).json({ error: 'Invalid transcript length' });
  }

  const voiceStyle =
    typeof body.voiceStyle === 'string' && ALLOWED_STYLES.has(body.voiceStyle)
      ? body.voiceStyle
      : 'hard';

  const voiceId = process.env.CARTESIA_VOICE_ID?.trim() || DEFAULT_MALE_VOICE_ID;
  const transcript = formatCartesiaTranscript(rawTranscript, voiceStyle);

  try {
    let response = await callCartesia({
      apiKey,
      transcript,
      voiceId,
      voiceStyle,
    });

    // If a custom voice or account rejects generation_config, retry cleanly with core Sonic-3 fields
    if (!response.ok && response.status >= 400 && response.status < 500 && response.status !== 401 && response.status !== 403) {
      response = await callCartesia({
        apiKey,
        transcript,
        voiceId,
        voiceStyle,
        minimal: true,
      });
    }

    if (!response.ok) {
      return res.status(502).json({
        fallback: true,
        upstreamStatus: response.status,
        error: 'Cartesia voice generation failed',
      });
    }

    const audioBuffer = Buffer.from(await response.arrayBuffer());
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    return res.status(200).send(audioBuffer);
  } catch {
    return res.status(502).json({
      fallback: true,
      error: 'Cartesia voice service unreachable',
    });
  }
}
