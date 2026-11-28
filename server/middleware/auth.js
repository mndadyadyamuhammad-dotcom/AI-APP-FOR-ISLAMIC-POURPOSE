import { readSession, clearSessionCookie } from '../auth/session.js';
import { store } from '../store/index.js';

/** Loads the signed-in user onto req.user when a valid session cookie exists. */
export async function attachUser(req, res, next) {
  const session = readSession(req);
  if (!session) return next();

  const profile = await store.getProfile(session.sub);
  if (!profile) {
    clearSessionCookie(res);
    return next();
  }

  req.user = profile;
  return next();
}

export function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      error: 'unauthenticated',
      message: 'Please sign in to continue.',
    });
  }
  return next();
}
