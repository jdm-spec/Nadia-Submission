# Nadia Submission — User ID + Passcode edition

This version removes Firebase Google and email/password login from the website UI. Every person signs in with an individual User ID and Passcode. Firebase Realtime Database stores profiles and submissions; passcodes are bcrypt-hashed on the server and are never stored in browser code or plain text in the database. Vercel Functions handle passcode login, account management, and ImageKit upload signatures. After login, the browser uses the Firebase Custom Token to access Realtime Database directly under strict Firebase Rules. There is no always-running Node.js server.

## Included
- Mobile-first Malayalam login and submission interface.
- Individual User ID + Passcode accounts.
- Admin can create users, assign roles, disable accounts, and reset passcodes.
- Roles: Admin, Media (posters + videos), Documentation (documents), Working Secretary (all submission types).
- Firebase custom-token authentication and Realtime Database rules.
- ImageKit secure poster upload signature endpoint.
- Video links (YouTube) and document links (Google Drive).

## Important setup before deployment

### 1. Firebase Admin service account (must be kept secret)
The new passcode system needs a trusted server-side connection to Firebase to hash/check passcodes and issue Firebase custom tokens. In Firebase Console → Project Settings → Service Accounts → Generate new private key, download the JSON file. **Do not send this file in chat and do not put it in index.html or GitHub.** In Vercel → Project → Settings → Environment Variables, create `FIREBASE_SERVICE_ACCOUNT_JSON` and paste the entire JSON file contents as its value. Also add `FIREBASE_DATABASE_URL` with `https://nadiasubmission-e4958-default-rtdb.firebaseio.com`.

### 2. Bootstrap Admin
Add these Vercel Environment Variables:
- `ADMIN_UID` = `hhJLbP7s4IQUpbqZ1Y5ZxLS0lKo2` (the UID supplied earlier)
- `BOOTSTRAP_ADMIN_USER_ID` = `irshad` (or another ID you choose; 3–24 lowercase letters/numbers/underscore/hyphen)
- `BOOTSTRAP_ADMIN_PASSCODE` = create a NEW strong passcode of at least 6 characters. Do not send it in chat.
- `BOOTSTRAP_ADMIN_NAME` = your display name (optional)

On the first successful login using this User ID + Passcode, the server creates the Admin profile and stores only a bcrypt hash. After the first login, you can keep the bootstrap variables in Vercel as recovery credentials, or remove `BOOTSTRAP_ADMIN_PASSCODE` after confirming that the Admin account exists. If removed, a forgotten Admin passcode requires a deliberate server-side reset.

### 3. ImageKit
Add `IMAGEKIT_PUBLIC_KEY` and `IMAGEKIT_PRIVATE_KEY` in Vercel Environment Variables. Use a newly rotated ImageKit private key because the earlier private key was shared in chat. Never add the private key to the website source.

### 4. Deploy and Firebase rules
1. Upload the entire folder to GitHub or Vercel. Keep `index.html`, `package.json`, `vercel.json`, `firebase.rules.json`, and `api/` at the project root.
2. In Vercel, add all environment variables above for Production (and Preview if required), then redeploy. Vercel installs `firebase-admin` and `bcryptjs` from `package.json`.
3. Deploy the Vercel project and confirm that `/api/passcode-login` responds (a GET request should return Method not allowed, not a 404).
4. In Firebase Console → Authentication, enable the Firebase Authentication service if it has not been started. This app uses Firebase Custom Tokens; users do not need Google or Email/Password sign-in providers.
5. Only after the Vercel API is deployed and the frontend uses the Custom Token login, open Firebase Console → Realtime Database → Rules and publish the included `firebase.rules.json`. Do not publish the deny-all rules before deploying the API and switching the app, or existing users will lose database access.
6. Do not delete the Firebase project or Realtime Database. Add the deployed Vercel domain to Authorized domains if Firebase Console asks for it.

## How to use
1. Admin logs in using the bootstrap User ID and Passcode set in Vercel.
2. Admin opens User Access and creates one account per person.
3. Give each person their User ID and Passcode privately.
4. Assign role: Media, Documentation, or Working Secretary. Admin has full read access and user management.
5. A user can submit only the allowed types and can view their own submissions. Admin can view all submissions.

## Security notes
- Never send or commit the Firebase service-account JSON, private key, ImageKit private key, or passcodes.
- Passcodes are hashed with bcrypt (cost 12). Login attempts are rate-limited per User ID and IP for 15 minutes.
- Firebase Admin SDK bypasses Realtime Database rules on server functions; API endpoints explicitly verify Admin ID tokens and roles.
- User profile and credential writes are blocked from browser clients; only server functions create/update accounts.
- Database Rules and server-side admin checks read the current user profile in Realtime Database, so role changes and disabled accounts take effect without relying only on stale custom-token role claims. A disabled user's existing client session may still appear signed in until refreshed, but database reads/writes and protected API actions are denied.
- YouTube Unlisted is not private: anyone with the link can watch. Google Drive sharing is controlled separately.
- The source files have been reviewed and the rules expression's parentheses have been balanced. This ZIP has not been end-to-end tested against your live Firebase, ImageKit, or Vercel accounts. Deploy with test accounts first.

## Test checklist
- First Admin login bootstraps successfully.
- Admin creates one Media, one Documentation, and one Working Secretary account.
- Media can submit poster and video, but not documents.
- Documentation can submit documents only.
- Working Secretary can submit all three.
- Disabled accounts cannot sign in or submit.
- Admin can reset a user's passcode and change role.
- ImageKit poster upload works after setting the new keys.
- Test from another phone/browser to confirm cross-device access.
