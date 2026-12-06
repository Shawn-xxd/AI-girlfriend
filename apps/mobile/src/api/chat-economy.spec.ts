import { it, expect } from '@jest/globals';
import { apiErrorForStatus, MobileApiError } from './core';
import { createChatStream } from './stream';
import {
  owner,
  conversation,
  requestKey,
} from '../../../../tests/fixtures/chat';
it('maps SSE payment-required to the funding flow and never retries or invents a reply', async () => {
  let calls = 0;
  const send = createChatStream(
    'https://api.example.com',
    async () => ({ access_token: 'fixture', user: { id: owner } }),
    async () => {
      calls++;
      return new Response('data: {"type":"error","status":402}\n\n', {
        headers: { 'Content-Type': 'text/event-stream' },
      });
    },
  );
  await expect(
    send(
      owner,
      conversation,
      { requestKey, text: 'A preserved draft' },
      () => {},
    ),
  ).rejects.toEqual(new MobileApiError('insufficient_diamonds'));
  expect(calls).toBe(1);
  expect(apiErrorForStatus(402).code).toBe('insufficient_diamonds');
});
