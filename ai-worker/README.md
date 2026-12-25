# LET'S LEARN AI Learning Centre — development setup

## What's included
- Firebase-authenticated AI study tutor, grounded in selected built-in LET'S LEARN unit notes, with optional learner notes.
- AI written-answer marking that evaluates meaning, accepts valid alternative wording, awards partial marks, and returns feedback.
- Live current-affairs research using Google News RSS localized to Ghana, with report dates and publisher links.
- Cloudflare Workers AI backend. No provider key is placed in browser code.
- Requests require a verified Firebase account. The Worker accepts requests only from the GitHub Pages origin.

## Free-first provider policy
The Worker supports `auto`, `gemini`, and `cloudflare`:
- `auto` prefers Gemini when a Gemini API key is configured, then falls back to Cloudflare Workers AI Free if Gemini is unavailable.
- `gemini` uses Gemini only and returns an error if it is unavailable.
- `cloudflare` uses the Cloudflare Workers AI binding only.

The default Gemini model is `gemini-3.5-flash-lite`. Free-tier access depends on the Google AI Studio project/account; verify eligibility and current quotas before configuring a key. Google has not announced a shutdown date for this model as of its December 16, 2026 forum response, but limits and availability can change: https://aistudio.google.com/docs/rate-limits and https://aistudio.google.com/docs/deprecations.

**Never enable Cloud Billing, add a payment method, upgrade a plan, or use a paid fallback without the owner's explicit approval.** OpenAI and Anthropic API providers are not enabled because general free API access is not confirmed.

## Cloudflare Free limits
Use Cloudflare Workers Free only. Workers AI documents a daily free allocation; requests must stop when the free allowance is exhausted. Check the current official limits before deployment:
- https://developers.cloudflare.com/workers-ai/platform/pricing/
- https://developers.cloudflare.com/workers/platform/pricing/

The configured text model is `@cf/zai-org/glm-4.7-flash`. Do not upgrade to Workers Paid or add billing.

## Secrets and admin-user export
- Never commit API keys, service-account JSON, or private keys.
- Optional Gemini secret: run `npx wrangler secret put GEMINI_API_KEY` from this directory, then paste the key only into Wrangler's secure prompt. Do not enable billing to obtain it.
- Optional Firebase Authentication user-list export uses `FIREBASE_SERVICE_ACCOUNT_JSON`. Configure it only after verifying that the service account has the minimum read-only permissions needed for Firebase Authentication user listing. Never use an owner/editor service account for this feature.
- The admin export is restricted in code to the verified account `letslearn.feedback@gmail.com`. Review that allowlist before any production deployment.
- Secrets have not been configured by this code change.

## Deploy only after review
1. Sign in to Cloudflare on the Free plan.
2. From this directory, run `npx wrangler login` and then `npx wrangler deploy`.
3. Copy the Worker URL.
4. Set `AI_API_URL` in the main `index.html` integration to that exact Worker URL.
5. Publish the development branch to a private/limited preview for testing only. Do not merge to `main` yet.

No Firebase database schema or Firestore rules changes are required by this AI version. The Worker verifies Firebase ID tokens and does not read or write Firestore. The optional admin export reads Firebase Authentication user records only.

## Document-reader limitations
PDF and Word `.docx` upload uses browser-side extraction (PDF.js and Mammoth). Extracted text is split into sections and relevant excerpts are selected locally before being sent to the Worker. Original files are not uploaded or stored by the service. Scanned PDFs without selectable text are not supported; OCR is not included. The current in-memory document selection lasts only while the AI Learning Centre page remains open.

## Current integration status
- The AI Tutor is a first-class page inside the main LET'S LEARN app.
- Written quizzes offer **Mark with AI** and **Quick keyword check**. AI results are added to the learner's written score and answer sheet; the quick check remains available as a fallback.
- The Worker validates the model's JSON score before returning it to the app.
- The main app's `AI_API_URL` points to the existing Cloudflare Worker endpoint. The latest development Worker changes in this branch are not live until the Worker is deliberately deployed; the existing endpoint may still be running an earlier version.
- The built-in AI Learning Centre in `index.html` includes course-note selection, local PDF/Word text extraction, tutor questions, current-affairs research with source links, and AI written-answer marking. The separate `ai.html` page is a standalone development interface and is not required for the main app.
- Live current-affairs research is implemented in the Worker and integrated into the main app. The latest Worker source has not been deployed or live-tested.
- Built-in course notes and uploaded PDF/Word text can be combined for tutoring. Text extraction occurs in the browser; the Worker receives selected text excerpts, not the original file.
- Deployment and real Firebase/browser testing remain outstanding.
- No Firebase rules have been published and no live service has been changed.
