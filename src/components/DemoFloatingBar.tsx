import { CalendarDays, Lock, Shield, Sparkles, Ticket } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function DemoFloatingBar() {
  const { route, navigate, business, lastMagicToken, currentPath, t, language } = useApp();

  // Keep /sistema clean as a dedicated desktop/mobile operational workspace
  if (route.screen === 'sistema') {
    return null;
  }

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
    {
      id: 'sistema',
      label: 'Sistema',
      active: false,
      icon: Shield,
      onClick: () => navigate({ screen: 'sistema' }),
    },
  ];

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

        <div className="grid grid-cols-5 flex-1 gap-1">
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
      </div>
    </nav>
  );
}
