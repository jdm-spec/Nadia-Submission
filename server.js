const express = require('express');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { getDb, getAuth } = require('./firebase-admin');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});

function safeEqual(a, b) {
  const aa = Buffer.from(String(a || ''));
  const bb = Buffer.from(String(b || ''));
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}
const normalizeUserId = value => String(value || '').trim().toLowerCase();
const validUserId = value => /^[a-z0-9_-]{3,24}$/.test(value);
const ROLES = ['media', 'documentation', 'working_secretary'];

function bearer(req) {
  return String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
}
async function verifyUser(req) {
  const token = bearer(req);
  if (!token) { const e = new Error('ലോഗിൻ ആവശ്യമാണ്.'); e.status = 401; throw e; }
  let decoded;
  try { decoded = await getAuth().verifyIdToken(token); }
  catch (_) { const e = new Error('ലോഗിൻ കാലാവധി കഴിഞ്ഞു. വീണ്ടും പ്രവേശിക്കുക.'); e.status = 401; throw e; }
  const snap = await getDb().ref('users/' + decoded.uid).once('value');
  const profile = snap.val();
  if (!profile || profile.active !== true) { const e = new Error('ഈ അക്കൗണ്ട് പ്രവർത്തനരഹിതമാണ്.'); e.status = 403; throw e; }
  return { decoded, profile };
}
async function verifyAdmin(req) {
  const auth = await verifyUser(req);
  if (auth.profile.role !== 'admin') { const e = new Error('ഈ പ്രവർത്തനം അഡ്മിന് മാത്രമേ ചെയ്യാനാകൂ.'); e.status = 403; throw e; }
  return auth;
}
function sendError(res, error, fallback) {
  if (error.status) return res.status(error.status).json({ error: error.message });
  console.error(fallback, error && error.message);
  return res.status(500).json({ error: fallback });
}

// User ID + Passcode login; creates the first Admin from Vercel-only variables.
app.post('/api/passcode-login', async (req, res) => {
  const userId = normalizeUserId(req.body && req.body.userId);
  const passcode = String(req.body && req.body.passcode || '');
  if (!validUserId(userId) || passcode.length < 6 || passcode.length > 100) {
    return res.status(400).json({ error: 'ശരിയായ User ID, കുറഞ്ഞത് 6 അക്ഷരമുള്ള Passcode എന്നിവ നൽകുക.' });
  }
  try {
    const db = getDb();
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim();
    const key = crypto.createHash('sha256').update(userId + '|' + ip).digest('hex');
    const attemptRef = db.ref('loginAttempts/' + key);
    const attemptSnap = await attemptRef.once('value');
    const attempt = attemptSnap.val();
    const now = Date.now();
    if (attempt && now - attempt.startedAt < 15 * 60 * 1000 && attempt.count >= 6) {
      return res.status(429).json({ error: 'വളരെ അധികം ശ്രമങ്ങൾ നടത്തി. 15 മിനിറ്റിന് ശേഷം വീണ്ടും ശ്രമിക്കുക.' });
    }
    const accountRef = db.ref('passcodeAccounts/' + userId);
    let account = (await accountRef.once('value')).val();
    if (!account && userId === normalizeUserId(process.env.BOOTSTRAP_ADMIN_USER_ID) && process.env.BOOTSTRAP_ADMIN_PASSCODE && process.env.ADMIN_UID && safeEqual(passcode, process.env.BOOTSTRAP_ADMIN_PASSCODE)) {
      const adminUid = process.env.ADMIN_UID;
      const displayName = process.env.BOOTSTRAP_ADMIN_NAME || 'Administrator';
      const fresh = { uid: adminUid, userId, displayName, role: 'admin', active: true, passcodeHash: await bcrypt.hash(passcode, 12), createdAt: now };
      await accountRef.transaction(current => current || fresh);
      await db.ref('users/' + adminUid).set({ uid: adminUid, userId, displayName, role: 'admin', active: true, createdAt: now });
      account = (await accountRef.once('value')).val();
    }
    const invalidHash = '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinvalid';
    const valid = !!(account && account.active === true && await bcrypt.compare(passcode, account.passcodeHash || invalidHash));
    if (!valid) {
      const next = (!attempt || now - attempt.startedAt >= 15 * 60 * 1000)
        ? { startedAt: now, count: 1 }
        : { startedAt: attempt.startedAt, count: attempt.count + 1 };
      await attemptRef.set(next);
      return res.status(401).json({ error: 'User ID അല്ലെങ്കിൽ Passcode ശരിയല്ല.' });
    }
    await attemptRef.remove();
    const profileSnap = await db.ref('users/' + account.uid).once('value');
    const profile = profileSnap.val();
    if (!profile || profile.active !== true || profile.role !== account.role) {
      return res.status(403).json({ error: 'ഈ അക്കൗണ്ട് പ്രവർത്തനരഹിതമാണ്. അഡ്മിനെ ബന്ധപ്പെടുക.' });
    }
    const customToken = await getAuth().createCustomToken(account.uid, { role: profile.role });
    return res.status(200).json({ customToken });
  } catch (error) {
    return sendError(res, error, 'ലോഗിൻ സേവനത്തിൽ പ്രശ്നമുണ്ട്. Vercel Environment Variables പരിശോധിക്കുക.');
  }
});

