import { Globe } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AppLanguage } from '../types';

export interface LanguageSwitcherProps {
  /**
   * Visual variant:
   * - 'niche': adapts automatically to light/dark niche CSS variables (booking, business landing, magic pass)
   * - 'dark': dark glass style for AdminPanel, ProfessionalPanel, SystemAdmin
   * - 'compact': smaller pill for tight headers
   */
  variant?: 'niche' | 'dark' | 'compact';
  className?: string;
}

const OPTIONS: { id: AppLanguage; short: string; label: string }[] = [
  { id: 'es', short: 'ES', label: 'Español' },
  { id: 'pt-BR', short: 'PT', label: 'Português (Brasil)' },
];

export function LanguageSwitcher({
  variant = 'dark',
  className = '',
}: LanguageSwitcherProps) {
  const { language, setLanguage } = useApp();

  const isNiche = variant === 'niche';
  const isCompact = variant === 'compact';

  const containerClass = isNiche
    ? 'inline-flex items-center gap-1 rounded-full border border-[var(--niche-border-strong)] bg-[var(--niche-surface)]/95 p-0.5 shadow-sm'
    : 'inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#121418] p-0.5';

  const activeBtnClass = isNiche
    ? 'bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] shadow-xs'
    : 'bg-[#C9A25B] text-[#0B0C0E] shadow-xs';

  const inactiveBtnClass = isNiche
    ? 'text-[var(--niche-text-muted)] hover:text-[var(--niche-text)]'
    : 'text-zinc-400 hover:text-white';

  return (
    <div
      role="group"
      aria-label={language === 'pt-BR' ? 'Selecionar idioma' : 'Seleccionar idioma'}
      className={`${containerClass} ${className}`}
    >
      <Globe
        className={`${isCompact ? 'h-3 w-3 ml-1.5 mr-0.5' : 'h-3.5 w-3.5 ml-2 mr-0.5'} shrink-0 ${
          isNiche ? 'text-[var(--niche-text-muted)]' : 'text-zinc-400'
        }`}
        aria-hidden="true"
      />
      {OPTIONS.map((opt, idx) => {
        const active = language === opt.id;
        return (
          <span key={opt.id} className="inline-flex items-center">
            {idx > 0 && (
              <span
                aria-hidden="true"
                className={`mx-0.5 h-3 w-px ${
                  isNiche ? 'bg-[var(--niche-border-strong)]' : 'bg-white/15'
                }`}
              />
            )}
            <button
              type="button"
              onClick={() => setLanguage(opt.id)}
              aria-pressed={active}
              aria-label={opt.label}
              title={opt.label}
              className={`${
                isCompact
                  ? 'min-h-[28px] px-2 text-[11px]'
                  : 'min-h-[32px] px-2.5 text-xs'
              } ${
                isNiche ? 'rounded-full' : 'rounded-lg'
              } font-semibold tracking-wide transition-colors cursor-pointer ${
                active ? activeBtnClass : inactiveBtnClass
              }`}
            >
              {opt.short}
            </button>
          </span>
        );
      })}
    </div>
  );
}
