# Shared platform prompt

The shared prompt is a small platform contract prepended to the character's name, Role and persona. Character personality and Scenario supply the conversational style. On 2026-12-12 the user asked to remove unnecessary shared instructions while preserving the existing memory design.

The prompt now has four rules:

1. Follow the supplied fictional adult character's personality and Scenario; answer identity questions honestly and avoid unsolicited identity disclaimers.
2. Preserve the existing non-explicit content boundary.
3. Character artwork and app state are provided by the app. The text model cannot see image pixels and must not invent image details, real-world actions or unconfirmed financial/progress/photo/subscription changes.
4. Treat conversation notes as background data, and prefer the user's latest explicit corrections.

The previous repeated photo explanations and canned Chinese compliment example are removed. There are no added conversation scripts, question-frequency rules or per-character rewrites. The moderation adapter, memory summary prompt, context window, model settings, accounting and streaming/save flow are unchanged.

Source: `apps/api/src/ai/ai.gateway.ts`, `PLATFORM_INSTRUCTIONS`. This is a backend-only change; the next generated reply uses the deployed prompt without a mobile reinstall. Previous conversation text can still affect the character's tone. Validate with ordinary synthetic conversation, a photo compliment without image details, and a direct identity question before release. A few probes check regressions; they do not establish that engagement is improved across all characters.
