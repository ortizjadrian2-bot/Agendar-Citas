import {
  DndContext,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { ExternalLink, GripVertical, MessageCircle } from 'lucide-react';
import { NICHE_CONFIGS } from '../config/niches';
import type { ProspectLead, ProspectStatus } from '../types';

interface ProspectsKanbanBoardProps {
  prospects: ProspectLead[];
  onMoveStatus: (leadId: string, nextStatus: ProspectStatus) => void;
  onOpenPitch: (lead: ProspectLead) => void;
}

const COLUMNS: Array<{ id: ProspectStatus; title: string; dotClass: string }> = [
  { id: 'new', title: 'Nuevos', dotClass: 'bg-sky-400' },
  { id: 'contacted', title: 'Contactados', dotClass: 'bg-amber-400' },
  { id: 'negotiating', title: 'Negociando', dotClass: 'bg-violet-400' },
  { id: 'closed', title: 'Cerrados', dotClass: 'bg-emerald-400' },
];

function KanbanCard({
  lead,
  onOpenPitch,
}: {
  lead: ProspectLead;
  onOpenPitch: (lead: ProspectLead) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: lead.id,
  });

  const style = transform
    ? { transform: CSS.Translate.toString(transform) }
    : undefined;

  const demoHref = lead.demoSlug ? `${window.location.origin}/b/${lead.demoSlug}` : null;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`rounded-xl border bg-[#0B0D14] p-3 space-y-2 transition-shadow ${
        isDragging
          ? 'border-[#E5B96F] shadow-2xl opacity-90 z-30'
          : 'border-white/10 hover:border-white/20'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-white truncate">{lead.name}</p>
          <p className="text-[11px] text-slate-400 truncate mt-0.5">
            {NICHE_CONFIGS[lead.niche].label.es} · {lead.city}
          </p>
        </div>
        <button
          type="button"
          {...listeners}
          {...attributes}
          title="Arrastrar a otra columna"
          className="text-slate-500 hover:text-slate-200 cursor-grab active:cursor-grabbing p-1 -m-1 shrink-0"
        >
          <GripVertical className="w-4 h-4" />
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-mono text-[#E5B96F]">Score {lead.opportunityScore}</span>
        {lead.phone && <span className="font-mono text-emerald-300 truncate">{lead.phone}</span>}
      </div>

      <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-white/[0.07]">
        {demoHref ? (
          <a
            href={demoHref}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] text-[#E5B96F] hover:underline inline-flex items-center gap-1 truncate"
          >
            /{lead.demoSlug} <ExternalLink className="w-3 h-3 shrink-0" />
          </a>
        ) : (
          <span className="text-[11px] text-slate-500">Sin demo</span>
        )}
        <button
          type="button"
          onClick={() => onOpenPitch(lead)}
          className="h-7 px-2 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
        >
          <MessageCircle className="w-3 h-3" />
          {lead.demoSlug ? 'WA' : 'Demo'}
        </button>
      </div>
    </div>
  );
}

function KanbanColumn({
  id,
  title,
  dotClass,
  items,
  onOpenPitch,
}: {
  id: ProspectStatus;
  title: string;
  dotClass: string;
  items: ProspectLead[];
  onOpenPitch: (lead: ProspectLead) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });

  return (
    <div
      ref={setNodeRef}
      className={`rounded-xl border p-3 min-h-[280px] flex flex-col gap-2.5 transition-colors ${
        isOver
          ? 'bg-[#E5B96F]/10 border-[#E5B96F]/60'
          : 'bg-[#11141D] border-white/10'
      }`}
    >
      <div className="flex items-center justify-between pb-1 border-b border-white/10">
        <span className="text-xs font-semibold text-white flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${dotClass}`} />
          {title}
        </span>
        <span className="text-[11px] font-mono text-slate-400">{items.length}</span>
      </div>

      <div className="space-y-2 flex-1">
        {items.length === 0 ? (
          <p className="text-[11px] text-slate-500 text-center py-6">
            Arrastra prospectos aquí
          </p>
        ) : (
          items.map((lead) => (
            <KanbanCard key={lead.id} lead={lead} onOpenPitch={onOpenPitch} />
          ))
        )}
      </div>
    </div>
  );
}

export function ProspectsKanbanBoard({
  prospects,
  onMoveStatus,
  onOpenPitch,
}: ProspectsKanbanBoardProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;
    const leadId = String(active.id);
    const nextStatus = String(over.id) as ProspectStatus;
    const current = prospects.find((p) => p.id === leadId);
    if (!current || current.status === nextStatus) return;
    onMoveStatus(leadId, nextStatus);
  };

  return (
    <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        {COLUMNS.map((col) => (
          <KanbanColumn
            key={col.id}
            id={col.id}
            title={col.title}
            dotClass={col.dotClass}
            items={prospects.filter((p) => p.status === col.id)}
            onOpenPitch={onOpenPitch}
          />
        ))}
      </div>
    </DndContext>
  );
}
