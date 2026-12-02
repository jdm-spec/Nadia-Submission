const admin = require('firebase-admin');

function getAdminApp() {
  if (admin.apps.length) return admin.app();
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is missing in Vercel Environment Variables.');
  let serviceAccount;
  try { serviceAccount = JSON.parse(raw); } catch (_) { throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON.'); }
  if (serviceAccount.private_key) serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    databaseURL: process.env.FIREBASE_DATABASE_URL || 'https://nadiasubmission-e4958-default-rtdb.firebaseio.com'
  });
  return admin.app();
}

function getDb() { getAdminApp(); return admin.database(); }
function getAuth() { getAdminApp(); return admin.auth(); }
function bearer(req) { return (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim(); }

async function verifyUser(req) {
  const token = bearer(req);
  if (!token) {
    const e = new Error('ലോഗിൻ ആവശ്യമാണ്.');
    e.status = 401;
    throw e;
  }

  let decoded;
  try {
    decoded = await getAuth().verifyIdToken(token);
  } catch (_) {
    const e = new Error('ലോഗിൻ കാലാവധി കഴിഞ്ഞു. വീണ്ടും പ്രവേശിക്കുക.');
    e.status = 401;
    throw e;
  }

  // Always check the current database profile. Do not trust stale custom claims
  // after an account is disabled or its role is changed.
  const profileSnap = await getDb().ref('users/' + decoded.uid).once('value');
  const profile = profileSnap.val();
  if (!profile || profile.active !== true) {
    const e = new Error('ഈ അക്കൗണ്ട് പ്രവർത്തനരഹിതമാണ്. വീണ്ടും അഡ്മിനെ ബന്ധപ്പെടുക.');
    e.status = 403;
    throw e;
  }

  return { ...decoded, currentRole: profile.role, profile };
}

async function verifyAdmin(req) {
  const decoded = await verifyUser(req);
  if (decoded.currentRole !== 'admin') {
    const e = new Error('ഈ പ്രവർത്തനം അഡ്മിന് മാത്രമേ ചെയ്യാനാകൂ.');
    e.status = 403;
    throw e;
  }
  return decoded;
}

module.exports = { admin, getAdminApp, getDb, getAuth, verifyUser, verifyAdmin };
