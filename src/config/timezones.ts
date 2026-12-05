import { AppLanguage } from '../types';

export interface TimezoneOption {
  iana: string;
  regionEs: string;
  regionPt: string;
}

export interface TimezoneCountryGroup {
  id: string;
  countryCode?: string;
  labelEs: string;
  labelPt: string;
  zones: TimezoneOption[];
}

export const TIMEZONE_GROUPS: TimezoneCountryGroup[] = [
  {
    id: 'US',
    countryCode: '+1',
    labelEs: 'Estados Unidos',
    labelPt: 'Estados Unidos',
    zones: [
      {
        iana: 'America/New_York',
        regionEs: 'Este · Nueva York / Miami / Orlando',
        regionPt: 'Leste · Nova York / Miami / Orlando',
      },
      {
        iana: 'America/Chicago',
        regionEs: 'Centro · Chicago / Dallas / Houston',
        regionPt: 'Central · Chicago / Dallas / Houston',
      },
      {
        iana: 'America/Denver',
        regionEs: 'Montaña · Denver / Salt Lake City',
        regionPt: 'Montanha · Denver / Salt Lake City',
      },
      {
        iana: 'America/Phoenix',
        regionEs: 'Arizona · Phoenix (sin cambio de horario)',
        regionPt: 'Arizona · Phoenix (sem horário de verão)',
      },
      {
        iana: 'America/Los_Angeles',
        regionEs: 'Pacífico · Los Ángeles / San Francisco / Las Vegas',
        regionPt: 'Pacífico · Los Angeles / San Francisco / Las Vegas',
      },
    ],
  },
  {
    id: 'BR',
    countryCode: '+55',
    labelEs: 'Brasil',
    labelPt: 'Brasil',
    zones: [
      {
        iana: 'America/Sao_Paulo',
        regionEs: 'Brasilia · São Paulo / Río / Salvador / Curitiba',
        regionPt: 'Brasília · São Paulo / Rio / Salvador / Curitiba',
      },
      {
        iana: 'America/Manaus',
        regionEs: 'Amazonas · Manaus / Cuiabá / Campo Grande',
        regionPt: 'Amazonas · Manaus / Cuiabá / Campo Grande',
      },
      {
        iana: 'America/Rio_Branco',
        regionEs: 'Acre · Rio Branco',
        regionPt: 'Acre · Rio Branco',
      },
      {
        iana: 'America/Noronha',
        regionEs: 'Fernando de Noronha',
        regionPt: 'Fernando de Noronha',
      },
    ],
  },
  {
    id: 'MX',
    countryCode: '+52',
    labelEs: 'México',
    labelPt: 'México',
    zones: [
      {
        iana: 'America/Mexico_City',
        regionEs: 'Centro · CDMX / Guadalajara / Monterrey',
        regionPt: 'Centro · Cidade do México / Guadalajara / Monterrey',
      },
      {
        iana: 'America/Cancun',
        regionEs: 'Sureste · Cancún / Quintana Roo',
        regionPt: 'Sudeste · Cancún / Quintana Roo',
      },
      {
        iana: 'America/Mazatlan',
        regionEs: 'Pacífico · Mazatlán / Culiacán / La Paz',
        regionPt: 'Pacífico · Mazatlán / Culiacán / La Paz',
      },
      {
        iana: 'America/Tijuana',
        regionEs: 'Noroeste · Tijuana / Mexicali',
        regionPt: 'Noroeste · Tijuana / Mexicali',
      },
    ],
  },
  {
    id: 'CO',
    countryCode: '+57',
    labelEs: 'Colombia',
    labelPt: 'Colômbia',
    zones: [
      {
        iana: 'America/Bogota',
        regionEs: 'Bogotá / Medellín / Cali / Cartagena',
        regionPt: 'Bogotá / Medellín / Cali / Cartagena',
      },
    ],
  },
  {
    id: 'AR',
    countryCode: '+54',
    labelEs: 'Argentina',
    labelPt: 'Argentina',
    zones: [
      {
        iana: 'America/Argentina/Buenos_Aires',
        regionEs: 'Buenos Aires / Córdoba / Rosario / Mendoza',
        regionPt: 'Buenos Aires / Córdoba / Rosário / Mendoza',
      },
    ],
  },
  {
    id: 'CL',
    countryCode: '+56',
    labelEs: 'Chile',
    labelPt: 'Chile',
    zones: [
      {
        iana: 'America/Santiago',
        regionEs: 'Santiago / Valparaíso / Concepción',
        regionPt: 'Santiago / Valparaíso / Concepción',
      },
    ],
  },
  {
    id: 'PE',
    countryCode: '+51',
    labelEs: 'Perú',
    labelPt: 'Peru',
    zones: [
      {
        iana: 'America/Lima',
        regionEs: 'Lima / Arequipa / Cusco',
        regionPt: 'Lima / Arequipa / Cusco',
      },
    ],
  },
  {
    id: 'EC',
    countryCode: '+593',
    labelEs: 'Ecuador',
    labelPt: 'Equador',
    zones: [
      {
        iana: 'America/Guayaquil',
        regionEs: 'Quito / Guayaquil / Cuenca',
        regionPt: 'Quito / Guayaquil / Cuenca',
      },
    ],
  },
  {
    id: 'UY',
    countryCode: '+598',
    labelEs: 'Uruguay',
    labelPt: 'Uruguai',
    zones: [
      {
        iana: 'America/Montevideo',
        regionEs: 'Montevideo / Punta del Este',
        regionPt: 'Montevidéu / Punta del Este',
      },
    ],
  },
  {
    id: 'ES',
    countryCode: '+34',
    labelEs: 'España',
    labelPt: 'Espanha',
    zones: [
      {
        iana: 'Europe/Madrid',
        regionEs: 'Península · Madrid / Barcelona / Valencia',
        regionPt: 'Península · Madri / Barcelona / Valência',
      },
      {
        iana: 'Atlantic/Canary',
        regionEs: 'Islas Canarias · Tenerife / Las Palmas',
        regionPt: 'Ilhas Canárias · Tenerife / Las Palmas',
      },
    ],
  },
  {
    id: 'PT',
    countryCode: '+351',
    labelEs: 'Portugal',
    labelPt: 'Portugal',
    zones: [
      {
        iana: 'Europe/Lisbon',
        regionEs: 'Continente · Lisboa / Porto / Faro',
        regionPt: 'Continente · Lisboa / Porto / Faro',
      },
      {
        iana: 'Atlantic/Azores',
        regionEs: 'Azores · Ponta Delgada',
        regionPt: 'Açores · Ponta Delgada',
      },
    ],
  },
  {
    id: 'OTHER',
    labelEs: 'Otros países (Latam y Canadá)',
    labelPt: 'Outros países (Américas)',
    zones: [
      {
        iana: 'America/Santo_Domingo',
        regionEs: 'República Dominicana · Santo Domingo',
        regionPt: 'República Dominicana · Santo Domingo',
      },
      {
        iana: 'America/Puerto_Rico',
        regionEs: 'Puerto Rico · San Juan',
        regionPt: 'Porto Rico · San Juan',
      },
      {
        iana: 'America/Caracas',
        regionEs: 'Venezuela · Caracas',
        regionPt: 'Venezuela · Caracas',
      },
      {
        iana: 'America/Panama',
        regionEs: 'Panamá · Ciudad de Panamá',
        regionPt: 'Panamá · Cidade do Panamá',
      },
      {
        iana: 'America/Costa_Rica',
        regionEs: 'Costa Rica · San José',
        regionPt: 'Costa Rica · San José',
      },
      {
        iana: 'America/Guatemala',
        regionEs: 'Guatemala · Ciudad de Guatemala',
        regionPt: 'Guatemala · Cidade da Guatemala',
      },
      {
        iana: 'America/El_Salvador',
        regionEs: 'El Salvador · San Salvador',
        regionPt: 'El Salvador · San Salvador',
      },
      {
        iana: 'America/Tegucigalpa',
        regionEs: 'Honduras · Tegucigalpa',
        regionPt: 'Honduras · Tegucigalpa',
      },
      {
        iana: 'America/Asuncion',
        regionEs: 'Paraguay · Asunción',
        regionPt: 'Paraguai · Assunção',
      },
      {
        iana: 'America/La_Paz',
        regionEs: 'Bolivia · La Paz / Santa Cruz',
        regionPt: 'Bolívia · La Paz / Santa Cruz',
      },
      {
        iana: 'America/Toronto',
        regionEs: 'Canadá · Toronto / Montreal (Este)',
        regionPt: 'Canadá · Toronto / Montreal (Leste)',
      },
      {
        iana: 'America/Vancouver',
        regionEs: 'Canadá · Vancouver (Pacífico)',
        regionPt: 'Canadá · Vancouver (Pacífico)',
      },
    ],
  },
];

