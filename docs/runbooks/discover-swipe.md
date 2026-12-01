# Discover card handoff

2026-12-01: preserve the existing swipe design and the React Native Animated/PanResponder implementation. No new native dependency or discovery layout is introduced.

Render only the current and next character, keyed by character ID, with the next card already mounted underneath. Promotion preserves the next card and its image instance. Cover prefetch continues through the existing bounded native Image prefetcher; changing cards never waits on an API request. Background cards cannot handle touches or appear in the accessibility tree.

Keep the outgoing card offscreen after a completed left swipe until React removes it. A new active character receives a new resting Animated.ValueXY, so promotion never resets the outgoing character into view or applies its exit transform to the next card. Release the motion lock after the new character commits. Cancelled animations return the same card to rest; stale callbacks cannot act on another character. Right swipe still selects the outgoing/current character, and View again restarts the existing order.

Use the official Animated completion callback and native driver rather than timers or a replacement gesture system. The 180 ms exit animation remains; the next card is visible while that animation runs, instead of being mounted afterward.

Validation includes pnpm check, canonical-source iOS export and runtime fingerprint verification. Browser interaction checks run the actual Discover component and native-web animation implementation with fixture data at 320, 390 and 430 px: next card mounted before dragging, next image instance retained after promotion, short-drag cancellation, repeated skips, exhaustion/View again, and selecting the correct character. These checks do not establish native iPhone frame-rate performance; final smoothness needs device acceptance.

Release only the preserved swipe route. The abandoned browse/grid experiment remains in its separate source and is excluded from the mobile update. Do not publish from the unsanitized working tree.

Reference: [React Native Animated](https://reactnative.dev/docs/animated).
