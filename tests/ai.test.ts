import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateAIInput,
  validateAIResult,
  requestExtraction,
} from '../lib/ai.ts';
const input = {
  name: 'example.pdf',
  role: 'supporting',
  pages: [
    {
      number: 1,
      text: 'Borrower name: Alex Morgan\nMonthly qualifying income: $9,200.00',
    },
  ],
};
const output = {
  documentType: 'application',
  suggestions: [
    {
      kind: 'borrower_name',
      value: 'Alex Morgan',
      page: 1,
      quote: 'Borrower name: Alex Morgan',
    },
  ],
  notes: 'Verify with a human.',
};
test('valid quoted AI extraction is retained', () => {
  assert.deepEqual(validateAIResult(output, validateAIInput(input)), output);
});
test('invented pages, quotes and values are rejected', () => {
  for (const changes of [
    { page: 3 },
    { quote: 'Borrower name: Casey Smith' },
    { value: 'Casey Smith' },
  ])
    assert.throws(() =>
      validateAIResult(
        { ...output, suggestions: [{ ...output.suggestions[0], ...changes }] },
        input,
      ),
    );
});
test('input size and duplicate pages are rejected', () => {
  assert.throws(() =>
    validateAIInput({ ...input, pages: [...input.pages, ...input.pages] }),
  );
  assert.throws(() =>
    validateAIInput({
      ...input,
      pages: [{ number: 1, text: 'x'.repeat(100001) }],
    }),
  );
});
test('Responses API uses strict schema, no storage, and a server Authorization header', async () => {
  const fetcher = async (url: unknown, init?: RequestInit) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(
      new Headers(init?.headers).get('Authorization'),
      'Bearer test-key',
    );
    const body = JSON.parse(init?.body as string);
    assert.equal(body.store, false);
    assert.equal(body.text.format.strict, true);
    assert.equal(body.model, 'test-model');
    return new Response(
      JSON.stringify({
        status: 'completed',
        output: [
          {
            type: 'message',
            content: [{ type: 'output_text', text: JSON.stringify(output) }],
          },
        ],
      }),
      { status: 200 },
    );
  };
  assert.deepEqual(
    await requestExtraction(
      input,
      'test-key',
      'test-model',
      fetcher as typeof fetch,
    ),
    output,
  );
});
test('rate limit and incomplete model responses are not treated as results', async () => {
  await assert.rejects(
    requestExtraction(
      input,
      'key',
      'model',
      (async () => new Response('{}', { status: 429 })) as typeof fetch,
    ),
    /rate-limited/,
  );
  await assert.rejects(
    requestExtraction(
      input,
      'key',
      'model',
      (async () =>
        new Response(JSON.stringify({ status: 'incomplete' }))) as typeof fetch,
    ),
    /did not complete/,
  );
});