export const ALL_TIMEZONE_OPTIONS: TimezoneOption[] = TIMEZONE_GROUPS.flatMap((g) => g.zones);

export function getDefaultTimezoneForLanguage(lang: AppLanguage): string {
  return lang === 'pt-BR' ? 'America/Sao_Paulo' : 'America/New_York';
}

export function getDefaultTimezoneForCountryCode(
  countryCode: string,
  lang: AppLanguage = 'es'
): string {
  const matched = TIMEZONE_GROUPS.find((g) => g.countryCode === countryCode);
  if (matched && matched.zones.length > 0) {
    return matched.zones[0].iana;
  }
  return getDefaultTimezoneForLanguage(lang);
}

export function isValidTimezone(timeZone: string): boolean {
  if (!timeZone) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function detectBrowserTimezone(fallbackLang: AppLanguage = 'es'): string {
  try {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (detected && isValidTimezone(detected)) {
      return detected;
    }
  } catch {
    // Fallback below
  }
  return getDefaultTimezoneForLanguage(fallbackLang);
}

export function getTimezoneOffsetLabel(timeZone: string, nowMs = Date.now()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'shortOffset',
    }).formatToParts(new Date(nowMs));
    const tzPart = parts.find((p) => p.type === 'timeZoneName')?.value;
    if (tzPart) {
      return tzPart.replace(/^GMT/, 'UTC');
    }
  } catch {
    // Fallback below
  }
  return 'UTC';
}

