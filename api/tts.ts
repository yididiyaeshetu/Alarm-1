const CARTESIA_API_URL = 'https://api.cartesia.ai/tts/bytes';
const DEFAULT_MALE_VOICE_ID = '694f9389-aac1-45b6-b726-9d9369183238';
const ALLOWED_STYLES = new Set(['hard', 'male-laugh']);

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

export default async function handler(req: ApiReq, res: ApiRes) {
  if (req.method === 'GET') {
    return res.status(200).json({
      provider: 'cartesia',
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

  const body = (typeof req.body === 'object' && req.body !== null ? req.body : {}) as {
    transcript?: unknown;
    voiceStyle?: unknown;
  };

  const rawTranscript = typeof body.transcript === 'string' ? body.transcript.trim() : '';
  if (!rawTranscript || rawTranscript.length > 600) {
    return res.status(400).json({ error: 'Invalid transcript length' });
  }

  const voiceStyle =
    typeof body.voiceStyle === 'string' && ALLOWED_STYLES.has(body.voiceStyle)
      ? body.voiceStyle
      : 'hard';

  const voiceId = process.env.CARTESIA_VOICE_ID?.trim() || DEFAULT_MALE_VOICE_ID;

  try {
    const response = await fetch(CARTESIA_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Cartesia-Version': '2025-04-16',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model_id: 'sonic-2',
        transcript: rawTranscript,
        voice: {
          mode: 'id',
          id: voiceId,
          __experimental_controls:
            voiceStyle === 'male-laugh'
              ? { speed: 'fast', emotion: ['anger:medium', 'energy:high'] }
              : { speed: 'fast', emotion: ['energy:high'] },
        },
        output_format: {
          container: 'wav',
          encoding: 'pcm_s16le',
          sample_rate: 44100,
        },
      }),
    });

    if (!response.ok) {
      return res.status(502).json({
        fallback: true,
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
