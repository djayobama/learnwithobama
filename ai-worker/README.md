# LET'S LEARN AI Learning Centre — development setup

## What's included
- Firebase-authenticated AI study tutor, grounded in course text supplied by the page.
- AI written-answer marking that scores meaning rather than exact keywords, awards partial marks, and returns feedback.
- Cloudflare Workers AI backend. No API key is placed in browser code.
- Requests require a verified Firebase account. The Worker only accepts the GitHub Pages origin.

## Cost protection
Use Cloudflare Workers Free only. Workers AI currently documents a 10,000-Neuron daily free allocation; requests fail when the free allowance is exhausted. Do not upgrade to Workers Paid, add a payment method, or enable paid models. This project deliberately has no paid fallback. Check the current official limits before deployment:
https://developers.cloudflare.com/workers-ai/platform/pricing/
https://developers.cloudflare.com/workers/platform/pricing/

The Worker uses the open model @cf/meta/llama-3.1-8b-instruct-fast. Confirm it remains available on the Free plan before deployment. If Cloudflare asks for billing or an upgrade, stop and do not proceed.

## Deploy only after review
1. Create/sign in to a Cloudflare account using the Free plan.
2. In a terminal with Wrangler installed, run from this folder:
   - `npx wrangler login`
   - `npx wrangler deploy`
3. Copy the Worker URL. Do not change any paid plan settings.
4. Set `AI_API_URL` in the main `index.html` AI integration to that exact Worker URL. The legacy `ai.html` preview is not the main learner entry point.
5. Publish the GitHub development branch to a preview for testing only. Do not merge to main yet.

No Firebase database schema or Firestore rules changes are required by this first AI version. The Worker verifies Firebase ID tokens and does not read or write Firestore.

## Not yet included
Live current-affairs search and uploaded-PDF retrieval need separate source/retrieval work. The tutor must not pretend it has live news access. Do not treat this first build as a complete AI system until those are implemented and tested.


## Current integration status

- The AI Tutor is a first-class page inside the main LET'S LEARN app.
- Existing written quizzes now offer **Mark with AI** and **Quick keyword check**. AI results are added to the learner's written score and answer sheet; the quick check remains available as a fallback.
- The worker validates the model's JSON score before returning it to the app.
- The AI endpoint URL is intentionally blank in the front end until a verified free-plan deployment is configured. The AI buttons will explain that the service is not connected; they will not silently call a paid service.
- Live current-affairs search and automatic retrieval of uploaded programme documents are not yet implemented.
- No Firestore data is written by this AI flow, so this change does not require Firestore rules or database schema changes.
- Deployment, free-model eligibility verification, and real Firebase/browser testing remain outstanding. Do not upgrade to a paid Cloudflare plan or add billing.