export function getTimezoneCurrentTimeLabel(
  timeZone: string,
  lang: AppLanguage = 'es',
  nowMs = Date.now()
): string {
  try {
    const locale = lang === 'pt-BR' ? 'pt-BR' : 'en-US';
    return new Intl.DateTimeFormat(locale, {
      timeZone,
      hour: 'numeric',
      minute: '2-digit',
      hour12: lang !== 'pt-BR',
    }).format(new Date(nowMs));
  } catch {
    return '';
  }
}

export function getTimezoneOptionLabel(
  timeZone: string,
  lang: AppLanguage = 'es'
): { country: string; region: string; shortLabel: string } {
  for (const group of TIMEZONE_GROUPS) {
    const found = group.zones.find((z) => z.iana === timeZone);
    if (found) {
      const country = lang === 'pt-BR' ? group.labelPt : group.labelEs;
      const region = lang === 'pt-BR' ? found.regionPt : found.regionEs;
      const primaryCity = region.includes('·')
        ? region.split('·')[1].split('/')[0].trim()
        : region.split('/')[0].trim();
      return {
        country,
        region,
        shortLabel: `${primaryCity} (${getTimezoneOffsetLabel(timeZone)})`,
      };
    }
  }

  const cityFallback = timeZone.split('/').pop()?.replace(/_/g, ' ') || timeZone;
  return {
    country: cityFallback,
    region: timeZone.replace(/_/g, ' '),
    shortLabel: `${cityFallback} (${getTimezoneOffsetLabel(timeZone)})`,
  };
}

/**
 * Returns the current calendar date (YYYY-MM-DD) and total minutes since midnight
 * in the specified IANA timezone.
 */
export function getNowInTimezone(
  timeZone?: string,
  nowMs = Date.now()
): { dateISO: string; minutes: number } {
  const date = new Date(nowMs);
  if (timeZone && isValidTimezone(timeZone)) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(date);

      const getPart = (type: Intl.DateTimeFormatPartTypes) =>
        parts.find((p) => p.type === type)?.value ?? '';

      const year = getPart('year');
      const month = getPart('month');
      const day = getPart('day');
      const hourNum = Number(getPart('hour')) % 24;
      const minuteNum = Number(getPart('minute')) || 0;

      if (year && month && day) {
        return {
          dateISO: `${year}-${month}-${day}`,
          minutes: hourNum * 60 + minuteNum,
        };
      }
    } catch {
      // Fallback to local clock
    }
  }

  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return {
    dateISO: `${y}-${m}-${d}`,
    minutes: date.getHours() * 60 + date.getMinutes(),
  };
}
