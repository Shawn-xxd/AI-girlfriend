import MarkdownIt from 'markdown-it';

// Chat bubbles only interpret inline emphasis and escapes.
const markdown = new MarkdownIt('zero').enable(['emphasis', 'escape']);

export interface ReplySpan {
  start: number;
  text: string;
  italic: boolean;
  bold: boolean;
}

export function parseReply(source: string) {
  const spans: ReplySpan[] = [];
  let text = '';
  let italicDepth = 0;
  let boldDepth = 0;
  for (const token of markdown.parseInline(source, {})[0]?.children ?? []) {
    switch (token.type) {
      case 'em_open':
      case 'em_close':
        italicDepth += token.nesting;
        break;
      case 'strong_open':
      case 'strong_close':
        boldDepth += token.nesting;
        break;
      default:
        if (token.content) {
          spans.push({
            start: text.length,
            text: token.content,
            italic: italicDepth > 0,
            bold: boldDepth > 0,
          });
          text += token.content;
        }
    }
  }
  return { text, spans };
}
