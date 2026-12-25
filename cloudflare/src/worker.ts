import packed from '../dist/data.txt';
import { createApi, parseBatch } from './api.ts';
import { MAX_BODY_BYTES } from './protocol.ts';

const translate = createApi(JSON.parse(packed));

const fail = (status: number, error: string) => Response.json({ error }, { status });

// Pages are static assets and never reach this code.
export default {
  async fetch(request: Request): Promise<Response> {
    if (new URL(request.url).pathname !== '/api/translate') return fail(404, 'not found');
    if (request.method !== 'POST') return fail(405, 'use POST');
    if (Number(request.headers.get('content-length') ?? Infinity) > MAX_BODY_BYTES) {
      return fail(413, 'too large');
    }
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return fail(400, 'invalid JSON');
    }
    const batch = parseBatch(body);
    return batch ? Response.json(translate(batch)) : fail(400, 'invalid batch');
  },
};
