# LET'S LEARN Phase 2 — Test notes

This branch is a development build. It is not deployed to the live site.

## Added in this branch
- Mistake Notebook and Smart Revision, based on saved quiz results.
- Learning Paths, using the existing course topics and best scores.
- Personal Library for notes and links. Current version stores data in this browser's local storage only; it does not sync across devices.
- Notifications summary for recent quiz attempts and revision reminders. These are local summaries, not push notifications.
- Offline app-shell foundation: manifest, service worker registration, and a connection notice. It does not cache private account data, Firebase requests, or guarantee offline sign-in/course use.
- Bottom navigation labels and active-tab styling.

## Important limitations
- Friends, private messaging, study groups, and shared resources are not enabled yet. They require a verified, complete Firestore ruleset and end-to-end permission tests.
- No Firebase rules or authentication configuration have been changed.
- No production deployment or merge has been performed.
- No real-browser, iPad, or live Firebase test has been completed in this environment.

## Manual test checklist for a preview deployment
1. Sign in with a dedicated test account; do not use a student's real account.
2. Complete a quiz and confirm the Mistake Notebook and Smart Revision reflect the result.
3. Open Learning Paths and check that topic links open the correct topic.
4. Save a test note and a test link in Personal Library; refresh and confirm they remain on the same browser.
5. Open Notifications and check the quiz activity summary.
6. Load the app once online, then enable airplane mode and reopen the app. Record which shell assets load; sign-in and account syncing are expected to require internet.
7. Restore internet and confirm normal sign-in and syncing.

Do not publish Firestore rules or merge this branch until the missing social-feature rules have been reviewed against the exact current production rules and tested.

## AI Learning Centre and administrator checks
The current development build includes the expanded AI Studio (chat history, saved explanations, study prompts, preferences, reminders and focus timer), local PDF/Word text extraction, current-affairs research with source links, AI written-answer marking, image generation, and a restricted administrator user-list export.

Before the owner is asked to test, the latest Worker source must be deliberately deployed to the existing Cloudflare Worker using the Free plan only. Do not add billing or publish Firestore rules for this work. The admin export requires the optional `FIREBASE_SERVICE_ACCOUNT_JSON` Cloudflare secret and a service account with only the required read-only Firebase Authentication permissions. Never put the service-account JSON in GitHub or browser code.

When a preview is approved, use this consolidated checklist:
1. Sign in with a dedicated verified learner test account; confirm ordinary tutor questions and follow-up questions use the same conversation.
2. Upload a text-based PDF and a Word `.docx`; confirm relevant excerpts are used and the original files are not uploaded. Confirm scanned PDFs show the OCR limitation.
3. Ask a current-affairs question; check the report dates, publisher links and that the explanation does not claim more than its sources establish.
4. Complete a written quiz using **Mark with AI**, then use **Quick keyword check** as the fallback; verify partial marks and feedback are recorded in the answer sheet.
5. Save an AI explanation to the Library, reload the page, and confirm saved conversations and library items remain on that browser.
6. Test the focus timer and a study reminder while the app is open. These are local browser features, not guaranteed background push notifications.
7. If image generation is available, create and download a harmless study illustration; verify the free allowance and no paid fallback.
8. Sign in as the specifically authorised admin account and test the read-only user lookup and CSV export. Repeat with a non-admin account and confirm access is denied. Do not send emails or change user records.
9. Confirm the app remains usable when the AI service is unavailable and that no request is silently routed to a paid provider.
10. Recheck sign-in, quiz progress, Personal Library, community access and offline shell after restoring the network.

The GitHub automated syntax workflow has passed for the current development commit. It does not replace the browser, Firebase, Cloudflare or permission tests above.
