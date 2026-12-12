import { expect, it } from '@jest/globals';
import { parseReply } from './inline-reply';

it('keeps actions and dialogue in one run of text and aligns reveal offsets after an emoji', () => {
  const reply = parseReply('*She grins 👩🏽‍💻.* “Smooth.” *She nods.*');
  expect(reply.text).toBe('She grins 👩🏽‍💻. “Smooth.” She nods.');
  expect(reply.spans.map((s) => [s.italic, s.text])).toEqual([
    [true, 'She grins 👩🏽‍💻.'],
    [false, ' “Smooth.” '],
    [true, 'She nods.'],
  ]);
  for (const span of reply.spans) {
    expect(reply.text.slice(span.start, span.start + span.text.length)).toBe(
      span.text,
    );
  }
});

it('preserves literal asterisks, quotes, and existing line breaks', () => {
  const reply = parseReply('2 * 3\n\\*literal\\* “Hi.” *unfinished');
  expect(reply.text).toBe('2 * 3\n*literal* “Hi.” *unfinished');
  expect(reply.spans.every((s) => !s.italic)).toBe(true);
});
