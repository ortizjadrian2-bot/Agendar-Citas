import crypto from 'crypto';
import { getServerState, scheduleStatePersist } from './stateStore';

// Session signing secret: process.env override or ephemeral in-memory random 256-bit key
const SESSION_SIGNING_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const persistedAuthState = getServerState();
const revokedTokenIds = new Set<string>(Object.keys(persistedAuthState.revokedTokenIds));

interface ClaimedPasscodeRecord {
  salt: string;
  hashHex: string;
  claimedAt: string;
}

// One-time first-run passcode hash when SUPER_ADMIN_PASSCODE is not yet set in server env (persisted)
let claimedPasscode: ClaimedPasscodeRecord | null = persistedAuthState.claimedPasscode;

const DEFAULT_SUPER_ADMIN_EMAIL = 'ortizjadrian2@gmail.com';

export function getAllowedSuperAdminEmail(): string {
  const raw =
    process.env.SUPER_ADMIN_EMAIL?.trim() ||
    process.env.VITE_SUPER_ADMIN_EMAIL?.trim() ||
    DEFAULT_SUPER_ADMIN_EMAIL;
  return raw.toLowerCase();
}

function validateSuperAdminEmail(email?: string): { ok: true } | { ok: false; statusCode: number; error: string } {
  const cleanEmail = (email ?? '').trim().toLowerCase();
  if (!cleanEmail) {
    return { ok: false, statusCode: 400, error: 'Ingresa tu correo autorizado de administrador.' };
  }
  const allowed = getAllowedSuperAdminEmail();
  if (!timingSafeCompareStrings(cleanEmail, allowed)) {
    return { ok: false, statusCode: 403, error: 'Correo no autorizado para el panel de sistema.' };
  }
  return { ok: true };
}

function getEnvMasterPasscode(): string | null {
  const raw = process.env.SUPER_ADMIN_PASSCODE?.trim();
  if (!raw || raw === 'MY_SUPER_ADMIN_PASSCODE') return null;
  return raw;
}

function timingSafeCompareStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function hashPasscodeScrypt(passcode: string, salt: string): string {
  return crypto.scryptSync(passcode, salt, 64).toString('hex');
}

function issueSignedToken(): string {
  const payload = {
    jti: crypto.randomBytes(12).toString('hex'),
    role: 'super_admin',
    iat: Date.now(),
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySystemBearerToken(authHeader?: string): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return false;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return false;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      jti?: string;
      role?: string;
      exp?: number;
    };
    if (parsed.role !== 'super_admin') return false;
    if (typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) return false;
    if (!parsed.jti || revokedTokenIds.has(parsed.jti)) return false;
    return true;
  } catch {
    return false;
  }
}

export function revokeSystemBearerToken(authHeader?: string): void {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return;
  const token = authHeader.slice(7).trim();
  const [encoded] = token.split('.');
  if (!encoded) return;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      jti?: string;
      exp?: number;
    };
    if (parsed.jti) {
      if (revokedTokenIds.size > 500) {
        revokedTokenIds.clear();
        getServerState().revokedTokenIds = {};
      }
      revokedTokenIds.add(parsed.jti);
      getServerState().revokedTokenIds[parsed.jti] =
        typeof parsed.exp === 'number' ? parsed.exp : Date.now() + TOKEN_TTL_MS;
      scheduleStatePersist();
    }
  } catch {
    // Ignore malformed tokens on logout
  }
}

export function getSystemAuthMode(): 'env_configured' | 'claimed' | 'needs_claim' {
  if (getEnvMasterPasscode()) return 'env_configured';
  if (claimedPasscode) return 'claimed';
  return 'needs_claim';
}

export function claimInitialSystemPasscode(
  passcode: string,
  email?: string
): {
  ok: true;
  token: string;
} | {
  ok: false;
  statusCode: number;
  error: string;
} {
  const emailCheck = validateSuperAdminEmail(email);
  if (!emailCheck.ok) return emailCheck;

  if (getEnvMasterPasscode() || claimedPasscode) {
    return {
      ok: false,
      statusCode: 409,
      error: 'La clave maestra ya fue configurada. Inicia sesión con tu clave actual.',
    };
  }
  const clean = passcode.trim();
  if (clean.length < 6 || clean.length > 64) {
    return {
      ok: false,
      statusCode: 400,
      error: 'La clave maestra debe tener entre 6 y 64 caracteres.',
    };
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const hashHex = hashPasscodeScrypt(clean, salt);
  claimedPasscode = {
    salt,
    hashHex,
    claimedAt: new Date().toISOString(),
  };
  getServerState().claimedPasscode = claimedPasscode;
  scheduleStatePersist(true);
  return { ok: true, token: issueSignedToken() };
}

export function authenticateSystemPasscode(
  passcode: string,
  email?: string
): {
  ok: true;
  token: string;
} | {
  ok: false;
  statusCode: number;
  error: string;
} {
  const emailCheck = validateSuperAdminEmail(email);
  if (!emailCheck.ok) return emailCheck;

  const clean = passcode.trim();
  if (!clean) {
    return { ok: false, statusCode: 400, error: 'Ingresa la clave maestra del sistema.' };
  }

  const envPass = getEnvMasterPasscode();
  if (envPass) {
    if (!timingSafeCompareStrings(clean, envPass)) {
      return { ok: false, statusCode: 401, error: 'Clave maestra incorrecta.' };
    }
    return { ok: true, token: issueSignedToken() };
  }

  if (!claimedPasscode) {
    return {
      ok: false,
      statusCode: 409,
      error: 'Aún no se ha configurado la clave maestra inicial.',
    };
  }

  const candidateHex = hashPasscodeScrypt(clean, claimedPasscode.salt);
  const bufA = Buffer.from(candidateHex, 'hex');
  const bufB = Buffer.from(claimedPasscode.hashHex, 'hex');
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return { ok: false, statusCode: 401, error: 'Clave maestra incorrecta.' };
  }
  return { ok: true, token: issueSignedToken() };
}
