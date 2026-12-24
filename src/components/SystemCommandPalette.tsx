import { useEffect } from 'react';
import { Command } from 'cmdk';
import {
  CreditCard,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  MessageCircle,
  Radar,
  ScrollText,
  Search,
  ShieldAlert,
  Store,
  Unlock,
} from 'lucide-react';
import type { BusinessConfig } from '../types';
import { buildPublicUrl } from '../utils/scheduling';

export type SystemCommandTab =
  | 'businesses'
  | 'prospects'
  | 'messages'
  | 'billing'
  | 'invites'
  | 'payments'
  | 'logs';

interface SystemCommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  businesses: BusinessConfig[];
  onSelectTab: (tab: SystemCommandTab) => void;
  onEnterSupportMode: (businessId: string) => void;
  onDownloadBackup: () => void;
  onExportBusinessesCsv: () => void;
  onExportLogsCsv: () => void;
}

/**
 * Global Ctrl+K / ⌘K Super Admin Command Palette powered by cmdk (MIT).
 */
export function SystemCommandPalette({
  open,
  onOpenChange,
  businesses,
  onSelectTab,
  onEnterSupportMode,
  onDownloadBackup,
  onExportBusinessesCsv,
  onExportLogsCsv,
}: SystemCommandPaletteProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      } else if (e.key === 'Escape' && open) {
        onOpenChange(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange]);

  if (!open) return null;

  const runAndClose = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start justify-center pt-[12vh] px-4"
      onClick={() => onOpenChange(false)}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-white/15 bg-[#11141D] text-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <Command label="Control rápido de Turno">
          <div className="flex items-center gap-2.5 px-4 py-3 border-b border-white/10">
            <Search className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
            <Command.Input
              autoFocus
              placeholder="Buscar negocio, acción rápida o sección... (Esc para cerrar)"
              className="w-full bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
            />
            <kbd className="hidden sm:inline-flex px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-mono text-slate-400">
              ESC
            </kbd>
          </div>

          <Command.List className="max-h-[360px] overflow-y-auto p-2 space-y-2">
            <Command.Empty className="py-8 text-center text-xs text-slate-400">
              Sin coincidencias. Prueba el nombre de un negocio o «CSV», «Radar», «Backup».
            </Command.Empty>

            <Command.Group
              heading="Acciones rápidas en 1 clic"
              className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-slate-500"
            >
              <Command.Item
                onSelect={() => runAndClose(() => onSelectTab('prospects'))}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-slate-200 cursor-pointer data-[selected=true]:bg-white/10 data-[selected=true]:text-white"
              >
                <Radar className="w-4 h-4 text-[#E5B96F]" />
                <span>Abrir Radar de Prospección y Demos</span>
              </Command.Item>
              <Command.Item
                onSelect={() => runAndClose(() => onSelectTab('invites'))}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-slate-200 cursor-pointer data-[selected=true]:bg-white/10 data-[selected=true]:text-white"
              >
                <Link2 className="w-4 h-4 text-[#E5B96F]" />
                <span>Crear nueva invitación de 1 solo uso</span>
              </Command.Item>
              <Command.Item
                onSelect={() => runAndClose(onExportBusinessesCsv)}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-slate-200 cursor-pointer data-[selected=true]:bg-white/10 data-[selected=true]:text-white"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                <span>Exportar negocios a CSV / Excel</span>
              </Command.Item>
              <Command.Item
                onSelect={() => runAndClose(onExportLogsCsv)}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-slate-200 cursor-pointer data-[selected=true]:bg-white/10 data-[selected=true]:text-white"
              >
                <ScrollText className="w-4 h-4 text-sky-400" />
                <span>Exportar bitácora de auditoría a CSV</span>
              </Command.Item>
              <Command.Item
                onSelect={() => runAndClose(onDownloadBackup)}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-slate-200 cursor-pointer data-[selected=true]:bg-white/10 data-[selected=true]:text-white"
              >
                <Download className="w-4 h-4 text-emerald-300" />
                <span>Descargar respaldo JSON completo del VPS</span>
              </Command.Item>
            </Command.Group>

            <Command.Group
              heading="Ir a sección"
              className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-slate-500"
            >
              {(
                [
                  { id: 'businesses', label: 'Negocios', Icon: Store },
                  { id: 'prospects', label: 'Prospección y Radar', Icon: Radar },
                  { id: 'invites', label: 'Invitaciones', Icon: Link2 },
                  { id: 'messages', label: 'Mensajes de soporte', Icon: MessageCircle },
                  { id: 'billing', label: 'Cobros y Planes', Icon: CreditCard },
                  { id: 'payments', label: 'Pagos y Bloqueos', Icon: ShieldAlert },
                  { id: 'logs', label: 'Bitácora del sistema', Icon: ScrollText },
                ] as const
              ).map(({ id, label, Icon }) => (
                <Command.Item
                  key={id}
                  onSelect={() => runAndClose(() => onSelectTab(id))}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-slate-200 cursor-pointer data-[selected=true]:bg-white/10 data-[selected=true]:text-white"
                >
                  <Icon className="w-4 h-4 text-slate-400" />
                  <span>{label}</span>
                </Command.Item>
              ))}
            </Command.Group>

            {businesses.length > 0 && (
              <Command.Group
                heading="Negocios (Entrar sin PIN o abrir /b/slug)"
                className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-slate-500"
              >
                {businesses.slice(0, 20).map((biz) => (
                  <Command.Item
                    key={biz.id}
                    value={`${biz.name || ''} ${biz.slug || ''} ${biz.category || ''}`}
                    onSelect={() => runAndClose(() => onEnterSupportMode(biz.id))}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs text-slate-200 cursor-pointer data-[selected=true]:bg-white/10 data-[selected=true]:text-white"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <Unlock className="w-3.5 h-3.5 text-[#E5B96F] shrink-0" />
                      <span className="font-semibold truncate">{biz.name}</span>
                      <span className="font-mono text-[11px] text-slate-400 truncate">
                        /b/{biz.slug}
                      </span>
                    </span>
                    <a
                      href={buildPublicUrl(`/b/${biz.slug}`)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="text-[11px] text-slate-400 hover:text-[#E5B96F] inline-flex items-center gap-1 shrink-0"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Ver</span>
                    </a>
                  </Command.Item>
                ))}
              </Command.Group>
            )}
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
