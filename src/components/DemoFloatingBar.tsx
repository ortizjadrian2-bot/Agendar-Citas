import { useState } from 'react';
import { CalendarDays, Lock, Shield, Sparkles, Ticket, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function DemoFloatingBar() {
  const { route, navigate, business, lastMagicToken, currentPath, t, language } = useApp();
  const [minimized, setMinimized] = useState(false);

  // Only show the demo switcher bar in development, when explicitly enabled via env,
  // or when visiting with ?demo=1 (useful for live sales demos).
  const envFlag = import.meta.env.VITE_ENABLE_DEMO_BAR;
  const urlDemoParam =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('demo') === '1';
  if (urlDemoParam) {
    try {
      window.sessionStorage.setItem('turno_demo_bar_v1', '1');
    } catch {
      // ignore storage errors
    }
  }
  let sessionDemo = false;
  try {
    sessionDemo = typeof window !== 'undefined' && window.sessionStorage.getItem('turno_demo_bar_v1') === '1';
  } catch {
    sessionDemo = false;
  }
  const showDemoBar =
    envFlag === 'true' || urlDemoParam || sessionDemo || (import.meta.env.DEV && envFlag !== 'false');

  // Keep /sistema clean and hide the demo bar in production for real customers
  if (!showDemoBar || route.screen === 'sistema') {
    return null;
  }

  // Only expose the /sistema shortcut in local dev or when explicitly enabled via env
  const showSistemaShortcut = import.meta.env.DEV || envFlag === 'true';

  const items = [
    {
      id: 'landing',
      label: language === 'pt-BR' ? 'Início' : 'Portada',
      active: route.screen === 'landing' || route.screen === 'crear',
      icon: Sparkles,
      onClick: () => navigate({ screen: 'landing' }),
    },
    {
      id: 'admin',
      label: t.nav.admin,
      active: route.screen === 'admin',
      icon: Lock,
      onClick: () => navigate({ screen: 'admin', slug: business.slug }),
    },
    {
      id: 'booking',
      label: t.nav.booking,
      active: route.screen === 'booking',
      icon: CalendarDays,
      onClick: () => navigate({ screen: 'booking', slug: business.slug }),
    },
    {
      id: 'magic',
      label: t.nav.magic,
      active: route.screen === 'magic',
      icon: Ticket,
      onClick: () => navigate({ screen: 'magic', token: lastMagicToken }),
    },
    ...(showSistemaShortcut
      ? [
          {
            id: 'sistema',
            label: 'Sistema',
            active: false,
            icon: Shield,
            onClick: () => navigate({ screen: 'sistema' }),
          },
        ]
      : []),
  ];

  if (minimized) {
    return (
      <button
        type="button"
        onClick={() => setMinimized(false)}
        className="fixed bottom-3 right-3 z-40 h-9 px-3 rounded-full glass-surface-strong border border-[#E5B96F]/40 text-xs font-semibold text-[#E5B96F] shadow-lg flex items-center gap-1.5 cursor-pointer"
      >
        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Demo</span>
      </button>
    );
  }

  return (
    <nav
      aria-label={t.nav.ariaLabel}
      className="fixed bottom-3 left-1/2 z-40 w-[calc(100%-24px)] max-w-lg lg:max-w-2xl -translate-x-1/2"
    >
      <div className="glass-surface-strong rounded-2xl px-1.5 py-1.5 shadow-[0_14px_40px_rgba(0,0,0,0.65)] flex items-center justify-between gap-1">
        <div className="hidden lg:flex items-center pl-3 pr-2 border-r border-white/10 min-w-0">
          <span className="font-mono text-[11px] text-zinc-400 truncate max-w-[140px]">
            {currentPath}
          </span>
        </div>

        <div className={`grid ${showSistemaShortcut ? 'grid-cols-5' : 'grid-cols-4'} flex-1 gap-1`}>
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className={`min-h-[44px] rounded-xl px-1.5 sm:px-2 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5B96F] whitespace-nowrap shrink-0 cursor-pointer ${
                  item.active
                    ? 'bg-[#E5B96F] text-[#090A0F] font-semibold'
                    : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white font-medium'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="text-[10px] sm:text-xs leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setMinimized(true)}
          aria-label="Minimizar barra demo"
          title="Minimizar barra demo"
          className="h-9 w-8 rounded-xl text-zinc-400 hover:text-white hover:bg-white/[0.06] flex items-center justify-center shrink-0 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
