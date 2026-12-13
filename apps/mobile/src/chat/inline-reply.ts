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
  const tokens = markdown.parseInline(source, {})[0]?.children ?? [];
  for (const [index, token] of tokens.entries()) {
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
          // Flow actions inline, while retaining paragraphs between spoken passages.
          let content = token.content;
          if (italicDepth > 0) content = content.replace(/\s*\n\s*/g, ' ');
          if (tokens[index - 1]?.type === 'em_close')
            content = content.replace(/^\s*\n\s*/, ' ');
          if (tokens[index + 1]?.type === 'em_open')
            content = content.replace(/\s*\n\s*$/, ' ');
          spans.push({
            start: text.length,
            text: content,
            italic: italicDepth > 0,
            bold: boldDepth > 0,
          });
          text += content;
        }
    }
  }
  return { text, spans };
}
