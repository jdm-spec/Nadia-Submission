# Nadia Submission — Firebase + ImageKit + Vercel

This is a mobile-friendly static HTML app with Firebase Authentication and Realtime Database. Poster uploads use ImageKit through a Vercel serverless signature endpoint. There is no always-running Node.js server; Vercel runs the small `api/imagekit-auth.js` function when a poster upload is requested.

## Already configured in this package
- Firebase project: `nadiasubmission-e4958`
- Firebase Web App configuration is included in `index.html` (client configuration only).
- Admin UID is configured in `index.html` and `firebase.rules.json`.
- ImageKit public key is supplied to the frontend by the Vercel signature function.
- ImageKit private key is **not** included in this ZIP.

## Before deployment
1. **Rotate the ImageKit private key.** The old private key was shared in chat, so treat it as exposed. Generate a new private key in ImageKit. Never put it in `index.html`, GitHub, or this ZIP.
2. In Vercel → Project → Settings → Environment Variables, add the following for Production (and Preview if you will test previews):
   - `FIREBASE_API_KEY` = the Firebase Web API key from `index.html`
   - `FIREBASE_DATABASE_URL` = `https://nadiasubmission-e4958-default-rtdb.firebaseio.com`
   - `ADMIN_UID` = `hhJLbP7s4IQUpbqZ1Y5ZxLS0lKo2`
   - `IMAGEKIT_PUBLIC_KEY` = your ImageKit public key
   - `IMAGEKIT_PRIVATE_KEY` = the **newly rotated** ImageKit private key
3. Redeploy the Vercel project after setting environment variables.
4. Firebase Console → Authentication → Sign-in method: enable Email/Password (for the administrator login) and Google (for uploader login).
5. Firebase Console → Authentication → Settings → Authorized domains: add your Vercel domain.
6. Firebase Console → Realtime Database → Rules: publish the included `firebase.rules.json` rules. They already contain the configured Admin UID.
7. Make sure the admin Google account has UID `hhJLbP7s4IQUpbqZ1Y5ZxLS0lKo2`. Do not rely on email alone; Firebase rules authorize by UID.

## Admin login
- The admin email is prefilled on the sign-in screen. Enter the current password manually; the password is not stored in the app or ZIP.
- Because the password was shared in chat, change it in Firebase Authentication before deployment and use the new password.
- The Firebase UID of this email/password account must exactly match the configured Admin UID.

## Roles
- `admin`: full access and user-role management.
- `media`: poster images and video links.
- `documentation`: document links.
- `working_secretary`: posters, video links, and document links.
- New users: pending until the admin assigns a role.

## Submissions
- Posters: image upload to ImageKit (10 MB client-side limit).
- Videos: upload separately through YouTube Studio and paste the link.
- Documents: upload to Google Drive and paste a share link with the intended permissions.
- Metadata is stored in Realtime Database under `submissions/{uid}/{pushId}`.

## Deploy to Vercel from a phone
1. Extract this ZIP.
2. Upload the project folder to a GitHub repository (or use Vercel's supported upload flow). Ensure `index.html`, `vercel.json`, and the `api` folder are at the project root.
3. Import the project into Vercel. Framework preset: Other. No build command is required.
4. Add the environment variables listed above and redeploy.
5. Add the deployed Vercel domain to Firebase Authentication authorized domains.

## Security and limitations
- Never share passwords, Firebase service-account JSON, or ImageKit private keys in chat or frontend code.
- Firebase Web App config is intended for client use; Realtime Database rules protect the data.
- The Vercel function validates the Firebase ID token and checks that the account is the configured admin or an active `media` / `working_secretary` user before signing poster uploads.
- The 10 MB file limit is enforced in the browser. For stronger abuse protection, also configure ImageKit account-level upload restrictions and monitor usage.
- YouTube Unlisted is not private: anyone with the link can watch. Google Drive sharing permissions are controlled separately.
- This ZIP has been syntax-checked, but it has not been end-to-end tested against your live Firebase, ImageKit, and Vercel accounts. Test with sample accounts and files before using it for important submissions.

## Test checklist
- Admin signs in with Google and sees User access.
- A new account signs in and appears pending.
- Admin assigns Media, Documentation, or Working Secretary.
- Media can upload a poster and add a video link, but cannot add a document.
- Documentation can add a document link, but cannot upload a poster or add a video.
- Working Secretary can submit all three types.
- A pending user cannot obtain an ImageKit upload signature.
- Test on a second phone/browser to confirm cross-device records.
