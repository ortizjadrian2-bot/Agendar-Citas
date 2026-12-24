import sharp from 'sharp';
import { createWorker } from 'tesseract.js';
import { logger } from './logger';

export interface LocalOcrAuditInput {
  expectedAmount: number;
  currencySymbol: string;
  businessName: string;
  accountHolder?: string;
  accountIdentifier?: string;
  bankName?: string;
  language: 'es' | 'pt-BR';
}

export interface LocalOcrAuditResult {
  isPaymentReceipt: boolean;
  paymentCompleted: boolean;
  amountMatches: boolean;
  recipientMatches: boolean;
  confidence: number;
  detectedAmount: number | null;
  detectedCurrency: string | null;
  detectedBankOrApp: string | null;
  detectedRecipient: string | null;
  detectedReference: string | null;
  pixEndToEndId: string | null;
  detectedDateText: string | null;
  verdict: 'verified' | 'needs_review' | 'rejected';
  reason: string;
  redFlags: string[];
}

const KNOWN_BANKS = [
  'Nubank',
  'Itaú',
  'Itau',
  'Bradesco',
  'Banco Inter',
  'Inter',
  'Santander',
  'Caixa',
  'Banco do Brasil',
  'Mercado Pago',
  'PicPay',
  'C6 Bank',
  'PagBank',
  'Sicredi',
  'Sicoob',
  'BBVA',
  'Banamex',
  'Zelle',
  'Nequi',
  'Bancolombia',
  'Yape',
  'Plin',
  'PayPal',
];

