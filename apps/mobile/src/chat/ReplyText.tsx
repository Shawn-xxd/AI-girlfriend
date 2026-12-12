import { memo, useEffect, useMemo, useState } from 'react';
import { AppState, Text } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { parseReply } from './inline-reply';
import { firstReplyCharacter, revealReply } from './reply-reveal';
import { chatStyles as s } from './styles';

type Reply = ReturnType<typeof parseReply>;

function ReplyContent({
  reply,
  length = reply.text.length,
}: {
  reply: Reply;
  length?: number;
}) {
  return (
    <Text
      selectable
      style={s.messageText}
      accessibilityLabel={reply.text}
      accessibilityLiveRegion="none"
    >
      {reply.spans.map((span) =>
        span.start < length ? (
          <Text
            key={span.start}
            style={[span.italic && s.narration, span.bold && s.strong]}
          >
            {span.text.slice(0, length - span.start)}
          </Text>
        ) : null,
      )}
    </Text>
  );
}

function AnimatedReply({
  id,
  reply,
  onComplete,
}: {
  id: string;
  reply: Reply;
  onComplete: (id: string) => void;
}) {
  const reducedMotion = useReducedMotion();
  const { text } = reply;
  const [visible, setVisible] = useState(() => firstReplyCharacter(text));
  useEffect(() => {
    if (reducedMotion || AppState.currentState !== 'active') {
      onComplete(id);
      return;
    }
    const stop = revealReply(text, setVisible, () => onComplete(id));
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        stop();
        onComplete(id);
      }
    });
    return () => {
      stop();
      subscription.remove();
    };
  }, [id, text, reducedMotion, onComplete]);
  return (
    <ReplyContent
      reply={reply}
      length={reducedMotion ? text.length : visible.length}
    />
  );
}

export const ReplyText = memo(function ReplyText({
  id,
  text,
  onComplete,
}: {
  id: string;
  text: string;
  onComplete?: (id: string) => void;
}) {
  const reply = useMemo(() => parseReply(text), [text]);
  return onComplete ? (
    <AnimatedReply id={id} reply={reply} onComplete={onComplete} />
  ) : (
    <ReplyContent reply={reply} />
  );
});
