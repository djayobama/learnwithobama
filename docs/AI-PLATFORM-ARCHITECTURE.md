# LET'SLEARN AI platform upgrade — implementation contract

## Free-first provider policy
- Default provider: Google Gemini API only when a project is eligible for its published free tier and a server-side `GEMINI_API_KEY` is configured.
- Free fallback: existing Cloudflare Workers AI binding on the Cloudflare Workers Free plan.
- Do not enable paid billing, purchase credits, auto-recharge, or silently fall back to a paid model.
- OpenAI and Anthropic adapters may be added behind the provider interface later, but remain disabled until the owner explicitly approves paid access or supplies verifiable promotional credits.
- A provider is "available" only after a real authenticated health/test request succeeds. A configured key alone is not proof of availability.

## Architecture
The browser calls one authenticated Cloudflare Worker endpoint. The Worker verifies Firebase ID tokens, validates request size and task, applies per-user quotas, selects a provider, normalises the result, and returns a provider-neutral response. Provider secrets are Cloudflare Worker secrets and must never appear in HTML, JavaScript bundles, Git history, logs, or API responses.

Provider adapter contract:
- `id`, `label`, `capabilities`, `isConfigured(env)`, `generate({messages, task, options}, env)`.
- Normalised result: `{ text, provider, model, usage, citations? }`.
- Router modes: `auto`, `gemini`, `cloudflare`. Reject unavailable manual selections with a helpful error; do not silently substitute a different model when a student explicitly chooses one.
- Auto mode prefers eligible configured Gemini Free for supported text/vision tasks, then Cloudflare Workers AI Free. Provider failures may fall back only to another free provider and must disclose the actual provider used.
- Conversation history and student context remain owned by LET'SLEARN, not by model-provider memory.

## Security and cost controls
- Firebase ID-token authentication and verified-email requirement remain in force.
- Enforce per-user request limits, bounded history/context, request timeouts, response-size limits, and safe error messages.
- Do not log prompts, uploaded document contents, tokens, API keys, or student personal data.
- No Firestore schema/rules changes are part of the initial provider adapter. Any later persistence change must include the complete matching Firestore rules and migration notes in the same change.
- Keep provider usage/cost metadata aggregate-only and avoid storing message content in analytics.

## Delivery stages
1. Provider abstraction and Gemini Free adapter; retain Cloudflare free fallback.
2. Unified tutor UI: Auto/manual selection, clear active-provider label, continuity across provider switches, history, accessible composer and response actions.
3. Secure document and image input with server-side limits and explicit support declarations.
4. Optional collaboration (disabled by default; only free providers; show disagreements).
5. Website design system and responsive dashboard/profile refinements.
6. Learning tools: quizzes, exam practice, progress and recommendations.
7. Automated checks plus authenticated staging tests before any production release.

## Current known limitations
- Gemini Free availability is account/project dependent and may be restricted. The application must handle 403/quota responses without prompting for payment.
- The current Cloudflare Worker uses a Workers AI model and existing Firebase verification. It is not yet a multi-provider router.
- No provider is live until a server-side key/configuration is added and an actual test succeeds.
