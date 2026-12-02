const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { getDb, getAuth } = require('../lib/firebase-admin');

function safeEqual(a, b) {
  const aa = Buffer.from(String(a || ''));
  const bb = Buffer.from(String(b || ''));
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}
function normalizeUserId(value) { return String(value || '').trim().toLowerCase(); }
function validUserId(value) { return /^[a-z0-9_-]{3,24}$/.test(value); }

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const userId = normalizeUserId(req.body && req.body.userId);
  const passcode = String(req.body && req.body.passcode || '');
  if (!validUserId(userId) || passcode.length < 6 || passcode.length > 100) {
    return res.status(400).json({ error: 'ശരിയായ User ID, കുറഞ്ഞത് 6 അക്ഷരമുള്ള Passcode എന്നിവ നൽകുക.' });
  }

  try {
    const db = getDb();
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    const ip = forwarded || req.socket.remoteAddress || 'unknown';
    const key = crypto.createHash('sha256').update(userId + '|' + ip).digest('hex');
    const attemptRef = db.ref('loginAttempts/' + key);
    const attemptSnap = await attemptRef.once('value');
    const attempt = attemptSnap.val();
    const now = Date.now();

    if (attempt && now - Number(attempt.startedAt || 0) < 15 * 60 * 1000 && Number(attempt.count || 0) >= 6) {
      return res.status(429).json({ error: 'വളരെ അധികം ശ്രമങ്ങൾ നടത്തി. 15 മിനിറ്റിന് ശേഷം വീണ്ടും ശ്രമിക്കുക.' });
    }

    const accountRef = db.ref('passcodeAccounts/' + userId);
    let account = (await accountRef.once('value')).val();

    // Bootstrap the first administrator using credentials stored only in Vercel.
    if (!account &&
        userId === normalizeUserId(process.env.BOOTSTRAP_ADMIN_USER_ID) &&
        process.env.BOOTSTRAP_ADMIN_PASSCODE &&
        process.env.ADMIN_UID &&
        safeEqual(passcode, process.env.BOOTSTRAP_ADMIN_PASSCODE)) {
      const adminUid = process.env.ADMIN_UID;
      const displayName = process.env.BOOTSTRAP_ADMIN_NAME || 'Administrator';
      const newAccount = {
        uid: adminUid, userId, displayName, role: 'admin', active: true,
        passcodeHash: await bcrypt.hash(passcode, 12), createdAt: now
      };
      const profile = { uid: adminUid, userId, displayName, role: 'admin', active: true, createdAt: now };
      const result = await accountRef.transaction(current => current || newAccount);
      if (result.committed) await db.ref('users/' + adminUid).set(profile);
      account = (await accountRef.once('value')).val();
    }

    const hash = account && typeof account.passcodeHash === 'string' ? account.passcodeHash : '';
    const valid = !!(account && account.active === true && hash && await bcrypt.compare(passcode, hash));

    if (!valid) {
      const next = (!attempt || now - Number(attempt.startedAt || 0) >= 15 * 60 * 1000)
        ? { startedAt: now, count: 1 }
        : { startedAt: Number(attempt.startedAt), count: Number(attempt.count || 0) + 1 };
      await attemptRef.set(next);
      return res.status(401).json({ error: 'User ID അല്ലെങ്കിൽ Passcode ശരിയല്ല.' });
    }

    const profileSnap = await db.ref('users/' + account.uid).once('value');
    const profile = profileSnap.val();
    if (!profile || profile.active !== true || profile.role !== account.role) {
      return res.status(403).json({ error: 'ഈ അക്കൗണ്ടിന് ഇപ്പോൾ പ്രവേശനാനുമതിയില്ല. അഡ്മിനെ ബന്ധപ്പെടുക.' });
    }

    await attemptRef.remove();
    const customToken = await getAuth().createCustomToken(account.uid, { role: account.role });
    return res.status(200).json({ customToken });
  } catch (error) {
    console.error('Passcode login failed:', error.message);
    return res.status(500).json({ error: 'ലോഗിൻ സേവനത്തിൽ പ്രശ്നമുണ്ട്. Vercel Environment Variables പരിശോധിക്കുക.' });
  }
};