function normalizeForMatch(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function parseLocalizedNumber(raw: string): number | null {
  const cleaned = raw.replace(/[^\d.,]/g, '').trim();
  if (!cleaned) return null;
  // Brazilian/Spanish format: 1.250,50 or 45,00
  if (/^\d{1,3}(\.\d{3})*,\d{2}$/.test(cleaned) || /^\d+,\d{2}$/.test(cleaned)) {
    const val = Number(cleaned.replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(val) ? val : null;
  }
  // US/MX format: 1,250.50 or 45.00
  if (/^\d{1,3}(,\d{3})*\.\d{2}$/.test(cleaned) || /^\d+\.\d{2}$/.test(cleaned)) {
    const val = Number(cleaned.replace(/,/g, ''));
    return Number.isFinite(val) ? val : null;
  }
  const fallback = Number(cleaned.replace(',', '.'));
  return Number.isFinite(fallback) ? fallback : null;
}

/**
 * Pure deterministic parser over OCR text extracted from a Pix / transfer receipt.
 * Runs locally with zero external API calls.
 */
export function parseReceiptTextWithHeuristics(
  rawText: string,
  input: LocalOcrAuditInput
): LocalOcrAuditResult {
  const isPt = input.language === 'pt-BR';
  const text = rawText.replace(/\s+/g, ' ').trim();
  const norm = normalizeForMatch(text);
  const redFlags: string[] = [];

  // 1. Detect bank/app
  const detectedBankOrApp =
    KNOWN_BANKS.find((bank) => norm.includes(normalizeForMatch(bank))) ?? null;

  // 2. Detect Pix End-to-End ID (starts with E followed by 24-36 alphanumeric chars)
  const e2eMatch = text.match(/\bE[0-9A-Za-z]{24,36}\b/);
  const pixEndToEndId = e2eMatch ? e2eMatch[0] : null;

  // 3. Detect date text
  const dateMatch = text.match(/\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/);
  const detectedDateText = dateMatch ? dateMatch[0] : null;

  // 4. Detect receipt & completion signals
  const hasReceiptKeywords =
    /\b(comprovante|comprobante|pix|transferencia|pagamento|pago|recibo|transacao|transaccion|valor|monto)\b/.test(
      norm
    ) ||
    Boolean(detectedBankOrApp) ||
    Boolean(pixEndToEndId);

  const hasScheduledOrFailed =
    /\b(agendado|agendamento|programado|pendente|pendiente|cancelado|falhou|fallido|rechazado|recusado|em analise)\b/.test(
      norm
    );

  if (hasScheduledOrFailed) {
    redFlags.push(
      isPt
        ? 'OCR local detectou indício de pagamento agendado, pendente ou cancelado.'
        : 'OCR local detectó indicio de pago programado, pendiente o cancelado.'
    );
  }

  const hasCompletedKeywords =
    !hasScheduledOrFailed &&
    /\b(enviado|enviada|realizado|realizada|concluido|concluida|aprovado|aprovada|efetuado|efetuada|exitoso|exitosa|completado|completada|pago com sucesso|transferencia realizada)\b/.test(
      norm
    );

  // 5. Extract monetary amounts
  const amountMatchesRaw = Array.from(
    text.matchAll(/(?:R\$|\$|BRL|USD|MXN)?\s*(\d{1,3}(?:[.,]\d{3})*[.,]\d{2})\b/gi)
  )
    .map((m) => parseLocalizedNumber(m[1]))
    .filter((n): n is number => n !== null && n > 0 && n < 1_000_000);

  const minAcceptable = input.expectedAmount * 0.98;
  const matchingAmount =
    amountMatchesRaw.find((n) => n >= minAcceptable && n <= input.expectedAmount * 1.5) ??
    amountMatchesRaw[0] ??
    null;

  const amountMatches = matchingAmount !== null && matchingAmount >= minAcceptable;

  // 6. Recipient / business consistency
  const expectedNames = [input.accountHolder, input.businessName]
    .filter((s): s is string => Boolean(s && s.trim().length >= 3))
    .map((s) => normalizeForMatch(s));

  const recipientMatches =
    expectedNames.length === 0 ||
    expectedNames.some((expected) => {
      const tokens = expected.split(' ').filter((w) => w.length >= 3);
      return tokens.some((tk) => norm.includes(tk));
    });

  // 7. Compute conservative local OCR score & verdict
  let confidence = 25;
  if (hasReceiptKeywords) confidence += 20;
  if (hasCompletedKeywords) confidence += 20;
  if (amountMatches) confidence += 20;
  if (pixEndToEndId) confidence += 10;
  if (recipientMatches) confidence += 5;
  if (hasScheduledOrFailed) confidence = Math.min(confidence, 35);
  confidence = Math.min(92, Math.max(0, confidence));

  let verdict: 'verified' | 'needs_review' | 'rejected' = 'needs_review';
  let reason: string;

  if (!hasReceiptKeywords || hasScheduledOrFailed) {
    verdict = 'rejected';
    reason = hasScheduledOrFailed
      ? isPt
        ? 'O comprovante parece agendado, pendente ou cancelado (verificação local OCR).'
        : 'El comprobante parece programado, pendiente o cancelado (verificación local OCR).'
      : isPt
        ? 'Não foi possível identificar um comprovante bancário/Pix válido na imagem (OCR local).'
        : 'No se pudo identificar un comprobante bancario/Pix válido en la imagen (OCR local).';
  } else if (hasCompletedKeywords && amountMatches && confidence >= 80 && recipientMatches) {
    verdict = 'verified';
    reason = isPt
      ? `Comprovante validado via respaldo OCR local (${input.currencySymbol}${matchingAmount?.toFixed(2)}).`
      : `Comprobante validado vía respaldo OCR local (${input.currencySymbol}${matchingAmount?.toFixed(2)}).`;
  } else {
    verdict = 'needs_review';
    reason = isPt
      ? 'Comprovante lido pelo respaldo OCR local — enviado para confirmação rápida em 1 toque no painel.'
      : 'Comprobante leído por el respaldo OCR local — enviado para confirmación rápida en 1 toque en el panel.';
  }

  return {
    isPaymentReceipt: hasReceiptKeywords,
    paymentCompleted: hasCompletedKeywords,
    amountMatches,
    recipientMatches,
    confidence,
    detectedAmount: matchingAmount,
    detectedCurrency: isPt ? 'BRL' : 'USD',
    detectedBankOrApp,
    detectedRecipient: recipientMatches ? input.accountHolder || input.businessName : null,
    detectedReference: pixEndToEndId,
    pixEndToEndId,
    detectedDateText,
    verdict,
    reason,
    redFlags,
  };
}

let ocrQueue: Promise<unknown> = Promise.resolve();

function enqueueOcrTask<T>(fn: () => Promise<T>): Promise<T> {
  const next = ocrQueue.then(fn, fn);
  ocrQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

/**
 * Runs local Tesseract.js OCR (Apache 2.0) on a receipt image as a zero-API-cost fallback
 * when all cloud Vision AI providers are unavailable or rate-limited.
 */
export async function auditReceiptWithTesseractOcr(
  base64Image: string,
  input: LocalOcrAuditInput
): Promise<LocalOcrAuditResult> {
  return enqueueOcrTask(async () => {
    const rawBuf = Buffer.from(base64Image, 'base64');
    // Preprocess with Sharp (grayscale + normalize + sharpen) for much cleaner OCR on mobile screenshots
    const cleanPng = await sharp(rawBuf)
      .rotate()
      .resize(1200, 1800, { fit: 'inside', withoutEnlargement: true })
      .grayscale()
      .normalize()
      .sharpen()
      .png()
      .toBuffer();

    const langCode = input.language === 'pt-BR' ? 'por' : 'spa';
    const worker = await createWorker(langCode, 1, {
      logger: () => undefined,
    });
    try {
      const { data } = await worker.recognize(cleanPng);
      const extractedText = data?.text ?? '';
      logger.info(
        { chars: extractedText.length, langCode },
        'Tesseract.js local OCR fallback extracted receipt text'
      );
      return parseReceiptTextWithHeuristics(extractedText, input);
    } finally {
      await worker.terminate();
    }
  });
}
