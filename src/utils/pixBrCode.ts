/**
 * Banco Central do Brasil — BR Code (EMVCo MPM) Static Pix Payload Generator.
 * Produces 100% bank-compatible "Pix Copia e Cola" strings and scannable QR payloads
 * with CRC16-CCITT (polynomial 0x1021, initial value 0xFFFF).
 */

function stripDiacritics(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 .\-/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatTlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${id}${len}${value}`;
}

function computeCrc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i += 1) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function normalizePixKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (!trimmed) return '';

  // Email key
  if (trimmed.includes('@')) {
    return trimmed.toLowerCase().replace(/\s+/g, '');
  }

  // Random EVP UUID key (36 chars with hyphens)
  if (/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }

  // Phone key with explicit + prefix
  if (trimmed.startsWith('+')) {
    return `+${trimmed.replace(/[^\d]/g, '')}`;
  }

  const digits = trimmed.replace(/\D/g, '');
  // Formatted CPF (000.000.000-00) or CNPJ (00.000.000/0000-00)
  if (
    (/^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(trimmed) && digits.length === 11) ||
    (/^\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}$/.test(trimmed) && digits.length === 14)
  ) {
    return digits;
  }

  // Formatted Brazilian phone (e.g. (11) 99999-9999 or 11 99999-9999)
  if (/[()\-\s]/.test(trimmed) && (digits.length === 10 || digits.length === 11)) {
    return `+55${digits}`;
  }

  // Raw 14-digit CNPJ or 11-digit CPF
  if (digits.length === 14 || digits.length === 11) {
    return digits;
  }

  return trimmed;
}

export function detectPixKeyTypeLabel(rawKey: string): string | null {
  const normalized = normalizePixKey(rawKey);
  if (!normalized) return null;
  if (normalized.includes('@')) return 'Chave E-mail';
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(normalized)) {
    return 'Chave Aleatória (EVP)';
  }
  if (normalized.startsWith('+')) return 'Chave Telefone';
  if (/^\d{14}$/.test(normalized)) return 'Chave CNPJ';
  if (/^\d{11}$/.test(normalized)) return 'Chave CPF';
  return 'Chave Pix';
}

export interface PixBrCodeInput {
  pixKey: string;
  merchantName: string;
  merchantCity?: string;
  amount: number;
  txid?: string;
  description?: string;
}

/**
 * Generates an EMVCo Pix BR Code payload ready for QR rendering and "Pix Copia e Cola".
 * Returns null if no valid Pix key or positive amount is provided.
 */
export function buildPixBrCode(input: PixBrCodeInput): string | null {
  const key = normalizePixKey(input.pixKey);
  if (!key || key.length < 4 || key.length > 77) return null;
  if (!Number.isFinite(input.amount) || input.amount <= 0) return null;

  const merchantName = (stripDiacritics(input.merchantName).toUpperCase() || 'TURNO SERVICOS').slice(
    0,
    25
  );
  const merchantCity = (stripDiacritics(input.merchantCity || 'SAO PAULO').toUpperCase() || 'SAO PAULO').slice(
    0,
    15
  );
  const cleanTxid = (input.txid || '***')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(0, 25);
  const txid = cleanTxid.length > 0 ? cleanTxid : '***';

  // ID 26: Merchant Account Information (GUI + Key + optional short description)
  const guiField = formatTlv('00', 'br.gov.bcb.pix');
  const keyField = formatTlv('01', key);
  const cleanDesc = input.description
    ? stripDiacritics(input.description).slice(0, Math.max(0, 72 - key.length - 18))
    : '';
  const descField = cleanDesc ? formatTlv('02', cleanDesc) : '';
  const merchantAccountInfo = formatTlv('26', `${guiField}${keyField}${descField}`);

  const amountStr = input.amount.toFixed(2);
  const additionalData = formatTlv('62', formatTlv('05', txid));

  const payloadWithoutCrc = [
    formatTlv('00', '01'), // Payload Format Indicator
    merchantAccountInfo,
    formatTlv('52', '0000'), // Merchant Category Code
    formatTlv('53', '986'), // Currency: BRL (ISO 4217 = 986)
    formatTlv('54', amountStr), // Exact Transaction Amount
    formatTlv('58', 'BR'), // Country Code
    formatTlv('59', merchantName),
    formatTlv('60', merchantCity),
    additionalData,
    '6304', // CRC16 header
  ].join('');

  const crc = computeCrc16Ccitt(payloadWithoutCrc);
  return `${payloadWithoutCrc}${crc}`;
}
