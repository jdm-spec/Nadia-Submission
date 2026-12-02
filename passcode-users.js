const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { getDb, verifyAdmin } = require('../lib/firebase-admin');

const ROLES = ['media', 'documentation', 'working_secretary'];
const validId = s => /^[a-z0-9_-]{3,24}$/.test(s);

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    await verifyAdmin(req);
    const db = getDb();

    if (req.method === 'GET') {
      const snap = await db.ref('passcodeAccounts').once('value');
      const users = Object.values(snap.val() || {})
        .filter(x => x && x.role !== 'admin')
        .map(({ userId, displayName, role, active, createdAt }) => ({ userId, displayName, role, active, createdAt }));
      return res.status(200).json({ users });
    }

    if (req.method === 'POST') {
      const userId = String(req.body && req.body.userId || '').trim().toLowerCase();
      const displayName = String(req.body && req.body.displayName || '').trim().slice(0, 80);
      const passcode = String(req.body && req.body.passcode || '');
      const role = String(req.body && req.body.role || '');

      if (!validId(userId) || !displayName || passcode.length < 6 || passcode.length > 100 || !ROLES.includes(role)) {
        return res.status(400).json({ error: 'User ID (3–24), പേര്, കുറഞ്ഞത് 6 അക്ഷരമുള്ള Passcode, ശരിയായ role എന്നിവ നൽകുക.' });
      }

      const ref = db.ref('passcodeAccounts/' + userId);
      const uid = 'nadia_' + crypto.randomUUID().replace(/-/g, '');
      const createdAt = Date.now();
      const account = {
        uid, userId, displayName, role, active: true,
        passcodeHash: await bcrypt.hash(passcode, 12), createdAt
      };
      const result = await ref.transaction(current => current === null ? account : undefined);
      if (!result.committed) return res.status(409).json({ error: 'ഈ User ID ഇതിനകം ഉപയോഗത്തിലുണ്ട്.' });

      await db.ref('users/' + uid).set({ uid, userId, displayName, role, active: true, createdAt });
      return res.status(201).json({ ok: true, user: { userId, displayName, role, active: true } });
    }

    if (req.method === 'PATCH') {
      const userId = String(req.body && req.body.userId || '').trim().toLowerCase();
      const role = String(req.body && req.body.role || '');
      const active = req.body && req.body.active;
      const passcode = req.body && req.body.passcode !== undefined ? String(req.body.passcode) : '';

      if (!validId(userId) || !ROLES.includes(role) || typeof active !== 'boolean' ||
          (passcode && (passcode.length < 6 || passcode.length > 100))) {
        return res.status(400).json({ error: 'അക്കൗണ്ട് വിവരങ്ങൾ ശരിയല്ല.' });
      }

      const ref = db.ref('passcodeAccounts/' + userId);
      const snap = await ref.once('value');
      const account = snap.val();
      if (!account || account.role === 'admin' || !account.uid) {
        return res.status(404).json({ error: 'ഉപയോക്താവിനെ കണ്ടെത്താനായില്ല.' });
      }

      const updates = {};
      updates['passcodeAccounts/' + userId + '/role'] = role;
      updates['passcodeAccounts/' + userId + '/active'] = active;
      updates['users/' + account.uid + '/role'] = role;
      updates['users/' + account.uid + '/active'] = active;

      if (passcode) {
        const passcodeHash = await bcrypt.hash(passcode, 12);
        updates['passcodeAccounts/' + userId + '/passcodeHash'] = passcodeHash;
      }

      await db.ref().update(updates);
      return res.status(200).json({ ok: true });
    }

    res.setHeader('Allow', 'GET, POST, PATCH');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    return res.status(error.status || 500).json({
      error: error.status ? error.message : 'ഉപയോക്തൃ മാനേജ്മെന്റ് സേവനം ലഭ്യമല്ല. Server settings പരിശോധിക്കുക.'
    });
  }
};