// Admin: list/create/update user accounts.
app.all('/api/passcode-users', async (req, res) => {
  try {
    await verifyAdmin(req);
    const db = getDb();
    if (req.method === 'GET') {
      const snap = await db.ref('passcodeAccounts').once('value');
      const users = Object.values(snap.val() || {}).filter(x => x.role !== 'admin')
        .map(({ userId, displayName, role, active, createdAt }) => ({ userId, displayName, role, active, createdAt }));
      return res.status(200).json({ users });
    }
    if (req.method === 'POST') {
      const userId = normalizeUserId(req.body && req.body.userId);
      const displayName = String(req.body && req.body.displayName || '').trim().slice(0, 80);
      const passcode = String(req.body && req.body.passcode || '');
      const role = String(req.body && req.body.role || '');
      if (!validUserId(userId) || !displayName || passcode.length < 6 || passcode.length > 100 || !ROLES.includes(role)) {
        return res.status(400).json({ error: 'User ID (3–24), പേര്, കുറഞ്ഞത് 6 അക്ഷരമുള്ള Passcode, ശരിയായ role എന്നിവ നൽകുക.' });
      }
      const ref = db.ref('passcodeAccounts/' + userId);
      const uid = 'nadia_' + crypto.randomUUID().replace(/-/g, '');
      const createdAt = Date.now();
      const account = { uid, userId, displayName, role, active: true, passcodeHash: await bcrypt.hash(passcode, 12), createdAt };
      const result = await ref.transaction(current => current === null ? account : undefined);
      if (!result.committed) return res.status(409).json({ error: 'ഈ User ID ഇതിനകം ഉപയോഗത്തിലുണ്ട്.' });
      await db.ref('users/' + uid).set({ uid, userId, displayName, role, active: true, createdAt });
      return res.status(201).json({ ok: true, user: { userId, displayName, role, active: true } });
    }
    if (req.method === 'PATCH') {
      const userId = normalizeUserId(req.body && req.body.userId);
      const role = String(req.body && req.body.role || '');
      const active = req.body && req.body.active;
      const passcode = req.body && req.body.passcode !== undefined ? String(req.body.passcode) : '';
      if (!validUserId(userId) || !ROLES.includes(role) || typeof active !== 'boolean' || (passcode && (passcode.length < 6 || passcode.length > 100))) {
        return res.status(400).json({ error: 'അക്കൗണ്ട് വിവരങ്ങൾ ശരിയല്ല.' });
      }
      const ref = db.ref('passcodeAccounts/' + userId);
      const snap = await ref.once('value');
      const account = snap.val();
      if (!account || account.role === 'admin') return res.status(404).json({ error: 'ഉപയോക്താവിനെ കണ്ടെത്താനായില്ല.' });
      const update = { role, active };
      if (passcode) update.passcodeHash = await bcrypt.hash(passcode, 12);
      await ref.update(update);
      await db.ref('users/' + account.uid).update({ role, active });
      return res.status(200).json({ ok: true });
    }
    res.setHeader('Allow', 'GET, POST, PATCH');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    return sendError(res, error, 'ഉപയോക്തൃ മാനേജ്മെന്റ് സേവനം ലഭ്യമല്ല. Server settings പരിശോധിക്കുക.');
  }
});

// ImageKit signed upload authorization.
app.post('/api/imagekit-auth', async (req, res) => {
  try {
    const { profile } = await verifyUser(req);
    const { IMAGEKIT_PRIVATE_KEY, IMAGEKIT_PUBLIC_KEY } = process.env;
    if (!IMAGEKIT_PRIVATE_KEY || !IMAGEKIT_PUBLIC_KEY) return res.status(500).json({ error: 'ImageKit environment variables are missing.' });
    const allowed = ['admin', 'media', 'working_secretary'].includes(profile.role);
    if (!allowed) return res.status(403).json({ error: 'ഈ അക്കൗണ്ടിന് പോസ്റ്റർ അപ്‌ലോഡ് അനുമതിയില്ല.' });
    const token = crypto.randomUUID();
    const expire = Math.floor(Date.now() / 1000) + 30 * 60;
    const signature = crypto.createHmac('sha1', IMAGEKIT_PRIVATE_KEY).update(token + expire).digest('hex');
    return res.status(200).json({ token, expire, signature, publicKey: IMAGEKIT_PUBLIC_KEY });
  } catch (error) {
    return sendError(res, error, 'സുരക്ഷിത ImageKit അനുമതി സൃഷ്ടിക്കാനായില്ല.');
  }
});

// Serve the single-page frontend from the same project folder.
app.get('/', (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.use((req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'API endpoint not found.' });
  return res.status(404).send('Not found');
});

module.exports = app;
