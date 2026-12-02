# Nadia Submission — Flat-folder deployment edition

This version keeps the project files in one folder. There is **no `api/` folder and no `lib/` folder**. The Vercel backend is a single root-level `server.js` Express application, and Firebase Admin setup is in the root-level `firebase-admin.js`. The browser still uses HTML/CSS/vanilla JavaScript.

## Files
- `index.html` — frontend
- `server.js` — all server endpoints: passcode login, user management, ImageKit signing
- `firebase-admin.js` — server-only Firebase Admin initialization and token verification helpers
- `package.json` — Express, Firebase Admin SDK, bcryptjs dependencies
- `firebase.rules.json` — Realtime Database security rules
- `.env.example` — names/examples of required Vercel environment variables (not real secrets)
- `README.md` — setup guide

## 1. Firebase Service Account
Firebase Console → Project Settings → Service Accounts → Generate new private key. Copy the full JSON content into Vercel Environment Variables as `FIREBASE_SERVICE_ACCOUNT_JSON`. Never put it in `index.html`, GitHub, or chat. Add `FIREBASE_DATABASE_URL` with `https://nadiasubmission-e4958-default-rtdb.firebaseio.com`.

## 2. Vercel Environment Variables
Add these in Vercel → Project → Settings → Environment Variables (Production; Preview too if needed):
- `FIREBASE_DATABASE_URL` = `https://nadiasubmission-e4958-default-rtdb.firebaseio.com`
- `FIREBASE_SERVICE_ACCOUNT_JSON` = entire Firebase service-account JSON
- `ADMIN_UID` = the Firebase Auth UID configured for the initial administrator
- `BOOTSTRAP_ADMIN_USER_ID` = e.g. `irshad`
- `BOOTSTRAP_ADMIN_PASSCODE` = a new strong passcode (do not share it)
- `BOOTSTRAP_ADMIN_NAME` = administrator display name
- `IMAGEKIT_PUBLIC_KEY` = new/current ImageKit public key
- `IMAGEKIT_PRIVATE_KEY` = newly rotated ImageKit private key; keep secret

## 3. Deploy to Vercel
1. Import the folder/repository into Vercel.
2. Keep the Root Directory set to the folder containing `package.json`, `server.js`, and `vercel.json`.
3. This project has no `api/` folder. The root-level `vercel.json` routes all requests to `server.js` as a Node.js Function. Do not add an `api/**/*.js` functions glob.
4. Add all Environment Variables and deploy. Vercel installs dependencies from `package.json`.
5. Test `/` and `/api/passcode-login` (the latter should return a JSON method/error response rather than a Vercel HTML 404 page).

The API endpoints are `/api/passcode-login`, `/api/passcode-users`, and `/api/imagekit-auth`, all handled by the same `server.js`.

## 4. Firebase Rules
After the new server deployment is successful, publish the contents of `firebase.rules.json` in Firebase Console → Realtime Database → Rules. The rules deny direct unauthenticated access and use the current user profile role in the database, so a stale custom-token role does not preserve old Admin permissions. Firebase Admin SDK server operations bypass these client rules.

## 5. First Admin Login
The first successful login with `BOOTSTRAP_ADMIN_USER_ID` and `BOOTSTRAP_ADMIN_PASSCODE` creates the administrator account. Passcodes are stored as bcrypt hashes. Once confirmed, remove `BOOTSTRAP_ADMIN_PASSCODE` from Vercel if you do not want the bootstrap credential to remain available.

## Security
- Never commit or share Firebase service-account JSON, ImageKit private key, or passcodes.
- Rotate the previously shared ImageKit private key before deployment.
- The server checks current database profile status and role on protected API requests.
- Firebase Realtime Database client rules prevent direct reads/writes except the permitted authenticated profile/submission operations.
- YouTube Unlisted videos are accessible to anyone with the link; Google Drive access depends on Drive sharing settings.

## UI update
The frontend now uses a responsive green-and-white dashboard style, a split login screen, responsive summary cards, and simplified submission/user-management panels. Existing element IDs and frontend submission flows are retained.

## Validation status
JavaScript syntax and Firebase Rules JSON syntax are checked locally. Vercel routing configuration is included for the root-level Express server. This package has not been live-tested against your Firebase, ImageKit, or Vercel projects. Test using non-production accounts before sharing with users.
