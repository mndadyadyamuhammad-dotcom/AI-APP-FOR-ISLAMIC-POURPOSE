import { config } from '../config.js';
import { store } from '../store/index.js';
import { hashPassword, verifyPasswordHash } from '../auth/passwords.js';
import { getSupabaseAdmin, getSupabaseAuthClient } from './supabase.js';
import { HttpError } from '../lib/http.js';

/**
 * Account operations. With Supabase configured, credentials and password
 * recovery live in Supabase Auth; otherwise they are handled locally with
 * scrypt hashing so development and single-instance deployments still work.
 */

function alreadyExists(message) {
  return /already|registered|exists/i.test(message || '');
}

export async function registerUser({ email, password, name }) {
  const normalized = email.toLowerCase();
  const existing = await store.getProfileByEmail(normalized);
  if (existing) {
    throw new HttpError(409, 'An account with this email already exists.', 'email_taken');
  }

  if (config.supabase.enabled) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin.auth.admin.createUser({
      email: normalized,
      password,
      email_confirm: true,
      user_metadata: { name: name || '' },
    });
    if (error || !data?.user) {
      const message = error?.message || 'Could not create the account.';
      throw new HttpError(
        alreadyExists(message) ? 409 : 502,
        alreadyExists(message) ? 'An account with this email already exists.' : message,
        'registration_failed',
      );
    }
    try {
      return await store.createProfile({ id: data.user.id, email: normalized, name: name || '' });
    } catch (error) {
      await admin.auth.admin.deleteUser(data.user.id).catch(() => undefined);
      throw error;
    }
  }

  return store.createProfile({
    email: normalized,
    name: name || '',
    passwordHash: hashPassword(password),
  });
}

export async function loginUser({ email, password }) {
  const normalized = email.toLowerCase();
  const profile = await store.getProfileByEmail(normalized);
  if (!profile) {
    throw new HttpError(401, 'Email or password is incorrect.', 'invalid_credentials');
  }

  if (config.supabase.enabled) {
    const client = getSupabaseAuthClient();
    const { error } = await client.auth.signInWithPassword({ email: normalized, password });
    if (error) {
      throw new HttpError(401, 'Email or password is incorrect.', 'invalid_credentials');
    }
    return profile;
  }

  const hash = await store.getPasswordHash(profile.id);
  if (!verifyPasswordHash(password, hash)) {
    throw new HttpError(401, 'Email or password is incorrect.', 'invalid_credentials');
  }
  return profile;
}

export async function verifyUserPassword(profile, password) {
  if (typeof password !== 'string' || password.length === 0) {
    throw new HttpError(400, 'Enter your password to confirm this action.', 'password_required');
  }

  if (config.supabase.enabled) {
    const client = getSupabaseAuthClient();
    const { error } = await client.auth.signInWithPassword({ email: profile.email, password });
    if (error) throw new HttpError(401, 'That password is not correct.', 'invalid_password');
    return true;
  }

  const hash = await store.getPasswordHash(profile.id);
  if (!verifyPasswordHash(password, hash)) {
    throw new HttpError(401, 'That password is not correct.', 'invalid_password');
  }
  return true;
}

export async function changePassword({ user, currentPassword, newPassword }) {
  await verifyUserPassword(user, currentPassword);

  if (config.supabase.enabled) {
    const admin = getSupabaseAdmin();
    const { error } = await admin.auth.admin.updateUserById(user.id, { password: newPassword });
    if (error) throw new HttpError(502, `Could not update the password: ${error.message}`, 'password_update_failed');
    return true;
  }

  await store.updateProfile(user.id, { passwordHash: hashPassword(newPassword) });
  return true;
}

export async function deleteAccount({ user, password }) {
  await verifyUserPassword(user, password);

  if (config.supabase.enabled) {
    await store.deleteProfile(user.id);
    const admin = getSupabaseAdmin();
    const { error } = await admin.auth.admin.deleteUser(user.id);
    if (error) throw new HttpError(502, `Could not delete the account: ${error.message}`, 'delete_failed');
    return true;
  }

  return store.deleteProfile(user.id);
}

export async function requestPasswordReset({ email, origin }) {
  if (!config.supabase.enabled) {
    throw new HttpError(
      501,
      'Email password recovery requires Supabase Auth, which is not connected to this deployment. You can still change your password while signed in, or ask the server administrator to reset it.',
      'recovery_unavailable',
    );
  }

  const client = getSupabaseAuthClient();
  const { error } = await client.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/reset-password`,
  });
  if (error) {
    throw new HttpError(502, `Could not send the reset email: ${error.message}`, 'recovery_failed');
  }

  return {
    ok: true,
    message:
      'If an account exists for that email, a password reset link has been sent. Check your inbox and spam folder.',
  };
}

export async function completePasswordReset({ accessToken, password }) {
  if (!config.supabase.enabled) {
    throw new HttpError(501, 'Password recovery requires Supabase Auth to be configured.', 'recovery_unavailable');
  }

  const admin = getSupabaseAdmin();
  const { data, error } = await admin.auth.getUser(accessToken);
  if (error || !data?.user) {
    throw new HttpError(400, 'This reset link is invalid or has expired. Request a new one.', 'invalid_reset_token');
  }

  const { error: updateError } = await admin.auth.admin.updateUserById(data.user.id, { password });
  if (updateError) {
    throw new HttpError(502, `Could not update the password: ${updateError.message}`, 'password_update_failed');
  }

  return true;
}
