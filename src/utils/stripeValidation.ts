const STRIPE_CONNECT_ID_PATTERN = /^acct_[a-zA-Z0-9]{8,32}$/;

/**
 * Strictly validates an owner-supplied public Stripe Payment Link URL.
 * Only permits HTTPS URLs hosted on Stripe's official `buy.stripe.com` domain.
 */
export function parseValidStripePaymentLink(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.hostname !== 'buy.stripe.com') return null;
    if (!parsed.pathname || parsed.pathname === '/') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Strictly validates a public Stripe Connect Account ID (`acct_...`).
 * Never accepts secret keys (`sk_...`) or publishable keys (`pk_...`).
 */
export function parseValidStripeConnectAccountId(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!STRIPE_CONNECT_ID_PATTERN.test(trimmed)) return null;
  return trimmed;
}
