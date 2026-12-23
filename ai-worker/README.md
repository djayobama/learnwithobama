# LET'S LEARN AI Learning Centre — development setup

## What's included
- Firebase-authenticated AI study tutor, automatically grounded in the selected built-in LET'S LEARN unit notes, with optional extra learner notes.
- AI written-answer marking that scores meaning rather than exact keywords, awards partial marks, and returns feedback.
- Live current-affairs research through a Google News RSS search localized to Ghana, with report dates and publisher links returned alongside the explanation.
- Cloudflare Workers AI backend. No API key is placed in browser code.
- Requests require a verified Firebase account. The Worker only accepts the GitHub Pages origin.

## Cost protection
Use Cloudflare Workers Free only. Workers AI currently documents a 10,000-Neuron daily free allocation; requests fail when the free allowance is exhausted. Do not upgrade to Workers Paid, add a payment method, or enable paid models. This project deliberately has no paid fallback. Check the current official limits before deployment:
https://developers.cloudflare.com/workers-ai/platform/pricing/
https://developers.cloudflare.com/workers/platform/pricing/

The Worker uses `@cf/zai-org/glm-4.7-flash`, which Cloudflare's July 28, 2026 Workers AI update lists among models available on Workers Free. The Free allocation is 10,000 Neurons per day; requests stop when the allowance is exhausted. Never upgrade or add billing.

## Deploy only after review
1. Create/sign in to a Cloudflare account using the Free plan.
2. In a terminal with Wrangler installed, run from this folder:
   - `npx wrangler login`
   - `npx wrangler deploy`
3. Copy the Worker URL. Do not change any paid plan settings.
4. Set `AI_API_URL` in the main `index.html` AI integration to that exact Worker URL. The legacy `ai.html` preview is not the main learner entry point.
5. Publish the GitHub development branch to a preview for testing only. Do not merge to main yet.

No Firebase database schema or Firestore rules changes are required by this first AI version. The Worker verifies Firebase ID tokens and does not read or write Firestore.

## Document-reader limitations
PDF and Word `.docx` upload is implemented in the main app using browser-side extraction (PDF.js and Mammoth). Extracted text is split into sections and question-relevant excerpts are selected locally before being sent to the Worker. Original files are not uploaded or stored by the service. Scanned PDFs without selectable text are not supported yet; OCR is not included. The current in-memory document selection lasts only while the AI Learning Centre page remains open.


## Current integration status

- The AI Tutor is a first-class page inside the main LET'S LEARN app.
- Existing written quizzes now offer **Mark with AI** and **Quick keyword check**. AI results are added to the learner's written score and answer sheet; the quick check remains available as a fallback.
- The worker validates the model's JSON score before returning it to the app.
- The AI endpoint URL is intentionally blank in the front end until a verified free-plan deployment is configured. The AI buttons will explain that the service is not connected; they will not silently call a paid service.
- Live current-affairs search is implemented in the Worker and the in-app interface, but has not been deployed or live-tested.
- Built-in course notes and uploaded PDF/Word `.docx` text can be combined for tutoring. Document extraction and question-relevant excerpt retrieval happen in the browser; the Worker receives only extracted text, not the original file.
- No Firestore data is written by this AI flow, so this change does not require Firestore rules or database schema changes.
- Deployment and real Firebase/browser testing remain outstanding. Cloudflare currently lists GLM-4.7-Flash as a Workers Free model; the account's plan and remaining daily allowance still need to be confirmed at deployment. The main app's `AI_API_URL` is intentionally blank until the owner deploys and verifies the Worker on the Free plan. Do not upgrade to a paid Cloudflare plan or add billing.

