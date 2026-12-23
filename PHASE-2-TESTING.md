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
