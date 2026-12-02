const crypto = require('crypto');
const { getDb, verifyUser } = require('../lib/firebase-admin');
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const decoded = await verifyUser(req);
    const { IMAGEKIT_PRIVATE_KEY, IMAGEKIT_PUBLIC_KEY } = process.env;
    if (!IMAGEKIT_PRIVATE_KEY || !IMAGEKIT_PUBLIC_KEY) return res.status(500).json({ error: 'ImageKit environment variables are missing.' });
    const snap = await getDb().ref('users/' + decoded.uid).once('value');
    const profile = snap.val();
    const allowed = !!(profile && profile.active === true && (profile.role === 'admin' || profile.role === 'media' || profile.role === 'working_secretary'));
    if (!allowed) return res.status(403).json({ error: 'ഈ അക്കൗണ്ടിന് പോസ്റ്റർ അപ്‌ലോഡ് അനുമതിയില്ല.' });
    const token = crypto.randomUUID();
    const expire = Math.floor(Date.now() / 1000) + 30 * 60;
    const signature = crypto.createHmac('sha1', IMAGEKIT_PRIVATE_KEY).update(token + expire).digest('hex');
    return res.status(200).json({ token, expire, signature, publicKey: IMAGEKIT_PUBLIC_KEY });
  } catch (error) {
    return res.status(error.status || 500).json({ error: error.status ? error.message : 'സുരക്ഷിത ImageKit അനുമതി സൃഷ്ടിക്കാനായില്ല.' });
  }
};
