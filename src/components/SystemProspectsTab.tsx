import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import Fuse from 'fuse.js';
import {
  Check,
  CheckCircle2,
  Compass,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Radar,
  RefreshCw,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { NICHE_CONFIGS, NICHE_LIST } from '../config/niches';
import { MobileDrawerSheet } from './MobileDrawerSheet';
import { ProspectsKanbanBoard } from './ProspectsKanbanBoard';
import type {
  AppLanguage,
  BusinessLandingTemplateId,
  BusinessNiche,
  ProspectLead,
  ProspectPitchBundle,
  ProspectStatus,
} from '../types';
import { copyToClipboard } from '../utils/scheduling';

interface SystemProspectsTabProps {
  systemToken: string | null;
  defaultSalesWhatsapp?: string;
  onToast: (msg: string) => void;
  onProspectsCountChange?: (count: number) => void;
}

interface RadarResultItem extends ProspectLead {
  alreadySaved?: boolean;
}

const STATUS_META: Record<
  ProspectStatus,
  { label: string; badgeClass: string }
> = {
  new: {
    label: 'Nuevo',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  },
  contacted: {
    label: 'Contactado',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  negotiating: {
    label: 'Negociando',
    badgeClass: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  },
  closed: {
    label: 'Cerrado',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  discarded: {
    label: 'Descartado',
    badgeClass: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
  },
};

const TEMPLATE_OPTIONS: Array<{ id: BusinessLandingTemplateId; label: string }> = [
  { id: 'bento', label: 'Bento Grid' },
  { id: 'luxe', label: 'Luxe Showcase' },
  { id: 'editorial', label: 'Editorial (Revista)' },
  { id: 'modern', label: 'Modern (Impacto)' },
  { id: 'minimal', label: 'Minimal (Clínico)' },
  { id: 'basic', label: 'Basic (Clásico)' },
];

function cleanDigits(raw?: string): string {
  return (raw ?? '').replace(/[^\d]/g, '');
}

function buildWaHref(phone: string | undefined, text: string): string {
  const d = cleanDigits(phone);
  const q = `?text=${encodeURIComponent(text)}`;
  return d ? `https://wa.me/${d}${q}` : `https://wa.me/${q}`;
}

export function SystemProspectsTab({
  systemToken,
  defaultSalesWhatsapp,
  onToast,
  onProspectsCountChange,
}: SystemProspectsTabProps) {
  const [subView, setSubView] = useState<'radar' | 'crm'>('radar');

  // Radar search form
  const [city, setCity] = useState('Sorocaba, SP');
  const [niche, setNiche] = useState<BusinessNiche>('barberia');
  const [demoLang, setDemoLang] = useState<AppLanguage>('pt-BR');
  const [templateStyle, setTemplateStyle] = useState<BusinessLandingTemplateId>('editorial');
  const [onlyWithoutWebsite, setOnlyWithoutWebsite] = useState(true);
  const [onlyMobileWhatsapp, setOnlyMobileWhatsapp] = useState(false);
  const [radarBusy, setRadarBusy] = useState(false);
  const [radarError, setRadarError] = useState<string | null>(null);
  const [radarSource, setRadarSource] = useState<string | null>(null);
  const [radarCityResolved, setRadarCityResolved] = useState<string | null>(null);
  const [radarResults, setRadarResults] = useState<RadarResultItem[]>([]);
  const [hasGooglePlacesKey, setHasGooglePlacesKey] = useState(false);
  const [hasGosomScraper, setHasGosomScraper] = useState(false);

  // CRM state
  const [prospects, setProspects] = useState<ProspectLead[]>([]);
  const [crmLoading, setCrmLoading] = useState(false);
  const [crmFilter, setCrmFilter] = useState<ProspectStatus | 'all' | 'followup48h'>('all');
  const [crmSearch, setCrmSearch] = useState('');
  const [crmLayout, setCrmLayout] = useState<'kanban' | 'list'>('kanban');
  const [exportingPreviewPng, setExportingPreviewPng] = useState(false);
  const pitchMockupRef = useRef<HTMLDivElement | null>(null);
  const [salesWaInput, setSalesWaInput] = useState(defaultSalesWhatsapp ?? '');
  const [savingSalesWa, setSavingSalesWa] = useState(false);

  // Manual prospect modal
  const [manualOpen, setManualOpen] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualCity, setManualCity] = useState('Sorocaba, SP');
  const [manualAddress, setManualAddress] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [manualNiche, setManualNiche] = useState<BusinessNiche>('barberia');
  const [manualLang, setManualLang] = useState<AppLanguage>('pt-BR');

  // Busy indicator per lead
  const [busyLeadKey, setBusyLeadKey] = useState<string | null>(null);

  // Pitch modal state
  const [pitchModal, setPitchModal] = useState<{
    lead: ProspectLead;
    demoUrl: string;
    pitch: ProspectPitchBundle;
    selectedScriptId: string;
    draftMessage: string;
    phoneDraft: string;
  } | null>(null);
  const [copiedTag, setCopiedTag] = useState<string | null>(null);

  const authHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (systemToken) h.Authorization = `Bearer ${systemToken}`;
    return h;
  }, [systemToken]);

  const loadProspects = useCallback(async () => {
    if (!systemToken) return;
    setCrmLoading(true);
    try {
      const res = await fetch('/api/system/prospects', { headers: authHeaders() });
      if (!res.ok) return;
      const data = (await res.json()) as {
        prospects?: ProspectLead[];
        salesWhatsapp?: string;
        hasGooglePlacesKey?: boolean;
        hasGosomScraper?: boolean;
      };
      const list = data.prospects ?? [];
      setProspects(list);
      onProspectsCountChange?.(list.length);
      setHasGooglePlacesKey(Boolean(data.hasGooglePlacesKey));
      setHasGosomScraper(Boolean(data.hasGosomScraper));
      if (data.salesWhatsapp) setSalesWaInput(data.salesWhatsapp);
    } finally {
      setCrmLoading(false);
    }
  }, [authHeaders, onProspectsCountChange, systemToken]);

  useEffect(() => {
    void loadProspects();
  }, [loadProspects]);

  // Refresh prospects automatically when returning to an already-open /sistema tab
  useEffect(() => {
    if (!systemToken) return;
    let lastRefreshMs = Date.now();
    const refreshIfStale = () => {
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastRefreshMs < 4000) return;
      lastRefreshMs = now;
      void loadProspects();
    };
    window.addEventListener('focus', refreshIfStale);
    document.addEventListener('visibilitychange', refreshIfStale);
    return () => {
      window.removeEventListener('focus', refreshIfStale);
      document.removeEventListener('visibilitychange', refreshIfStale);
    };
  }, [loadProspects, systemToken]);

  const handleSaveSalesWa = async () => {
    setSavingSalesWa(true);
    try {
      const res = await fetch('/api/system/prospects/settings', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({ salesWhatsapp: salesWaInput }),
      });
      if (res.ok) {
        onToast('WhatsApp comercial guardado para el banner de demos.');
      }
    } finally {
      setSavingSalesWa(false);
    }
  };

  const handleRunRadar = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!city.trim()) return;
    setRadarBusy(true);
    setRadarError(null);
    try {
      const res = await fetch('/api/system/prospects/radar', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          city: city.trim(),
          niche,
          language: demoLang,
          onlyWithoutWebsite,
          limit: 30,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        source?: string;
        cityResolved?: string;
        results?: RadarResultItem[];
        note?: string;
        hasGooglePlacesKey?: boolean;
        hasGosomScraper?: boolean;
      };
      if (!res.ok) {
        setRadarError(data.error || 'No se pudo consultar el radar.');
        return;
      }
      setRadarSource(data.source ?? 'osm');
      setRadarCityResolved(data.cityResolved ?? city.trim());
      setRadarResults(data.results ?? []);
      setHasGooglePlacesKey(Boolean(data.hasGooglePlacesKey));
      setHasGosomScraper(Boolean(data.hasGosomScraper));
      if (data.note) setRadarError(data.note);
    } catch {
      setRadarError('Error de red al consultar el radar.');
    } finally {
      setRadarBusy(false);
    }
  };

  const openPitchForLead = async (
    lead: ProspectLead,
    opts?: { regenerate?: boolean; language?: AppLanguage; template?: BusinessLandingTemplateId }
  ) => {
    setBusyLeadKey(lead.id);
    try {
      const res = await fetch(`/api/system/prospects/${encodeURIComponent(lead.id)}/create-demo`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          language: opts?.language ?? lead.language ?? demoLang,
          templateStyle: opts?.template ?? templateStyle,
          regenerate: opts?.regenerate ?? false,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        prospect?: ProspectLead;
        demoUrl?: string;
        pitch?: ProspectPitchBundle;
      };
      if (!res.ok || !data.prospect || !data.demoUrl || !data.pitch) {
        onToast(data.error || 'No se pudo generar la demo.');
        return;
      }
      await loadProspects();
      const firstScript = data.pitch.scripts[0];
      setPitchModal({
        lead: data.prospect,
        demoUrl: data.demoUrl,
        pitch: data.pitch,
        selectedScriptId: firstScript.id,
        draftMessage: firstScript.body,
        phoneDraft: data.prospect.phone ?? '',
      });
      onToast(`Demo en vivo lista para ${data.prospect.name}`);
    } finally {
      setBusyLeadKey(null);
    }
  };

  const handleSaveAndCreateDemo = async (item: RadarResultItem) => {
    setBusyLeadKey(item.id);
    try {
      const saveRes = await fetch('/api/system/prospects', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          ...item,
          language: demoLang,
        }),
      });
      const saveData = (await saveRes.json()) as { prospect?: ProspectLead; error?: string };
      if (!saveRes.ok || !saveData.prospect) {
        onToast(saveData.error || 'Error al guardar el prospecto.');
        return;
      }
      setRadarResults((prev) =>
        prev.map((r) => (r.id === item.id ? { ...r, alreadySaved: true } : r))
      );
      await openPitchForLead(saveData.prospect, { language: demoLang, template: templateStyle });
    } finally {
      setBusyLeadKey(null);
    }
  };

  const handleCreateManualProspect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName.trim() || !manualCity.trim()) return;
    setBusyLeadKey('manual');
    try {
      const res = await fetch('/api/system/prospects', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          name: manualName.trim(),
          city: manualCity.trim(),
          address: manualAddress.trim() || manualCity.trim(),
          phone: manualPhone.trim() || undefined,
          niche: manualNiche,
          language: manualLang,
          hasWebsite: false,
          source: 'manual',
        }),
      });
      const data = (await res.json()) as { prospect?: ProspectLead; error?: string };
      if (!res.ok || !data.prospect) {
        onToast(data.error || 'No se pudo crear el prospecto.');
        return;
      }
      setManualOpen(false);
      setManualName('');
      setManualAddress('');
      setManualPhone('');
      setSubView('crm');
      await openPitchForLead(data.prospect, { language: manualLang, template: templateStyle });
    } finally {
      setBusyLeadKey(null);
    }
  };

  const handleUpdateLead = async (
    id: string,
    patch: { status?: ProspectStatus; phone?: string; notes?: string; markContacted?: boolean }
  ) => {
    const res = await fetch(`/api/system/prospects/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = (await res.json()) as { prospect?: ProspectLead };
      if (data.prospect) {
        setProspects((prev) => prev.map((p) => (p.id === id ? data.prospect! : p)));
      }
    }
  };

  const handleDeleteLead = async (lead: ProspectLead) => {
    const res = await fetch(
      `/api/system/prospects/${encodeURIComponent(lead.id)}?deleteDemo=true`,
      { method: 'DELETE', headers: authHeaders() }
    );
    if (res.ok) {
      setProspects((prev) => {
        const next = prev.filter((p) => p.id !== lead.id);
        onProspectsCountChange?.(next.length);
        return next;
      });
      onToast(`Prospecto ${lead.name} eliminado.`);
    }
  };

  const handleConvertLead = async (lead: ProspectLead) => {
    setBusyLeadKey(lead.id);
    try {
      const res = await fetch(`/api/system/prospects/${encodeURIComponent(lead.id)}/convert`, {
        method: 'POST',
        headers: authHeaders(),
      });
      if (res.ok) {
        await loadProspects();
        onToast(`${lead.name} convertido a cliente real (7 días de prueba activos).`);
      } else {
        const d = (await res.json()) as { error?: string };
        onToast(d.error || 'No se pudo convertir.');
      }
    } finally {
      setBusyLeadKey(null);
    }
  };

  const handleCopyText = async (tag: string, text: string, label: string) => {
    await copyToClipboard(text);
    setCopiedTag(tag);
    onToast(label);
    window.setTimeout(() => setCopiedTag((c) => (c === tag ? null : c)), 1800);
  };

  const crmCounts = useMemo(() => {
    const counts: Record<ProspectStatus, number> = {
      new: 0,
      contacted: 0,
      negotiating: 0,
      closed: 0,
      discarded: 0,
    };
    for (const p of prospects) counts[p.status] += 1;
    return counts;
  }, [prospects]);

  const followup48hCount = useMemo(() => {
    const cutoff = Date.now() - 48 * 60 * 60 * 1000;
    return prospects.filter(
      (p) => p.status === 'contacted' && p.lastContactedAt && Date.parse(p.lastContactedAt) <= cutoff
    ).length;
  }, [prospects]);

  const displayedRadarResults = useMemo(() => {
    if (!onlyMobileWhatsapp) return radarResults;
    return radarResults.filter((r) => r.isMobileWhatsapp);
  }, [onlyMobileWhatsapp, radarResults]);

  const handleDownloadPitchPreviewPng = async () => {
    if (!pitchMockupRef.current || !pitchModal || exportingPreviewPng) return;
    setExportingPreviewPng(true);
    try {
      const dataUrl = await toPng(pitchMockupRef.current, { pixelRatio: 2.5, cacheBust: true });
      const a = document.createElement('a');
      a.download = `preview-demo-${pitchModal.lead.demoSlug || 'turno'}.png`;
      a.href = dataUrl;
      a.click();
      onToast('Imagen previa PNG descargada — adjúntala en WhatsApp junto al enlace.');
    } catch {
      onToast('No se pudo generar la imagen previa.');
    } finally {
      setExportingPreviewPng(false);
    }
  };

  const filteredProspects = useMemo(() => {
    const cutoff = Date.now() - 48 * 60 * 60 * 1000;
    const byStatus =
      crmFilter === 'all'
        ? prospects
        : crmFilter === 'followup48h'
          ? prospects.filter(
              (p) =>
                p.status === 'contacted' &&
                p.lastContactedAt &&
                Date.parse(p.lastContactedAt) <= cutoff
            )
          : prospects.filter((p) => p.status === crmFilter);
    const q = crmSearch.trim();
    if (!q) return byStatus;
    const fuse = new Fuse(byStatus, {
      keys: ['name', 'city', 'address', 'phone', 'notes', 'niche'],
      threshold: 0.36,
      ignoreLocation: true,
    });
    return fuse.search(q).map((r) => r.item);
  }, [crmFilter, crmSearch, prospects]);

  return (
    <section className="space-y-5">
      {/* Top Sub-nav + Sales WhatsApp Setting */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl bg-[#11141D] border border-white/10 p-3.5">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setSubView('radar')}
            className={`h-9 px-3.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
              subView === 'radar'
                ? 'bg-[#E5B96F] text-[#090A0F]'
                : 'bg-white/[0.05] text-slate-300 hover:bg-white/10'
            }`}
          >
            <Radar className="w-4 h-4" />
            Radar de Negocios Sin Web
          </button>
          <button
            type="button"
            onClick={() => setSubView('crm')}
            className={`h-9 px-3.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
              subView === 'crm'
                ? 'bg-[#E5B96F] text-[#090A0F]'
                : 'bg-white/[0.05] text-slate-300 hover:bg-white/10'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            Mini-CRM & Demos ({prospects.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setManualNiche(niche);
              setManualCity(city);
              setManualLang(demoLang);
              setManualOpen(true);
            }}
            className="h-9 px-3 rounded-lg bg-white/[0.06] hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Prospecto manual
          </button>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={salesWaInput}
            onChange={(e) => setSalesWaInput(e.target.value)}
            placeholder="Tu WhatsApp comercial (ej. 5515999990000)"
            className="h-9 w-56 sm:w-64 px-3 rounded-lg bg-[#0B0D14] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#E5B96F]"
          />
          <button
            type="button"
            onClick={() => void handleSaveSalesWa()}
            disabled={savingSalesWa}
            className="h-9 px-3 rounded-lg bg-white/[0.08] hover:bg-white/15 border border-white/10 text-xs font-medium text-slate-200 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {savingSalesWa ? 'Guardando...' : 'Guardar WA'}
          </button>
        </div>
      </div>

      {/* ==================== SUB-VIEW 1: RADAR ==================== */}
      {subView === 'radar' && (
        <div className="space-y-4">
          <form
            onSubmit={handleRunRadar}
            className="rounded-xl bg-[#11141D] border border-white/10 p-4 space-y-3.5"
          >
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Compass className="w-4 h-4 text-[#E5B96F]" />
                  Encontrar negocios locales sin sitio web
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Busca por ciudad y rubro, detecta quién no tiene web y genera su demo personalizada de Turno en 1 clic.
                </p>
              </div>
              <span
                className={`text-[11px] font-medium px-2.5 py-1 rounded-full border ${
                  hasGosomScraper || hasGooglePlacesKey
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                }`}
              >
                {hasGosomScraper
                  ? 'Motor: Gosom Google Maps Scraper + OSM'
                  : hasGooglePlacesKey
                    ? 'Motor: Google Places API + OSM'
                    : 'Motor: OpenStreetMap Gratis (conecta Gosom Docker o GOOGLE_MAPS_API_KEY)'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <div className="lg:col-span-2">
                <label className="block text-[11px] text-slate-400 mb-1">Ciudad / Región</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Ej. Sorocaba, SP · Campinas · Monterrey"
                  className="w-full h-9 px-3 rounded-lg bg-[#0B0D14] border border-white/10 text-xs text-white focus:outline-none focus:border-[#E5B96F]"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Rubro / Nicho</label>
                <select
                  value={niche}
                  onChange={(e) => setNiche(e.target.value as BusinessNiche)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#0B0D14] border border-white/10 text-xs text-white focus:outline-none focus:border-[#E5B96F]"
                >
                  {NICHE_LIST.map((id) => (
                    <option key={id} value={id}>
                      {NICHE_CONFIGS[id].label.es}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Plantilla Demo</label>
                <select
                  value={templateStyle}
                  onChange={(e) => setTemplateStyle(e.target.value as BusinessLandingTemplateId)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#0B0D14] border border-white/10 text-xs text-white focus:outline-none focus:border-[#E5B96F]"
                >
                  {TEMPLATE_OPTIONS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Idioma Demo & Script</label>
                <select
                  value={demoLang}
                  onChange={(e) => setDemoLang(e.target.value as AppLanguage)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#0B0D14] border border-white/10 text-xs text-white focus:outline-none focus:border-[#E5B96F]"
                >
                  <option value="pt-BR">Português (Brasil)</option>
                  <option value="es">Español</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={onlyWithoutWebsite}
                    onChange={(e) => setOnlyWithoutWebsite(e.target.checked)}
                    className="rounded border-white/20 bg-[#0B0D14] accent-[#E5B96F]"
                  />
                  Solo sin sitio web
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-emerald-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={onlyMobileWhatsapp}
                    onChange={(e) => setOnlyMobileWhatsapp(e.target.checked)}
                    className="rounded border-white/20 bg-[#0B0D14] accent-emerald-400"
                  />
                  Solo con WhatsApp (Celular)
                </label>
              </div>

              <button
                type="submit"
                disabled={radarBusy}
                className="h-9 px-4 rounded-lg bg-[#E5B96F] hover:bg-[#ecc785] text-[#090A0F] text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {radarBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Radar className="w-4 h-4" />}
                {radarBusy ? 'Escaneando mapa...' : 'Escanear Radar'}
              </button>
            </div>
          </form>

          {radarError && (
            <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 px-3.5 py-2.5 text-xs text-amber-200">
              {radarError}
            </div>
          )}

          {radarResults.length > 0 && (
            <div className="rounded-xl bg-[#11141D] border border-white/10 overflow-hidden">
              <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between flex-wrap gap-2">
                <p className="text-xs text-slate-300">
                  <strong className="text-white">{radarResults.length}</strong> negocios encontrados en{' '}
                  <span className="text-[#E5B96F]">{radarCityResolved}</span> · Fuente:{' '}
                  <span className="uppercase font-mono text-[11px]">{radarSource}</span>
                </p>
              </div>

              <div className="divide-y divide-white/10">
                {displayedRadarResults.map((item) => {
                  const isBusy = busyLeadKey === item.id;
                  return (
                    <div
                      key={item.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.02]"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-white truncate">
                            {item.name}
                          </span>
                          <span
                            className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                              item.opportunityScore >= 75
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            }`}
                          >
                            Score {item.opportunityScore}/100
                          </span>
                          {!item.hasWebsite ? (
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-red-500/15 text-red-300 border border-red-500/30 font-medium">
                              Sin sitio web
                            </span>
                          ) : (
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-white/10 text-slate-300 inline-flex items-center gap-1">
                              <Globe className="w-3 h-3" /> Con web
                            </span>
                          )}
                          {item.alreadySaved && (
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30">
                              En CRM
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 flex-wrap text-xs text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-500" />
                            {item.address}
                          </span>
                          {item.phone && (
                            <span
                              className={`inline-flex items-center gap-1 font-mono ${
                                item.isMobileWhatsapp
                                  ? 'text-emerald-300'
                                  : item.phoneType === 'landline'
                                    ? 'text-slate-400'
                                    : 'text-emerald-300'
                              }`}
                            >
                              <Phone className="w-3.5 h-3.5" />
                              {item.phone}
                              {item.isMobileWhatsapp && (
                                <span className="ml-1 px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-sans font-semibold text-emerald-200">
                                  WhatsApp
                                </span>
                              )}
                              {item.phoneType === 'landline' && (
                                <span className="ml-1 px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-sans text-slate-300">
                                  Fijo
                                </span>
                              )}
                            </span>
                          )}
                          {item.websiteAudit && item.websiteAudit.status !== 'none' && (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                                item.websiteAudit.status === 'has_booking'
                                  ? 'bg-white/10 text-slate-300 border-white/15'
                                  : 'bg-amber-500/15 text-amber-200 border-amber-400/30'
                              }`}
                            >
                              {item.websiteAudit.label}
                            </span>
                          )}
                          {typeof item.rating === 'number' && item.rating > 0 && (
                            <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                              ⭐ {item.rating.toFixed(1)}
                              {item.reviewCount ? ` (${item.reviewCount})` : ''}
                            </span>
                          )}
                          {(item.parsedHours || item.openingHoursText) && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-200 border border-indigo-400/30 text-[10px] font-medium">
                              ⏰ Horarios reales
                            </span>
                          )}
                          {item.instagramHandle && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-pink-500/15 text-pink-200 border border-pink-400/30 text-[10px] font-medium">
                              @{item.instagramHandle}
                            </span>
                          )}
                          {item.photoUrl && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-200 border border-emerald-400/30 text-[10px] font-medium">
                              📸 Foto real
                            </span>
                          )}
                          {item.googleMapsUrl && (
                            <a
                              href={item.googleMapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-slate-400 hover:text-white underline"
                            >
                              Maps <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleSaveAndCreateDemo(item)}
                          className="h-9 px-3.5 rounded-lg bg-[#E5B96F] hover:bg-[#ecc785] text-[#090A0F] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5" />
                          )}
                          Crear Demo en 1 Clic
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== SUB-VIEW 2: MINI-CRM ==================== */}
      {subView === 'crm' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {(
              [
                ['new', 'Nuevos', 'text-sky-300'],
                ['contacted', 'Contactados', 'text-amber-300'],
                ['negotiating', 'Negociando', 'text-violet-300'],
                ['closed', 'Cerrados', 'text-emerald-300'],
              ] as const
            ).map(([key, label, color]) => (
              <button
                key={key}
                type="button"
                onClick={() => setCrmFilter(crmFilter === key ? 'all' : key)}
                className={`rounded-xl bg-[#11141D] border p-3.5 text-left transition-colors cursor-pointer ${
                  crmFilter === key ? 'border-[#E5B96F]' : 'border-white/10 hover:border-white/20'
                }`}
              >
                <p className="text-[11px] uppercase tracking-wider text-slate-400">{label}</p>
                <p className={`text-2xl font-bold font-mono mt-1 ${color}`}>{crmCounts[key]}</p>
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              {(['all', 'new', 'contacted', 'followup48h', 'negotiating', 'closed', 'discarded'] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setCrmFilter(st)}
                    className={`h-8 px-3 rounded-lg text-xs font-medium cursor-pointer ${
                      crmFilter === st
                        ? st === 'followup48h'
                          ? 'bg-amber-400 text-[#090A0F] font-bold'
                          : 'bg-white/15 text-white'
                        : st === 'followup48h'
                          ? 'bg-amber-500/10 text-amber-300 border border-amber-500/30 hover:bg-amber-500/20'
                          : 'bg-[#11141D] text-slate-400 hover:text-slate-200 border border-white/10'
                    }`}
                  >
                    {st === 'all'
                      ? 'Todos'
                      : st === 'followup48h'
                        ? `⏰ Follow-up +48h (${followup48hCount})`
                        : STATUS_META[st].label}
                  </button>
                )
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={crmSearch}
                onChange={(e) => setCrmSearch(e.target.value)}
                placeholder="Buscar prospecto (fuzzy)..."
                className="h-8 w-44 sm:w-52 rounded-lg bg-[#11141D] border border-white/10 px-2.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#E5B96F]/60"
              />
              <div className="inline-flex rounded-lg bg-[#11141D] border border-white/10 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setCrmLayout('kanban')}
                  className={`h-7 px-2.5 rounded-md font-medium cursor-pointer ${
                    crmLayout === 'kanban' ? 'bg-[#E5B96F] text-[#090A0F] font-bold' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Kanban
                </button>
                <button
                  type="button"
                  onClick={() => setCrmLayout('list')}
                  className={`h-7 px-2.5 rounded-md font-medium cursor-pointer ${
                    crmLayout === 'list' ? 'bg-[#E5B96F] text-[#090A0F] font-bold' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Lista
                </button>
              </div>
              <button
                type="button"
                onClick={() => void loadProspects()}
                className="h-8 px-3 rounded-lg bg-white/[0.05] hover:bg-white/10 border border-white/10 text-xs text-slate-300 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${crmLoading ? 'animate-spin' : ''}`} />
                Actualizar
              </button>
            </div>
          </div>

          {crmLayout === 'kanban' ? (
            <ProspectsKanbanBoard
              prospects={filteredProspects}
              onMoveStatus={(leadId, nextStatus) => {
                void handleUpdateLead(leadId, { status: nextStatus });
                onToast(`Prospecto movido a ${STATUS_META[nextStatus].label}`);
              }}
              onOpenPitch={(lead) => void openPitchForLead(lead)}
            />
          ) : (
          <div className="rounded-xl bg-[#11141D] border border-white/10 divide-y divide-white/10 overflow-hidden">
            {filteredProspects.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No hay prospectos en esta etapa todavía. Usa el Radar o crea un prospecto manual.
              </div>
            ) : (
              filteredProspects.map((lead) => {
                const demoHref = lead.demoSlug ? `${window.location.origin}/b/${lead.demoSlug}` : null;
                const isBusy = busyLeadKey === lead.id;
                return (
                  <div
                    key={lead.id}
                    className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-white">{lead.name}</span>
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${STATUS_META[lead.status].badgeClass}`}
                        >
                          {STATUS_META[lead.status].label}
                        </span>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-white/[0.06] text-slate-300">
                          {NICHE_CONFIGS[lead.niche].label.es}
                        </span>
                        <span className="text-[11px] font-mono text-slate-400">
                          Score {lead.opportunityScore}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 flex-wrap text-xs text-slate-400">
                        <span>{lead.address}</span>
                        {lead.phone && (
                          <span className="font-mono text-emerald-300">{lead.phone}</span>
                        )}
                        {demoHref && (
                          <a
                            href={demoHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#E5B96F] hover:underline font-medium"
                          >
                            Ver demo /{lead.demoSlug} <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      <select
                        value={lead.status}
                        onChange={(e) =>
                          void handleUpdateLead(lead.id, {
                            status: e.target.value as ProspectStatus,
                          })
                        }
                        className="h-8 px-2 rounded-lg bg-[#0B0D14] border border-white/10 text-xs text-slate-200"
                      >
                        {(Object.keys(STATUS_META) as ProspectStatus[]).map((st) => (
                          <option key={st} value={st}>
                            {STATUS_META[st].label}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void openPitchForLead(lead)}
                        className="h-8 px-3 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <MessageCircle className="w-3.5 h-3.5" />
                        )}
                        {lead.demoSlug ? 'WhatsApp + Demo' : 'Crear Demo'}
                      </button>

                      {lead.demoBusinessId && lead.status !== 'closed' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleConvertLead(lead)}
                          className="h-8 px-2.5 rounded-lg bg-[#E5B96F]/15 hover:bg-[#E5B96F]/25 border border-[#E5B96F]/40 text-[#E5B96F] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Cerrar Venta
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void handleDeleteLead(lead)}
                        title="Eliminar prospecto y su demo"
                        className="h-8 w-8 rounded-lg bg-white/[0.04] hover:bg-red-500/20 border border-white/10 text-slate-400 hover:text-red-300 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
          )}
        </div>
      )}

      {/* ==================== DRAWER (VAUL): WHATSAPP PITCH & DEMO ==================== */}
      <MobileDrawerSheet
        open={Boolean(pitchModal)}
        onOpenChange={(open) => {
          if (!open) setPitchModal(null);
        }}
        title={pitchModal?.lead.name ?? 'WhatsApp Pitch'}
        maxWidthClass="max-w-2xl"
      >
        {pitchModal && (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-[#E5B96F]">
                  Demo en vivo lista para enviar
                </p>
                <h3 className="text-lg font-bold text-white mt-0.5">{pitchModal.lead.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPitchModal(null)}
                className="h-8 w-8 rounded-lg border border-white/10 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Demo link bar */}
            <div className="rounded-xl bg-[#0B0D14] border border-[#E5B96F]/35 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <a
                href={pitchModal.demoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-mono text-[#E5B96F] hover:underline truncate flex items-center gap-1.5"
              >
                {pitchModal.demoUrl}
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
              <button
                type="button"
                onClick={() =>
                  void handleCopyText('demo-url', pitchModal.demoUrl, 'Enlace de demo copiado.')
                }
                className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-white font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                {copiedTag === 'demo-url' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                Copiar link
              </button>
            </div>

            {/* Visual WhatsApp Demo Mockup Card (1-click PNG download via html-to-image) */}
            <div className="rounded-xl bg-[#0B0D14] border border-white/10 p-3 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div
                ref={pitchMockupRef}
                className="w-full sm:w-[270px] rounded-2xl p-4 text-white border border-white/15 shrink-0 relative overflow-hidden"
                style={{
                  background: `radial-gradient(circle at 85% 15%, ${(pitchModal.lead.brandAccentColor || '#E5B96F')}38, transparent 58%), linear-gradient(160deg, #0D1017 0%, #171D2C 100%)`,
                }}
              >
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-slate-300 mb-2">
                  <span className="truncate opacity-80">
                    {pitchModal.demoUrl.replace(/^https?:\/\//, '')}
                  </span>
                  <span
                    className="px-1.5 py-0.5 rounded-full font-bold text-[#090A0F]"
                    style={{ backgroundColor: pitchModal.lead.brandAccentColor || '#E5B96F' }}
                  >
                    24/7
                  </span>
                </div>
                <h4 className="text-sm font-extrabold leading-snug text-white">
                  {pitchModal.lead.name}
                </h4>
                <p className="text-[11px] text-slate-300 mt-0.5 truncate">
                  {pitchModal.lead.address || pitchModal.lead.city}
                </p>
                {typeof pitchModal.lead.rating === 'number' && pitchModal.lead.rating > 0 && (
                  <p className="text-[11px] text-amber-300 font-semibold mt-1">
                    ⭐ {pitchModal.lead.rating.toFixed(1)}
                    {pitchModal.lead.reviewCount ? ` (${pitchModal.lead.reviewCount})` : ''}
                  </p>
                )}
                <div
                  className="mt-3 rounded-xl py-2 text-center text-[11px] font-bold text-[#090A0F]"
                  style={{ backgroundColor: pitchModal.lead.brandAccentColor || '#E5B96F' }}
                >
                  {pitchModal.lead.language === 'pt-BR'
                    ? 'Agendar horário em 30s →'
                    : 'Reservar cita en 30s →'}
                </div>
              </div>
              <div className="flex-1 space-y-2 text-xs text-slate-300">
                <p className="font-semibold text-white">
                  Imagen previa para adjuntar en WhatsApp
                </p>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Mandar esta tarjeta visual junto al enlace <code className="text-slate-200">/b/slug</code> multiplica las respuestas en frío.
                  {pitchModal.lead.brandAccentColor && (
                    <span className="ml-1 inline-flex items-center gap-1 text-slate-200">
                      · Color detectado:{' '}
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-full border border-white/40 align-middle"
                        style={{ backgroundColor: pitchModal.lead.brandAccentColor }}
                      />
                    </span>
                  )}
                </p>
                <button
                  type="button"
                  disabled={exportingPreviewPng}
                  onClick={() => void handleDownloadPitchPreviewPng()}
                  className="h-9 px-3.5 rounded-lg bg-[#E5B96F] hover:bg-[#efc884] text-[#090A0F] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {exportingPreviewPng ? 'Generando PNG...' : 'Descargar imagen previa (PNG)'}
                </button>
              </div>
            </div>

            {/* Phone editor */}
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="flex-1">
                <label className="block text-[11px] text-slate-400 mb-1">
                  WhatsApp del negocio (con código país, ej. 5515999990000)
                </label>
                <input
                  type="text"
                  value={pitchModal.phoneDraft}
                  onChange={(e) =>
                    setPitchModal((prev) =>
                      prev ? { ...prev, phoneDraft: e.target.value } : null
                    )
                  }
                  placeholder="5515999990000"
                  className="w-full h-9 px-3 rounded-lg bg-[#0B0D14] border border-white/10 text-xs text-white font-mono focus:outline-none focus:border-[#E5B96F]"
                />
              </div>
            </div>

            {/* Script selector */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                {pitchModal.pitch.scripts.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() =>
                      setPitchModal((prev) =>
                        prev
                          ? { ...prev, selectedScriptId: sc.id, draftMessage: sc.body }
                          : null
                      )
                    }
                    className={`h-8 px-3 rounded-lg text-xs font-medium cursor-pointer ${
                      pitchModal.selectedScriptId === sc.id
                        ? 'bg-[#E5B96F] text-[#090A0F] font-bold'
                        : 'bg-white/[0.06] text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {sc.title}
                  </button>
                ))}
              </div>

              <textarea
                rows={7}
                value={pitchModal.draftMessage}
                onChange={(e) =>
                  setPitchModal((prev) =>
                    prev ? { ...prev, draftMessage: e.target.value } : null
                  )
                }
                className="w-full rounded-xl bg-[#0B0D14] border border-white/10 p-3 text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-[#E5B96F]"
              />

              <div className="flex items-center justify-end gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyText(
                      'pitch-body',
                      pitchModal.draftMessage,
                      'Mensaje de WhatsApp copiado.'
                    )
                  }
                  className="h-9 px-3.5 rounded-lg bg-white/[0.08] hover:bg-white/15 text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedTag === 'pitch-body' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  Copiar mensaje
                </button>
                {cleanDigits(pitchModal.phoneDraft).length >= 8 ? (
                  <a
                    href={buildWaHref(pitchModal.phoneDraft, pitchModal.draftMessage)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      void handleUpdateLead(pitchModal.lead.id, {
                        phone: pitchModal.phoneDraft,
                        markContacted: true,
                      });
                    }}
                    className="h-9 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#090A0F] text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Abrir en WhatsApp y marcar Contactado
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    title="Agrega el número de WhatsApp del prospecto arriba para abrir el chat directo"
                    className="h-9 px-4 rounded-lg bg-white/[0.06] border border-white/[0.08] text-slate-500 text-xs font-semibold inline-flex items-center gap-1.5 cursor-not-allowed"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Ingresa WhatsApp para abrir chat
                  </button>
                )}
              </div>
            </div>

            {/* Objection handlers */}
            <div className="border-t border-white/10 pt-3 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Respuestas rápidas a objeciones
              </p>
              <div className="space-y-2">
                {pitchModal.pitch.objections.map((obj, i) => (
                  <div
                    key={i}
                    className="rounded-lg bg-[#0B0D14] border border-white/10 p-2.5 flex items-start justify-between gap-3"
                  >
                    <div className="text-xs space-y-1">
                      <p className="font-semibold text-amber-300">{obj.objection}</p>
                      <p className="text-slate-300 leading-relaxed">{obj.reply}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyText(`obj-${i}`, obj.reply, 'Respuesta copiada.')
                      }
                      className="h-7 px-2.5 rounded-md bg-white/[0.06] hover:bg-white/15 text-[11px] text-slate-200 shrink-0 cursor-pointer"
                    >
                      {copiedTag === `obj-${i}` ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </MobileDrawerSheet>

      {/* ==================== DRAWER (VAUL): MANUAL PROSPECT ==================== */}
      <MobileDrawerSheet
        open={manualOpen}
        onOpenChange={setManualOpen}
        title="Crear Demo para Prospecto Manual"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateManualProspect} className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Crear Demo para Prospecto Manual</h3>
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Nombre del negocio *</label>
              <input
                required
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="Ej. Studio Bella Unhas"
                className="w-full h-9 px-3 rounded-lg bg-[#0B0D14] border border-white/10 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Ciudad *</label>
                <input
                  required
                  value={manualCity}
                  onChange={(e) => setManualCity(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#0B0D14] border border-white/10 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">WhatsApp</label>
                <input
                  value={manualPhone}
                  onChange={(e) => setManualPhone(e.target.value)}
                  placeholder="5515999990000"
                  className="w-full h-9 px-3 rounded-lg bg-[#0B0D14] border border-white/10 text-xs text-white font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Dirección</label>
              <input
                value={manualAddress}
                onChange={(e) => setManualAddress(e.target.value)}
                placeholder="Rua / Av..."
                className="w-full h-9 px-3 rounded-lg bg-[#0B0D14] border border-white/10 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Rubro</label>
                <select
                  value={manualNiche}
                  onChange={(e) => setManualNiche(e.target.value as BusinessNiche)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#0B0D14] border border-white/10 text-xs text-white"
                >
                  {NICHE_LIST.map((id) => (
                    <option key={id} value={id}>
                      {NICHE_CONFIGS[id].label.es}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Idioma</label>
                <select
                  value={manualLang}
                  onChange={(e) => setManualLang(e.target.value as AppLanguage)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#0B0D14] border border-white/10 text-xs text-white"
                >
                  <option value="pt-BR">Português (Brasil)</option>
                  <option value="es">Español</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className="h-9 px-3 rounded-lg border border-white/10 text-xs text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busyLeadKey === 'manual'}
                className="h-9 px-4 rounded-lg bg-[#E5B96F] text-[#090A0F] text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Guardar y Crear Demo
              </button>
            </div>
          </form>
      </MobileDrawerSheet>
    </section>
  );
}
