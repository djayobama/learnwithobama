# LET'S LEARN password security functions

These callable Firebase Functions send a six-digit email code and change a password only after the code is verified.

## Required setup (not performed here)

1. Use a Firebase project with Cloud Functions enabled. Deploying second-generation Cloud Functions requires the Blaze billing plan; do not upgrade without reviewing pricing and setting budget alerts.
2. Verify a sending domain with Resend and choose a sender address on that domain.
3. In the Firebase project, set the Resend API key as a Functions secret:
   `firebase functions:secrets:set RESEND_API_KEY`
4. Set the sender address:
   `firebase functions:config:set` is not used; configure the `MAIL_FROM` parameter when prompted during deployment, or set it in the function environment.
5. Deploy only after reviewing the Firebase project, billing, sender-domain, and security settings.

The functions require a signed-in user with a verified email and a recent authentication event (within 10 minutes). The browser must reauthenticate the user before calling them. Codes expire after 10 minutes, are rate-limited to one request per minute, and allow at most five attempts.

The code hash is stored in the private `passwordChangeChallenges/{uid}` collection. Do not grant clients read/write access to that collection. Firebase Admin SDK bypasses Firestore rules.

## Important
- This is a backend source implementation, not a deployed service.
- Email delivery requires a verified sender domain and a Resend API key.
- Function deployment can incur Firebase and email-provider costs.
- A successful password change is returned even if the follow-up notification email fails; the response exposes `confirmationSent`.
