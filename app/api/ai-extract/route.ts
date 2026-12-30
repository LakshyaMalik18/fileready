import { env } from 'cloudflare:workers';
import { requestExtraction, validateAIInput } from '@/lib/ai';
const headers = {
  'Cache-Control': 'no-store',
  'Content-Type': 'application/json',
};
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers });
function config() {
  const values = env as unknown as Record<string, string | undefined>;
  return {
    key: values.OPENAI_API_KEY,
    model: values.OPENAI_MODEL || 'gpt-5.4-mini',
    enabled: values.AI_ENABLED === 'true',
  };
}
// Best-effort per-isolate guard for the private demo; not a distributed production quota.
let lastWindow = 0,
  calls = 0;
export function GET() {
  const c = config();
  return json({
    configured: !!c.key && c.enabled,
    model: c.model,
    mode: c.key && c.enabled ? 'optional-ai' : 'local-checks',
  });
}
export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin)
    return json({ error: 'Same-origin requests only.' }, 403);
  if (!request.headers.get('content-type')?.startsWith('application/json'))
    return json({ error: 'Expected JSON.' }, 415);
  const c = config();
  if (!c.key || !c.enabled)
    return json(
      {
        error:
          'AI is not configured. Add a server-side OPENAI_API_KEY and set AI_ENABLED=true. The local demo works without AI.',
      },
      503,
    );
  const now = Date.now();
  if (now - lastWindow > 60000) {
    calls = 0;
    lastWindow = now;
  }
  if (calls >= 4)
    return json(
      { error: 'Please wait a minute before another extraction.' },
      429,
    );
  let input;
  try {
    if (Number(request.headers.get('content-length') ?? 0) > 450000)
      throw new Error('Request too large.');
    const reader = request.body?.getReader();
    if (!reader) throw new Error('Missing body.');
    let size = 0;
    const chunks = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 450000) {
        await reader.cancel();
        throw new Error('Request too large.');
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    input = validateAIInput(JSON.parse(new TextDecoder().decode(bytes)));
  } catch (e) {
    return json(
      { error: e instanceof Error ? e.message : 'Invalid request.' },
      400,
    );
  }
  calls++;
  try {
    const result = await requestExtraction(input, c.key, c.model);
    return json({ result, model: c.model });
  } catch (e) {
    return json(
      { error: e instanceof Error ? e.message : 'AI extraction failed.' },
      502,
    );
  }
}
