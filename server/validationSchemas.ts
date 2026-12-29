import type { Response } from 'express';
import { z } from 'zod';

export const businessNicheSchema = z.enum([
  'barberia',
  'salon_unas',
  'estetica_pestanas',
  'salon_belleza',
  'spa_estetica',
  'clinica_salud',
  'fitness_entrenamiento',
  'tatuajes_arte',
]);

export const appLanguageSchema = z.enum(['es', 'pt-BR']);

export const landingTemplateSchema = z.enum([
  'basic',
  'editorial',
  'modern',
  'minimal',
  'bento',
  'luxe',
]);

export const prospectStatusSchema = z.enum([
  'new',
  'contacted',
  'negotiating',
  'closed',
  'discarded',
]);

export const systemAuthPasscodeSchema = z.object({
  email: z.string().trim().email('Ingresa un correo electrónico válido.').max(160),
  passcode: z.string().trim().min(4, 'El código debe tener al menos 4 caracteres.').max(128),
});

export const prospectRadarRequestSchema = z.object({
  city: z.string().trim().min(2, 'Informa una ciudad válida (ej. Sorocaba, SP).').max(120),
  niche: businessNicheSchema.default('barberia'),
  language: appLanguageSchema.default('pt-BR'),
  onlyWithoutWebsite: z.boolean().default(true),
  limit: z.number().int().min(5).max(40).default(25),
});

export const prospectCreateRequestSchema = z.object({
  id: z.string().trim().max(80).optional(),
  externalId: z.string().trim().max(180).optional(),
  name: z.string().trim().min(2, 'El nombre del negocio es obligatorio.').max(140),
  city: z.string().trim().min(2, 'La ciudad es obligatoria.').max(120),
  address: z.string().trim().max(260).optional(),
  phone: z.string().trim().max(40).optional(),
  niche: businessNicheSchema.default('barberia'),
  language: appLanguageSchema.default('pt-BR'),
  hasWebsite: z.boolean().default(false),
  websiteUrl: z.string().trim().max(300).optional(),
  googleMapsUrl: z.string().trim().max(400).optional(),
  rating: z.number().min(0).max(5).optional(),
  reviewCount: z.number().int().min(0).optional(),
  openingHoursText: z.string().trim().max(500).optional(),
  parsedHours: z
    .array(
      z.object({
        key: z.enum(['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom']),
        jsDay: z.number().int().min(0).max(6),
        enabled: z.boolean(),
        open: z.string().max(10),
        close: z.string().max(10),
      })
    )
    .max(7)
    .optional(),
  instagramHandle: z.string().trim().max(60).optional(),
  photoUrl: z.string().trim().max(600).optional(),
  galleryPhotos: z.array(z.string().trim().max(600)).max(5).optional(),
  description: z.string().trim().max(400).optional(),
  extractedServices: z.array(z.string().trim().max(80)).max(8).optional(),
  phoneType: z.enum(['mobile', 'landline', 'unknown']).optional(),
  isMobileWhatsapp: z.boolean().optional(),
  websiteAudit: z
    .object({
      status: z.enum(['none', 'linktree_only', 'broken', 'no_ssl', 'no_booking', 'has_booking']),
      label: z.string().max(120),
    })
    .optional(),
  brandAccentColor: z.string().trim().max(20).optional(),
  opportunityScore: z.number().min(0).max(100).optional(),
  source: z.enum(['osm', 'google_places', 'gosom', 'manual']).default('manual'),
  notes: z.string().trim().max(600).optional(),
});

export const prospectPatchRequestSchema = z.object({
  status: prospectStatusSchema.optional(),
  phone: z.string().trim().max(40).optional(),
  notes: z.string().trim().max(600).optional(),
  language: appLanguageSchema.optional(),
  markContacted: z.boolean().optional(),
});

export const prospectCreateDemoSchema = z.object({
  language: appLanguageSchema.optional(),
  templateStyle: landingTemplateSchema.optional(),
  regenerate: z.boolean().optional(),
});

export const prospectSettingsSchema = z.object({
  salesWhatsapp: z.string().trim().max(30).default(''),
});

export const pushSubscribeSchema = z.object({
  businessId: z.string().trim().min(1, 'businessId requerido.').max(120),
  subscription: z.object({
    endpoint: z.string().url('Endpoint de suscripción push inválido.').max(1000),
    keys: z.object({
      p256dh: z.string().trim().min(10, 'Clave p256dh inválida.').max(300),
      auth: z.string().trim().min(6, 'Clave auth inválida.').max(300),
    }),
  }),
});

export const pushUnsubscribeSchema = z.object({
  businessId: z.string().trim().min(1).max(120),
  endpoint: z.string().url().max(1000),
});

export const pushTestSchema = z.object({
  businessId: z.string().trim().min(1, 'businessId requerido.').max(120),
  title: z.string().trim().max(120).optional(),
  body: z.string().trim().max(260).optional(),
});

/**
 * Parses an untrusted request body against a Zod schema.
 * On failure, sends a clean HTTP 400 JSON error with field details and returns null.
 */
export function parseBodyOr400<T>(
  schema: z.ZodType<T>,
  rawBody: unknown,
  res: Response
): T | null {
  const parsed = schema.safeParse(rawBody ?? {});
  if (parsed.success) {
    return parsed.data;
  }
  const firstIssue = parsed.error.issues[0];
  res.status(400).json({
    error: firstIssue?.message || 'Datos de entrada inválidos.',
    code: 'VALIDATION_ERROR',
    issues: parsed.error.issues.map((i) => ({
      path: i.path.join('.'),
      message: i.message,
    })),
  });
  return null;
}
