import 'server-only';
import crypto from 'crypto';
import type { IUser } from '@/models/User';
import { getAppUrl, sendEmail } from '@/lib/email';
import { emailChangeEmail, passwordChangedEmail, passwordResetEmail, verificationEmail, welcomeEmail } from '@/lib/email-templates';

/** Bump when the terms change materially; stored on the user at registration. */
export const TERMS_VERSION = '2026-10-30';
/** Bump when the privacy policy changes materially; recorded with the consent at registration (lib/consent.ts). */
export const PRIVACY_POLICY_VERSION = '2026-10-30';
export const MIN_PASSWORD_LENGTH = 6;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Device identifiers we accept: Android ANDROID_ID (hex), iOS
// identifierForVendor (UUID) and the SPA's web fallback (crypto.randomUUID).
const DEVICE_ID_PATTERN = /^[A-Za-z0-9._-]{8,128}$/;

export function isDeviceId(value: unknown): value is string {
  return typeof value === 'string' && DEVICE_ID_PATTERN.test(value);
}

/** The placeholder address of a guest account. */
export const guestEmail = (deviceId: string) => `guest-${deviceId.toLowerCase()}@guest.local`;

/** A password nobody knows: satisfies the schema and keeps password login impossible. */
export const unknownPassword = () => crypto.randomBytes(32).toString('hex');

const VERIFICATION_TTL_HOURS = 24;
const RESET_TTL_MINUTES = 60;
const RESEND_COOLDOWN_MS = 60_000;

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function createToken() {
  const token = crypto.randomBytes(32).toString('hex');
  return { token, hash: hashToken(token) };
}

export function isInCooldown(sentAt?: Date): boolean {
  return Boolean(sentAt) && Date.now() - sentAt!.getTime() < RESEND_COOLDOWN_MS;
}

/** Saves the user (also inserts a new one) and sends the activation link. */
export async function issueEmailVerification(user: IUser): Promise<boolean> {
  const { token, hash } = createToken();
  user.emailVerified = false;
  user.emailVerificationTokenHash = hash;
  user.emailVerificationExpires = new Date(Date.now() + VERIFICATION_TTL_HOURS * 60 * 60 * 1000);
  user.emailVerificationSentAt = new Date();
  await user.save();

  return sendEmail(
    verificationEmail({
      to: user.email,
      name: user.name,
      url: `${getAppUrl()}/verify-email?token=${token}`,
      expiresInHours: VERIFICATION_TTL_HOURS,
    })
  );
}

/**
 * Activates the account. A guest that registered stays a guest (keeping its
 * device binding) until this point, so the device never loses access while
 * the e-mail is unconfirmed.
 */
export function markEmailVerified(user: IUser) {
  user.emailVerified = true;
  user.emailVerifiedAt = new Date();
  user.emailVerificationTokenHash = undefined;
  user.emailVerificationExpires = undefined;
  if (user.isGuest) {
    user.isGuest = false;
    user.guestDeviceId = undefined;
  }
}

/**
 * Takes an address back from a guest who typed it in but never confirmed it.
 * The guest account stays with its device, exactly as before the attempt.
 */
export function releaseUnconfirmedEmail(guest: IUser) {
  guest.email = guestEmail(guest.guestDeviceId ?? guest._id.toString());
  guest.password = unknownPassword();
  guest.emailVerified = undefined;
  guest.emailVerificationTokenHash = undefined;
  guest.emailVerificationExpires = undefined;
  guest.emailVerificationSentAt = undefined;
}

/**
 * Parks the requested address on the account and mails a confirmation link to
 * it. The login address stays as it was until the link is opened.
 */
export async function issueEmailChange(user: IUser, newEmail: string): Promise<boolean> {
  const { token, hash } = createToken();
  user.pendingEmail = newEmail;
  user.pendingEmailTokenHash = hash;
  user.pendingEmailExpires = new Date(Date.now() + VERIFICATION_TTL_HOURS * 60 * 60 * 1000);
  user.pendingEmailSentAt = new Date();
  await user.save();

  return sendEmail(
    emailChangeEmail({
      to: newEmail,
      name: user.name,
      url: `${getAppUrl()}/confirm-email-change?token=${token}`,
      expiresInHours: VERIFICATION_TTL_HOURS,
    })
  );
}

export function clearPendingEmail(user: IUser) {
  user.pendingEmail = undefined;
  user.pendingEmailTokenHash = undefined;
  user.pendingEmailExpires = undefined;
  user.pendingEmailSentAt = undefined;
}

export async function sendWelcomeEmail(user: IUser): Promise<boolean> {
  return sendEmail(welcomeEmail({ to: user.email, name: user.name, loginUrl: `${getAppUrl()}/login` }));
}

export async function issuePasswordReset(user: IUser): Promise<boolean> {
  const { token, hash } = createToken();
  user.passwordResetTokenHash = hash;
  user.passwordResetExpires = new Date(Date.now() + RESET_TTL_MINUTES * 60 * 1000);
  user.passwordResetSentAt = new Date();
  await user.save();

  return sendEmail(
    passwordResetEmail({
      to: user.email,
      name: user.name,
      url: `${getAppUrl()}/reset-password?token=${token}`,
      expiresInMinutes: RESET_TTL_MINUTES,
    })
  );
}

export async function sendPasswordChangedEmail(user: IUser): Promise<boolean> {
  return sendEmail(passwordChangedEmail({ to: user.email, name: user.name, resetUrl: `${getAppUrl()}/forgot-password` }));
}

/** Guest placeholders (`guest-…@guest.local`) have no real inbox to write to. */
export function hasRealInbox(user: IUser): boolean {
  return !user.isGuest || user.emailVerified === false;
}
