const crypto = require('crypto');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const idToken = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!idToken) return res.status(401).json({ error: 'Sign in is required.' });

  const { FIREBASE_API_KEY, FIREBASE_DATABASE_URL, ADMIN_UID, IMAGEKIT_PRIVATE_KEY, IMAGEKIT_PUBLIC_KEY } = process.env;
  if (!FIREBASE_API_KEY || !FIREBASE_DATABASE_URL || !ADMIN_UID || !IMAGEKIT_PRIVATE_KEY || !IMAGEKIT_PUBLIC_KEY) {
    return res.status(500).json({ error: 'Server environment variables are incomplete. Ask the administrator to check Vercel settings.' });
  }

  try {
    // Validate the Firebase ID token with Firebase Authentication.
    const verifyResponse = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_API_KEY)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken })
    });
    if (!verifyResponse.ok) return res.status(401).json({ error: 'Your sign-in session is invalid. Please sign in again.' });
    const verifyData = await verifyResponse.json();
    const user = verifyData.users && verifyData.users[0];
    if (!user || !user.localId) return res.status(401).json({ error: 'Could not verify your account.' });

    let allowed = user.localId === ADMIN_UID;
    if (!allowed) {
      const dbUrl = FIREBASE_DATABASE_URL.replace(/\/$/, '');
      const profileResponse = await fetch(`${dbUrl}/users/${encodeURIComponent(user.localId)}.json?auth=${encodeURIComponent(idToken)}`);
      if (!profileResponse.ok) return res.status(403).json({ error: 'Your account is not approved for uploads.' });
      const profile = await profileResponse.json();
      allowed = !!(profile && profile.active === true && (profile.role === 'media' || profile.role === 'working_secretary'));
    }
    if (!allowed) return res.status(403).json({ error: 'Your role does not allow poster uploads.' });

    const token = crypto.randomUUID();
    const expire = Math.floor(Date.now() / 1000) + 30 * 60;
    const signature = crypto.createHmac('sha1', IMAGEKIT_PRIVATE_KEY).update(token + expire).digest('hex');
    return res.status(200).json({ token, expire, signature, publicKey: IMAGEKIT_PUBLIC_KEY });
  } catch (error) {
    return res.status(500).json({ error: 'Could not create a secure upload signature.' });
  }
};
