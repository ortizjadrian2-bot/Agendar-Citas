import { useEffect, useMemo, useRef, useState } from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { toast } from 'sonner';
import {
  Activity,
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  CloudOff,
  Command as CommandIcon,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  KeyRound,
  Link2,
  Lock,
  LogIn,
  LogOut,
  Menu,
  MessageCircle,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Radar,
  RefreshCw,
  ScrollText,
  Search,
  ShieldAlert,
  ShieldCheck,
  Store,
  Trash2,
  Unlock,
  UploadCloud,
  X,
  XCircle,
} from 'lucide-react';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { PlatformBillingConsole } from '../components/PlatformBillingConsole';
import { SystemChatTab } from '../components/SystemChatTab';
import { SystemCommandPalette } from '../components/SystemCommandPalette';
import { SystemProspectsTab } from '../components/SystemProspectsTab';
import { downloadRecordsAsCsv } from '../utils/csvExport';
import { getTrialDaysRemaining } from '../config/pricing';
import { useApp } from '../context/AppContext';
import { useViewTransition } from '../hooks/useTurnoMotion';
import { subscribeSuperAdminSupportThreads } from '../services/chatService';
import type {
  AppLanguage,
  Appointment,
  BusinessConfig,
  BusinessInvite,
  PaymentHold,
  SystemLogCategory,
} from '../types';
import {
  buildPublicUrl,
  copyToClipboard,
  formatCurrency,
  formatTimeRange,
} from '../utils/scheduling';

function getHoldRemainingSeconds(hold: PaymentHold, nowMs: number): number {
  return Math.max(0, Math.ceil((new Date(hold.expiresAt).getTime() - nowMs) / 1000));
}

type SystemTab = 'businesses' | 'prospects' | 'messages' | 'billing' | 'invites' | 'payments' | 'logs';
type BusinessFilter = 'all' | 'active' | 'suspended' | 'pending';
type InviteFilter = 'all' | 'available' | 'used' | 'inactive';

interface AuthStatusResponse {
  mode: 'env_configured' | 'claimed' | 'needs_claim';
  authenticated: boolean;
}

function cleanPhoneDigits(raw?: string): string {
  return (raw || '').replace(/[^\d]/g, '');
}

function buildWhatsAppHref(phone?: string, text?: string): string {
  const digits = cleanPhoneDigits(phone);
  const query = text ? `?text=${encodeURIComponent(text)}` : '';
  return digits ? `https://wa.me/${digits}${query}` : `https://wa.me/${query}`;
}

function formatDateTimeShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function escapeCsvCell(val: string): string {
  const safe = val.replace(/"/g, '""');
  return `"${safe}"`;
}

function getEffectiveInviteState(inv: BusinessInvite, nowMs: number): 'available' | 'used' | 'revoked' | 'expired' {
  if (inv.status === 'used') return 'used';
  if (inv.status === 'revoked') return 'revoked';
  if (new Date(inv.expiresAt).getTime() <= nowMs) return 'expired';
  return 'available';
}

export function SystemAdminScreen() {
  const {
    businesses,
    allAppointments,
    allPaymentHolds,
    invites,
    systemLogs,
    systemToken,
    setSystemToken,
    firebaseUser,
    cloudSyncActive,
    cloudSyncBusy,
    cloudError,
    connectSuperAdminCloud,
    disconnectSuperAdminCloud,
    syncLocalDataToCloud,
    navigate,
    createBusinessInvite,
    revokeBusinessInvite,
    enterSupportMode,
    resetBusinessOwnerPin,
    resetProfessionalPin,
    toggleBusinessSuspension,
    deleteBusinessPermanently,
    forceReleaseAppointment,
    forceReleasePaymentHold,
    approvePendingPayment,
    rejectPendingPayment,
    exportBusinessBackupJson,
    salesWhatsapp,
    setSalesWhatsapp,
    selfServiceSignup,
    setSelfServiceSignup,
    platformBilling,
    subscriptionPayments,
    updateBusinessSubscription,
  } = useApp();

  const [salesWaDraft, setSalesWaDraft] = useState(salesWhatsapp);

  // --- Server master passcode auth state ---
  const [authMode, setAuthMode] = useState<'loading' | 'env_configured' | 'claimed' | 'needs_claim'>('loading');
  const [emailInput, setEmailInput] = useState('');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [confirmPasscodeInput, setConfirmPasscodeInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // --- Console state ---
  const [activeTab, setActiveTab] = useState<SystemTab>('businesses');
  const systemMainRef = useRef<HTMLElement | null>(null);
  useViewTransition(systemMainRef, activeTab, { scrollTop: false, staggerChildren: true });
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [unreadSupportChats, setUnreadSupportChats] = useState(0);
  const [prospectsCount, setProspectsCount] = useState(0);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [vpsHealth, setVpsHealth] = useState<{
    ok?: boolean;
    journalMode?: string;
    totalModels?: number;
  } | null>(null);

  useEffect(() => {
    if (!systemToken) return;
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { ok?: boolean; storage?: { journalMode?: string }; ai?: { totalModels?: number } } | null) => {
        if (d) {
          setVpsHealth({
            ok: d.ok,
            journalMode: d.storage?.journalMode,
            totalModels: d.ai?.totalModels,
          });
        }
      })
      .catch(() => undefined);
  }, [systemToken]);

  const handleExportBusinessesCsv = () => {
    downloadRecordsAsCsv(
      `turno-negocios-${new Date().toISOString().slice(0, 10)}.csv`,
      businesses.map((b) => ({
        Nombre: b.name,
        Slug: `/b/${b.slug}`,
        Categoria: b.category,
        Estado: b.status ?? 'active',
        Suscripcion: b.subscriptionStatus ?? 'trial',
        Idioma: b.language ?? 'es',
        WhatsApp: b.whatsapp,
        CitasActivas: businessMetrics.get(b.id)?.activeCount ?? 0,
      }))
    );
    showToast('Listado de negocios exportado a CSV.');
  };

  useEffect(() => {
    if (!systemToken) return;
    return subscribeSuperAdminSupportThreads(
      (threads) => {
        const total = threads.reduce((sum, t) => sum + (t.unreadByAdmin ?? 0), 0);
        setUnreadSupportChats(total);
      },
      { systemToken }
    );
  }, [systemToken]);

  // Module 1: Businesses
  const [bizSearch, setBizSearch] = useState('');
  const [bizFilter, setBizFilter] = useState<BusinessFilter>('all');
  const [expandedBizId, setExpandedBizId] = useState<string | null>(null);
  const [customOwnerPinByBiz, setCustomOwnerPinByBiz] = useState<Record<string, string>>({});
  const [suspendReasonByBiz, setSuspendReasonByBiz] = useState<Record<string, string>>({});
  const [confirmSuspendBizId, setConfirmSuspendBizId] = useState<string | null>(null);
  const [confirmDeleteBizId, setConfirmDeleteBizId] = useState<string | null>(null);
  const [deletingBizId, setDeletingBizId] = useState<string | null>(null);
  const [lastResetPinInfo, setLastResetPinInfo] = useState<{ bizId: string; label: string; pin: string } | null>(null);

  // Module 2: Invites
  const [prospectName, setProspectName] = useState('');
  const [prospectWhatsapp, setProspectWhatsapp] = useState('');
  const [inviteLang, setInviteLang] = useState<AppLanguage>('es');
  const [inviteHours, setInviteHours] = useState<number>(72);
  const [inviteNote, setInviteNote] = useState('');
  const [inviteFilter, setInviteFilter] = useState<InviteFilter>('all');
  const [newlyCreatedInvite, setNewlyCreatedInvite] = useState<BusinessInvite | null>(null);
  const [confirmRevokeToken, setConfirmRevokeToken] = useState<string | null>(null);

  // Module 3: Payments & Holds
  const [expandedReceiptToken, setExpandedReceiptToken] = useState<string | null>(null);

  // Module 4: Audit Logs
  const [logBizFilter, setLogBizFilter] = useState<string>('all');
  const [logCategoryFilter, setLogCategoryFilter] = useState<SystemLogCategory | 'all'>('all');
  const [logSearch, setLogSearch] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const showToast = (msg: string) => {
    toast.success(msg);
    setFeedbackMsg(msg);
    window.setTimeout(() => {
      setFeedbackMsg((curr) => (curr === msg ? null : curr));
    }, 3500);
  };

  const handleCopy = async (id: string, text: string, label?: string) => {
    await copyToClipboard(text);
    setCopiedId(id);
    if (label) showToast(label);
    window.setTimeout(() => {
      setCopiedId((curr) => (curr === id ? null : curr));
    }, 1800);
  };

  // Check server auth status on mount
  useEffect(() => {
    let cancelled = false;
    const headers: Record<string, string> = {};
    if (systemToken) {
      headers.Authorization = `Bearer ${systemToken}`;
    }
    fetch('/api/system/auth/status', { headers })
      .then((r) => r.json() as Promise<AuthStatusResponse>)
      .then((data) => {
        if (cancelled) return;
        setAuthMode(data.mode || 'env_configured');
        if (systemToken && !data.authenticated) {
          setSystemToken(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAuthMode('env_configured');
          setAuthError('No se pudo verificar el estado del servidor de acceso.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [systemToken, setSystemToken]);

  // Keep server-authoritative subscription prices synced whenever Super Admin has an active token
  useEffect(() => {
    if (!systemToken) return;
    void fetch('/api/system/billing-pricing', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${systemToken}`,
      },
      body: JSON.stringify({
        monthlyPriceUsd: platformBilling.monthlyPriceUsd,
        monthlyPriceBrl: platformBilling.monthlyPriceBrl,
      }),
    }).catch(() => {});
  }, [systemToken, platformBilling.monthlyPriceUsd, platformBilling.monthlyPriceBrl]);

  // Live 1s ticker for checkout payment hold countdowns and invite expiry checks
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const trimmedEmail = emailInput.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setAuthError('Ingresa tu correo electrónico autorizado.');
      return;
    }
    const trimmed = passcodeInput.trim();
    if (trimmed.length < 4) {
      setAuthError('Ingresa la clave maestra.');
      return;
    }
    if (authMode === 'needs_claim') {
      if (trimmed.length < 6) {
        setAuthError('La clave maestra inicial debe tener al menos 6 caracteres.');
        return;
      }
      if (trimmed !== confirmPasscodeInput.trim()) {
        setAuthError('Las claves no coinciden.');
        return;
      }
    }

    setAuthBusy(true);
    try {
      const endpoint = authMode === 'needs_claim' ? '/api/system/auth/claim' : '/api/system/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail, passcode: trimmed }),
      });
      const data = await res.json();
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Correo o clave incorrectos.');
        return;
      }
      setSystemToken(data.token);
      setEmailInput('');
      setPasscodeInput('');
      setConfirmPasscodeInput('');
    } catch {
      setAuthError('Error de conexión con el servidor.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLockConsole = async () => {
    if (systemToken) {
      await fetch('/api/system/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${systemToken}` },
      }).catch(() => {});
    }
    setSystemToken(null);
  };

  // Derived operational datasets
  const pendingPaymentAppointments = useMemo(
    () =>
      allAppointments
        .filter((a) => a.status === 'pendiente_pago')
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [allAppointments]
  );

  const activeHolds = useMemo(
    () => allPaymentHolds.filter((h) => getHoldRemainingSeconds(h, nowMs) > 0),
    [allPaymentHolds, nowMs]
  );

  const availableInvitesCount = useMemo(
    () => invites.filter((inv) => getEffectiveInviteState(inv, nowMs) === 'available').length,
    [invites, nowMs]
  );

  const pendingOpsCount = pendingPaymentAppointments.length + activeHolds.length;

  const businessMetrics = useMemo(() => {
    const map = new Map<
      string,
      { activeCount: number; pendingCount: number; activeHoldsCount: number; activeList: Appointment[] }
    >();
    for (const biz of businesses) {
      const bizApts = allAppointments.filter(
        (a) => a.businessId === biz.id || a.businessSlug === biz.slug
      );
      const activeList = bizApts.filter(
        (a) =>
          a.status === 'confirmada' ||
          a.status === 'reagendada' ||
          a.status === 'pendiente_pago'
      );
      const pendingCount = bizApts.filter((a) => a.status === 'pendiente_pago').length;
      const activeHoldsCount = activeHolds.filter(
        (h) => h.businessId === biz.id || h.businessSlug === biz.slug
      ).length;
      map.set(biz.id, {
        activeCount: activeList.length,
        pendingCount,
        activeHoldsCount,
        activeList,
      });
    }
    return map;
  }, [businesses, allAppointments, activeHolds]);

  const filteredBusinesses = useMemo(() => {
    const q = bizSearch.trim().toLowerCase();
    return businesses.filter((biz) => {
      const status = biz.status ?? 'active';
      const metrics = businessMetrics.get(biz.id);
      if (bizFilter === 'active' && status !== 'active') return false;
      if (bizFilter === 'suspended' && status !== 'suspended') return false;
      if (bizFilter === 'pending' && (!metrics || metrics.pendingCount + metrics.activeHoldsCount === 0)) {
        return false;
      }
      if (!q) return true;
      return (
        (biz.name || '').toLowerCase().includes(q) ||
        (biz.slug || '').toLowerCase().includes(q) ||
        (biz.whatsapp || '').toLowerCase().includes(q) ||
        (biz.category || '').toLowerCase().includes(q)
      );
    });
  }, [businesses, bizSearch, bizFilter, businessMetrics]);

  const filteredInvites = useMemo(() => {
    return invites.filter((inv) => {
      const state = getEffectiveInviteState(inv, nowMs);
      if (inviteFilter === 'available') return state === 'available';
      if (inviteFilter === 'used') return state === 'used';
      if (inviteFilter === 'inactive') return state === 'expired' || state === 'revoked';
      return true;
    });
  }, [invites, inviteFilter, nowMs]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return systemLogs.filter((entry) => {
      if (logBizFilter !== 'all' && entry.businessId !== logBizFilter) return false;
      if (logCategoryFilter !== 'all' && entry.category !== logCategoryFilter) return false;
      if (!q) return true;
      return (
        (entry.summary || '').toLowerCase().includes(q) ||
        (entry.action || '').toLowerCase().includes(q) ||
        (entry.actor || '').toLowerCase().includes(q) ||
        (entry.businessName || '').toLowerCase().includes(q)
      );
    });
  }, [systemLogs, logBizFilter, logCategoryFilter, logSearch]);

  const handleGenerateInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prospectName.trim()) {
      showToast('Escribe el nombre del negocio o dueño prospecto.');
      return;
    }
    const created = createBusinessInvite({
      prospectName: prospectName.trim(),
      prospectWhatsapp: prospectWhatsapp.trim() || undefined,
      language: inviteLang,
      expiresInHours: inviteHours,
      note: inviteNote.trim() || undefined,
    });
    setNewlyCreatedInvite(created);
    setProspectName('');
    setProspectWhatsapp('');
    setInviteNote('');
    showToast(`Invitación de 1 uso generada para ${created.prospectName}.`);
  };

  const handleDownloadBackup = (biz?: BusinessConfig) => {
    const json = exportBusinessBackupJson(biz?.id);
    const stamp = new Date().toISOString().slice(0, 10);
    const filename = biz
      ? `respaldo-${biz.slug}-${stamp}.json`
      : `respaldo-global-turno-${stamp}.json`;
    downloadTextFile(filename, json, 'application/json;charset=utf-8');
    showToast(biz ? `Respaldo de ${biz.name} descargado.` : 'Respaldo global descargado.');
  };

  const handleExportLogsCsv = () => {
    const header = ['Fecha', 'Severidad', 'Categoria', 'Negocio', 'Actor', 'Accion', 'Detalle'];
    const rows = filteredLogs.map((l) => [
      l.createdAt,
      l.severity,
      l.category,
      l.businessName || 'Global',
      l.actor,
      l.action,
      l.summary,
    ]);
    const csv = [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(`bitacora-sistema-${stamp}.csv`, csv, 'text/csv;charset=utf-8');
    showToast(`Bitácora exportada en CSV (${filteredLogs.length} eventos).`);
  };

  const handleExportLogsJson = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `bitacora-sistema-${stamp}.json`,
      JSON.stringify(filteredLogs, null, 2),
      'application/json;charset=utf-8'
    );
    showToast(`Bitácora exportada en JSON (${filteredLogs.length} eventos).`);
  };

  const handlePushCloud = async () => {
    const res = await syncLocalDataToCloud();
    if (res.ok) {
      showToast(`Sincronizados ${res.syncedCount} registros en Firebase.`);
    } else if (res.error) {
      showToast(res.error);
    }
  };

  // ==================== AUTH GATE SCREEN ====================
  if (!systemToken) {
    return (
      <div className="min-h-dvh bg-[#0B0D14] text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-[#11141D] border border-white/10 p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#E5B96F]/15 border border-[#E5B96F]/30 flex items-center justify-center text-[#E5B96F]">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-base font-semibold text-white tracking-tight">
                  Puesto de Mando · /sistema
                </h1>
                <p className="text-xs text-slate-400">
                  {authMode === 'needs_claim'
                    ? 'Configuración inicial de clave maestra'
                    : 'Acceso exclusivo del administrador del sistema'}
                </p>
              </div>
            </div>
          </div>

          {authMode === 'loading' ? (
            <div className="py-8 text-center text-sm text-slate-400 flex items-center justify-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin" />
              Verificando acceso en servidor...
            </div>
          ) : (
            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {authMode === 'needs_claim' && (
                <div className="rounded-lg bg-amber-500/10 border border-amber-500/25 p-3 text-xs text-amber-200 leading-relaxed">
                  No hay una clave maestra configurada en el servidor todavía. Define ahora tu clave maestra inicial (mínimo 6 caracteres). También puedes definirla de forma permanente en <strong>SUPER_ADMIN_PASSCODE</strong>.
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="sys-email" className="block text-xs font-medium text-slate-300">
                  Correo autorizado
                </label>
                <input
                  id="sys-email"
                  type="email"
                  autoComplete="username"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="tu-correo@gmail.com"
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0B0D14] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#E5B96F]"
                  autoFocus
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="sys-passcode" className="block text-xs font-medium text-slate-300">
                  {authMode === 'needs_claim' ? 'Nueva clave maestra' : 'Clave maestra'}
                </label>
                <input
                  id="sys-passcode"
                  type="password"
                  autoComplete={authMode === 'needs_claim' ? 'new-password' : 'current-password'}
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  placeholder="Ingresa la clave del servidor"
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0B0D14] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#E5B96F]"
                />
              </div>

              {authMode === 'needs_claim' && (
                <div className="space-y-1.5">
                  <label htmlFor="sys-passcode-confirm" className="block text-xs font-medium text-slate-300">
                    Confirmar clave maestra
                  </label>
                  <input
                    id="sys-passcode-confirm"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPasscodeInput}
                    onChange={(e) => setConfirmPasscodeInput(e.target.value)}
                    placeholder="Repite la clave maestra"
                    className="w-full h-11 px-3.5 rounded-lg bg-[#0B0D14] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#E5B96F]"
                  />
                </div>
              )}

              {authError && (
                <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-3 py-2 text-xs text-red-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full h-11 rounded-lg bg-[#E5B96F] hover:bg-[#efc884] disabled:opacity-60 text-[#090A0F] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                {authBusy
                  ? 'Validando...'
                  : authMode === 'needs_claim'
                    ? 'Guardar clave y entrar'
                    : 'Entrar al Puesto de Mando'}
              </button>
            </form>
          )}

          <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs text-slate-400">
            <button
              type="button"
              onClick={() => navigate({ screen: 'landing' })}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Volver a la portada
            </button>
            <span className="font-mono text-[11px] text-slate-500">Sesión de esta pestaña</span>
          </div>
        </div>
      </div>
    );
  }

  // ==================== COMMAND CONSOLE ====================
  const pendingSubPaymentsCount = subscriptionPayments.filter(
    (p) => p.status === 'pending_review'
  ).length;

  const navItems: Array<{
    id: SystemTab;
    label: string;
    count: number;
    alert?: boolean;
    icon: typeof Store;
    group: 'ventas' | 'operacion' | 'sistema';
  }> = [
    { id: 'businesses', label: 'Negocios', count: businesses.length, icon: Store, group: 'ventas' },
    { id: 'prospects', label: 'Prospección', count: prospectsCount, icon: Radar, group: 'ventas' },
    { id: 'invites', label: 'Invitaciones', count: availableInvitesCount, icon: Link2, group: 'ventas' },
    {
      id: 'messages',
      label: 'Mensajes',
      count: unreadSupportChats,
      alert: unreadSupportChats > 0,
      icon: MessageCircle,
      group: 'operacion',
    },
    {
      id: 'billing',
      label: 'Cobros y Planes',
      count: pendingSubPaymentsCount,
      alert: pendingSubPaymentsCount > 0,
      icon: CreditCard,
      group: 'operacion',
    },
    {
      id: 'payments',
      label: 'Pagos y Bloqueos',
      count: pendingOpsCount,
      alert: pendingOpsCount > 0,
      icon: ShieldAlert,
      group: 'operacion',
    },
    { id: 'logs', label: 'Bitácora', count: systemLogs.length, icon: ScrollText, group: 'sistema' },
  ];

  const navGroups: Array<{ id: 'ventas' | 'operacion' | 'sistema'; label: string; items: typeof navItems }> = [
    { id: 'ventas', label: 'Ventas', items: [] },
    { id: 'operacion', label: 'Operación', items: [] },
    { id: 'sistema', label: 'Sistema', items: [] },
  ];
  for (const item of navItems) {
    navGroups.find((g) => g.id === item.group)?.items.push(item);
  }

  const activeNavMeta = navItems.find((n) => n.id === activeTab)!;

  // One nav renderer for the mobile drawer and the desktop sidebar, so both stay identical
  const renderNav = (onNavigate?: () => void) =>
    navGroups.map((group) => (
      <div key={group.id} className="space-y-1">
        <p className="px-3 pt-2 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          {group.label}
        </p>
        {group.items.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                onNavigate?.();
              }}
              className={`w-full h-10 px-3 rounded-lg flex items-center justify-between text-sm transition-colors cursor-pointer ${
                active
                  ? 'bg-white/10 text-white font-semibold'
                  : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200 font-medium'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#E5B96F]' : ''}`} />
                <span className="truncate">{item.label}</span>
              </span>
              <span
                className={`text-xs font-mono tabular-nums px-1.5 py-0.5 rounded ${
                  item.alert
                    ? 'bg-amber-500/20 text-amber-300'
                    : active
                      ? 'bg-white/10 text-slate-200'
                      : 'text-slate-500'
                }`}
              >
                {item.count}
              </span>
            </button>
          );
        })}
      </div>
    ));

  return (
    <div className="min-h-dvh bg-[#0B0C0E] text-[#F4F4F5] flex flex-col lg:flex-row">
      {/* Mobile Slide-Over Left Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <button
            type="button"
            aria-label="Cerrar menú"
            onClick={() => setMobileDrawerOpen(false)}
            className="fixed inset-0 bg-black/70"
          />
          <aside className="relative z-10 w-72 max-w-[82vw] h-full bg-[#121418] border-r border-white/[0.08] flex flex-col">
            <div className="h-16 px-4 border-b border-white/[0.08] flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-2.5 h-2.5 rounded-[3px] bg-[#C9A25B] shrink-0" aria-hidden="true" />
                <div className="flex items-baseline gap-1.5 min-w-0">
                  <p className="font-display text-sm font-semibold text-white truncate">Turno</p>
                  <p className="text-[11px] text-[#8E94A0] font-mono truncate">/sistema</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Cerrar menú"
                onClick={() => setMobileDrawerOpen(false)}
                className="h-8 w-8 rounded-lg border border-white/[0.08] text-[#8E94A0] hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <nav className="p-2.5 space-y-1 flex-1 overflow-y-auto" aria-label="Módulos del sistema">
              {renderNav(() => setMobileDrawerOpen(false))}
            
            </nav>

            <div className="p-3 border-t border-white/10 space-y-2.5">
              <div className="flex items-start gap-2 text-xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-emerald-400 font-medium">Servidor VPS activo</p>
                  <p className="text-[11px] text-slate-400 truncate">Datos locales 100% propios</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  handleDownloadBackup();
                }}
                className="w-full h-9 px-3 rounded-lg bg-white/[0.06] hover:bg-white/10 border border-white/15 text-xs font-medium text-slate-200 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#E5B96F]" />
                <span>Descargar respaldo JSON</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  handleLockConsole();
                }}
                className="w-full h-9 px-3 rounded-lg border border-white/10 hover:bg-red-500/10 hover:border-red-500/30 hover:text-red-300 text-xs font-medium text-slate-400 flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Bloquear /sistema</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Desktop Collapsible Left Sidebar — Stitch Architectural Rail */}
      {sidebarOpen && (
        <aside className="hidden lg:flex lg:w-[228px] lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto bg-[#121418] border-r border-white/[0.08]">
        <div className="h-16 px-5 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-2.5 h-2.5 rounded-[3px] bg-[#C9A25B] shrink-0" aria-hidden="true" />
            <div className="flex items-baseline gap-1.5 min-w-0">
              <p className="font-display text-sm font-semibold text-white truncate">Turno</p>
              <p className="text-[11px] text-[#8E94A0] font-mono truncate">/sistema</p>
            </div>
          </div>
        </div>

        <nav className="p-2.5 space-y-1 flex-1" aria-label="Módulos del sistema">
          {renderNav()}
        
        </nav>

        {/* VPS Storage & Backup Block in Sidebar Footer */}
        <div className="p-3 border-t border-white/10 space-y-2.5">
          <div className="flex items-start gap-2 text-xs">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-emerald-400 font-medium">Servidor VPS activo</p>
              <p className="text-[11px] text-slate-400 truncate">Datos locales 100% propios</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleDownloadBackup()}
            className="w-full h-9 px-3 rounded-lg bg-white/[0.06] hover:bg-white/10 border border-white/15 text-xs font-medium text-slate-200 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#E5B96F]" />
            Descargar respaldo JSON
          </button>

          <button
            type="button"
            onClick={handleLockConsole}
            className="w-full h-9 px-3 rounded-lg border border-white/10 hover:bg-red-500/10 hover:border-red-500/30 hover:text-red-300 text-xs font-medium text-slate-400 flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Bloquear /sistema
          </button>
        </div>
      </aside>
      )}

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Operational Header — Stitch Style with Cmd+K bar */}
        <header className="h-16 px-4 lg:px-8 border-b border-white/[0.08] bg-[#0B0C0E]/95 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Abrir menú lateral"
              className="lg:hidden h-8 w-8 rounded-lg border border-white/[0.08] bg-[#121418] text-slate-200 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label={sidebarOpen ? 'Ocultar panel lateral' : 'Mostrar panel lateral'}
              title={sidebarOpen ? 'Ocultar panel lateral' : 'Mostrar panel lateral'}
              className="hidden lg:flex h-8 w-8 rounded-lg border border-white/[0.08] bg-[#121418] text-[#8E94A0] hover:text-white items-center justify-center shrink-0 cursor-pointer"
            >
              {sidebarOpen ? (
                <PanelLeftClose className="w-4 h-4" />
              ) : (
                <PanelLeftOpen className="w-4 h-4" />
              )}
            </button>
            <h1 className="font-display text-sm sm:text-base font-semibold text-white truncate">
              {activeNavMeta.label}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="turno-pressable h-9 px-3 rounded-lg bg-[#121418] hover:bg-[#181B21] border border-white/[0.08] text-xs text-[#8E94A0] hover:text-white inline-flex items-center gap-2 cursor-pointer"
              title="Control rápido (Ctrl+K)"
            >
              <Search className="w-3.5 h-3.5 text-[#8E94A0]" aria-hidden="true" />
              <span className="hidden sm:inline">Buscar negocio o acción...</span>
              <kbd className="hidden md:inline-flex px-1.5 py-0.5 rounded bg-[#0B0C0E] border border-white/[0.08] text-[10px] font-mono text-[#8E94A0]">
                ⌘K
              </kbd>
            </button>
          </div>
        </header>

        {vpsHealth?.ok && (
          <div className="px-4 lg:px-8 pt-3 max-w-6xl w-full mx-auto">
            <div className="rounded-xl bg-white/[0.025] border border-white/[0.08] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="inline-flex items-center gap-1.5 text-emerald-300 font-medium">
                  <Activity className="w-3.5 h-3.5" aria-hidden="true" />
                  VPS Online
                </span>
                <span>·</span>
                <span>SQLite {(vpsHealth.journalMode ?? 'wal').toUpperCase()} + Litestream</span>
                <span>·</span>
                <span>{vpsHealth.totalModels ?? 15} modelos IA + Tesseract OCR</span>
                <span>·</span>
                <span>Auto-Estudio rembg</span>
              </div>
              <button
                type="button"
                onClick={handleExportBusinessesCsv}
                className="inline-flex items-center gap-1 text-slate-300 hover:text-[#E5B96F] font-medium cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                <span>CSV</span>
              </button>
            </div>
          </div>
        )}

        {/* Inline Action Feedback Banner */}
        {feedbackMsg && (
          <div className="px-4 lg:px-6 pt-3">
            <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-3.5 py-2 text-xs text-emerald-300 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {feedbackMsg}
              </span>
              <button
                type="button"
                onClick={() => setFeedbackMsg(null)}
                className="text-emerald-400/70 hover:text-emerald-200 text-xs cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        )}

        {/* Main Tab Content */}
        <main
          ref={systemMainRef}
          className="flex-1 min-w-0 overflow-x-hidden p-4 lg:p-8 w-full max-w-6xl mx-auto space-y-5"
        >
          {/* ==================== MODULE 1: BUSINESSES & 1-CLICK RESCUE ==================== */}
          {activeTab === 'businesses' && (
            <section className="space-y-4">
              {/* Operational Toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={bizSearch}
                      onChange={(e) => setBizSearch(e.target.value)}
                      placeholder="Buscar negocio, slug o WhatsApp..."
                      className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#11141D] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#E5B96F]"
                    />
                  </div>
                  <div className="flex items-center rounded-lg bg-[#11141D] border border-white/10 p-0.5 text-xs overflow-x-auto no-scrollbar">
                    {(
                      [
                        ['all', 'Todos'],
                        ['active', 'Activos'],
                        ['suspended', 'Suspendidos'],
                        ['pending', 'Con pendientes'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setBizFilter(key)}
                        className={`h-8 px-2.5 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                          bizFilter === key
                            ? 'bg-white/15 text-white font-medium'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate({ screen: 'crear', skipIntro: true })}
                    className="h-9 px-3 rounded-lg bg-white/[0.06] hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Alta directa
                  </button>
                </div>
              </div>

              {/* Businesses List */}
              <div className="rounded-2xl bg-[#11141D] border border-white/10 divide-y divide-white/10 overflow-hidden">
                {filteredBusinesses.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-400">
                    No hay negocios que coincidan con este filtro.
                  </div>
                ) : (
                  filteredBusinesses.map((biz) => {
                    const isSuspended = biz.status === 'suspended';
                    const metrics = businessMetrics.get(biz.id);
                    const isExpanded = expandedBizId === biz.id;
                    const bizHolds = activeHolds.filter(
                      (h) => h.businessId === biz.id || h.businessSlug === biz.slug
                    );
                    const publicBookingUrl = buildPublicUrl(`/b/${biz.slug}`);

                    return (
                      <div key={biz.id} className="transition-colors">
                        {/* Primary Row */}
                        <div className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-white/[0.02]">
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2.5 flex-wrap">
                              <span className="text-sm font-semibold text-white truncate">
                                {biz.name}
                              </span>
                              <span className="font-mono text-xs text-slate-400">/b/{biz.slug}</span>
                              <span
                                className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                                  isSuspended ? 'text-red-400' : 'text-emerald-400'
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    isSuspended ? 'bg-red-400' : 'bg-emerald-400'
                                  }`}
                                />
                                {isSuspended ? 'Suspendido' : 'Activo'}
                              </span>
                            </div>
                            <p className="text-xs text-slate-400 flex items-center gap-1.5 flex-wrap">
                              <span>{biz.category}</span>
                              <span>·</span>
                              <span className="font-mono uppercase">{biz.language ?? 'es'}</span>
                              <span>·</span>
                              <span className="font-mono tabular-nums">
                                {metrics?.activeCount ?? 0}{' '}
                                {(metrics?.activeCount ?? 0) === 1 ? 'cita activa' : 'citas activas'}
                              </span>
                              <span>·</span>
                              <span
                                className={`font-mono tabular-nums ${
                                  biz.subscriptionStatus === 'active'
                                    ? 'text-emerald-400'
                                    : 'text-[#E5B96F]'
                                }`}
                              >
                                {biz.subscriptionStatus === 'active'
                                  ? `Membresía activa (${biz.billingCycle ?? 'monthly'}${
                                      biz.subscriptionPaidUntil
                                        ? ` · hasta ${new Date(biz.subscriptionPaidUntil).toLocaleDateString('es-ES', { day: '2-digit', month: 'short' })}`
                                        : ''
                                    })`
                                  : (() => {
                                      const days = getTrialDaysRemaining(biz.trialEndsAt, nowMs);
                                      if (days === null) return 'Prueba / Demo';
                                      return days > 0
                                        ? `Prueba: ${days}d restantes (${biz.billingCycle ?? 'annual'})`
                                        : 'Prueba vencida';
                                    })()}
                              </span>
                              {(metrics?.pendingCount ?? 0) > 0 && (
                                <>
                                  <span>·</span>
                                  <span className="text-amber-400 font-medium font-mono tabular-nums">
                                    {metrics?.pendingCount} pago(s) por revisar
                                  </span>
                                </>
                              )}
                              {bizHolds.length > 0 && (
                                <>
                                  <span>·</span>
                                  <span className="text-amber-300 font-mono tabular-nums">
                                    {bizHolds.length} bloqueo(s)
                                  </span>
                                </>
                              )}
                            </p>
                          </div>

                          {/* 1-Click Row Actions: Primary CTA + Clean Radix ⋯ Menu */}
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => enterSupportMode(biz.id)}
                              className="h-8 px-3 rounded-lg bg-[#E5B96F] hover:bg-[#efc884] text-[#090A0F] text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                            >
                              <Unlock className="w-3.5 h-3.5" />
                              Entrar sin PIN
                            </button>

                            <DropdownMenu.Root>
                              <DropdownMenu.Trigger asChild>
                                <button
                                  type="button"
                                  aria-label={`Acciones de ${biz.name}`}
                                  className="h-8 w-8 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.1] text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
                                >
                                  <MoreHorizontal className="w-4 h-4" />
                                </button>
                              </DropdownMenu.Trigger>
                              <DropdownMenu.Portal>
                                <DropdownMenu.Content
                                  align="end"
                                  sideOffset={6}
                                  className="z-50 min-w-[200px] rounded-xl border border-white/15 bg-[#151924] p-1.5 text-xs text-slate-200 shadow-2xl"
                                >
                                  <DropdownMenu.Item
                                    onSelect={() => window.open(publicBookingUrl, '_blank', 'noopener,noreferrer')}
                                    className="flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-white/10 cursor-pointer outline-none"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5 text-[#E5B96F]" />
                                    <span>Abrir /b/{biz.slug}</span>
                                  </DropdownMenu.Item>
                                  <DropdownMenu.Item
                                    onSelect={() => {
                                      void copyToClipboard(publicBookingUrl);
                                      showToast(`Enlace /b/${biz.slug} copiado.`);
                                    }}
                                    className="flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-white/10 cursor-pointer outline-none"
                                  >
                                    <Copy className="w-3.5 h-3.5 text-slate-400" />
                                    <span>Copiar enlace público</span>
                                  </DropdownMenu.Item>
                                  <DropdownMenu.Item
                                    onSelect={() =>
                                      window.open(
                                        buildWhatsAppHref(
                                          biz.whatsapp,
                                          `Hola ${biz.name}, te escribo desde soporte de Turno.`
                                        ),
                                        '_blank',
                                        'noopener,noreferrer'
                                      )
                                    }
                                    className="flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-white/10 cursor-pointer outline-none"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                                    <span>Escribir por WhatsApp</span>
                                  </DropdownMenu.Item>
                                  <DropdownMenu.Separator className="my-1 h-px bg-white/10" />
                                  <DropdownMenu.Item
                                    onSelect={() => setExpandedBizId(isExpanded ? null : biz.id)}
                                    className="flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-white/10 cursor-pointer outline-none"
                                  >
                                    <KeyRound className="w-3.5 h-3.5 text-amber-300" />
                                    <span>{isExpanded ? 'Ocultar rescate / PIN' : 'Rescate, PIN y suspensión'}</span>
                                  </DropdownMenu.Item>
                                </DropdownMenu.Content>
                              </DropdownMenu.Portal>
                            </DropdownMenu.Root>
                          </div>
                        </div>

                        {/* Expanded Rescue Panel */}
                        {isExpanded && (
                          <div className="bg-[#0D1018] border-t border-white/10 p-4 grid grid-cols-1 lg:grid-cols-2 gap-5">
                            {/* Column A: PIN Resets */}
                            <div className="space-y-4">
                              <div className="space-y-2">
                                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                  Rescate de PIN de Dueño
                                </h3>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-xs text-slate-400">PIN actual:</span>
                                  <span className="font-mono text-sm font-semibold text-white bg-white/[0.06] border border-white/10 px-2.5 py-1 rounded-md tabular-nums">
                                    {biz.pin}
                                  </span>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={4}
                                    value={customOwnerPinByBiz[biz.id] || ''}
                                    onChange={(e) =>
                                      setCustomOwnerPinByBiz((prev) => ({
                                        ...prev,
                                        [biz.id]: e.target.value.replace(/\D/g, '').slice(0, 4),
                                      }))
                                    }
                                    placeholder="4 dígitos (opcional)"
                                    className="w-36 h-8 px-2.5 rounded-md bg-[#11141D] border border-white/10 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-[#E5B96F]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = resetBusinessOwnerPin(
                                        biz.id,
                                        customOwnerPinByBiz[biz.id]
                                      );
                                      if (next) {
                                        setCustomOwnerPinByBiz((prev) => ({ ...prev, [biz.id]: '' }));
                                        setLastResetPinInfo({ bizId: biz.id, label: 'Dueño', pin: next });
                                        showToast(`PIN de dueño actualizado a ${next}.`);
                                      }
                                    }}
                                    className="h-8 px-3 rounded-md bg-white/10 hover:bg-white/15 text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <KeyRound className="w-3.5 h-3.5 text-[#E5B96F]" />
                                    Resetear PIN
                                  </button>
                                </div>

                                {lastResetPinInfo && lastResetPinInfo.bizId === biz.id && (
                                  <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                                    <span className="text-amber-200">
                                      Nuevo PIN ({lastResetPinInfo.label}):{' '}
                                      <strong className="font-mono text-white">{lastResetPinInfo.pin}</strong>
                                    </span>
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleCopy(
                                            `pin-${biz.id}`,
                                            lastResetPinInfo.pin,
                                            'PIN copiado al portapapeles.'
                                          )
                                        }
                                        className="text-amber-200 hover:text-white underline cursor-pointer"
                                      >
                                        Copiar
                                      </button>
                                      <a
                                        href={buildWhatsAppHref(
                                          biz.whatsapp,
                                          `Hola ${biz.name}, tu nuevo PIN de acceso (${lastResetPinInfo.label}) en Turno es: ${lastResetPinInfo.pin}`
                                        )}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-emerald-300 hover:text-emerald-200 underline"
                                      >
                                        Enviar por WhatsApp
                                      </a>
                                    </div>
                                  </div>
                                )}
                              </div>

                              {/* Professionals PIN Rescue */}
                              {(biz.professionals ?? []).length > 0 && (
                                <div className="space-y-2 pt-3 border-t border-white/10">
                                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                    PIN de Profesionales ({(biz.professionals ?? []).length})
                                  </h3>
                                  <div className="divide-y divide-white/10 rounded-lg border border-white/10 bg-[#11141D]">
                                    {(biz.professionals ?? []).map((pro) => (
                                      <div
                                        key={pro.id}
                                        className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                                      >
                                        <span className="text-slate-200 truncate">{pro.name}</span>
                                        <div className="flex items-center gap-2 shrink-0">
                                          <span className="font-mono text-slate-300 tabular-nums">
                                            {pro.pin}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const next = resetProfessionalPin(biz.id, pro.id);
                                              if (next) {
                                                setLastResetPinInfo({
                                                  bizId: biz.id,
                                                  label: pro.name,
                                                  pin: next,
                                                });
                                                showToast(`PIN de ${pro.name} cambiado a ${next}.`);
                                              }
                                            }}
                                            className="px-2 py-1 rounded bg-white/[0.06] hover:bg-white/10 text-slate-200 cursor-pointer"
                                          >
                                            Resetear
                                          </button>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {/* Links & Backup */}
                              <div className="pt-3 border-t border-white/10 flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => navigate({ screen: 'booking', slug: biz.slug })}
                                  className="h-8 px-2.5 rounded-md border border-white/10 hover:bg-white/[0.05] text-xs text-slate-300 flex items-center gap-1.5 cursor-pointer"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  Ver página pública
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleCopy(
                                      `url-${biz.id}`,
                                      publicBookingUrl,
                                      'Enlace de reservas copiado.'
                                    )
                                  }
                                  className="h-8 px-2.5 rounded-md border border-white/10 hover:bg-white/[0.05] text-xs text-slate-300 flex items-center gap-1.5 cursor-pointer"
                                >
                                  {copiedId === `url-${biz.id}` ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                  Copiar /b/{biz.slug}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadBackup(biz)}
                                  className="h-8 px-2.5 rounded-md border border-white/10 hover:bg-white/[0.05] text-xs text-slate-300 flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  Respaldo JSON
                                </button>
                              </div>
                            </div>

                            {/* Column B: Suspension & Stuck Slots Rescue */}
                            <div className="space-y-4">
                              <div className="space-y-2">
                                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                  Control de Estado del Negocio
                                </h3>
                                {isSuspended ? (
                                  <div className="rounded-lg bg-red-500/10 border border-red-500/30 p-3 space-y-2.5">
                                    <p className="text-xs text-red-200">
                                      <strong>Suspendido:</strong>{' '}
                                      {biz.suspensionReason || 'Agenda pública pausada.'}
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        toggleBusinessSuspension(biz.id, false);
                                        showToast(`${biz.name} reactivado.`);
                                      }}
                                      className="h-8 px-3 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                                    >
                                      <ShieldCheck className="w-3.5 h-3.5" />
                                      Reactivar negocio ahora
                                    </button>
                                  </div>
                                ) : (
                                  <div className="flex flex-wrap items-center gap-2">
                                    <input
                                      type="text"
                                      value={suspendReasonByBiz[biz.id] || ''}
                                      onChange={(e) =>
                                        setSuspendReasonByBiz((prev) => ({
                                          ...prev,
                                          [biz.id]: e.target.value,
                                        }))
                                      }
                                      placeholder="Motivo de suspensión (opcional)"
                                      className="flex-1 min-w-[180px] h-8 px-2.5 rounded-md bg-[#11141D] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-red-400"
                                    />
                                    {confirmSuspendBizId === biz.id ? (
                                      <div className="flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            toggleBusinessSuspension(
                                              biz.id,
                                              true,
                                              suspendReasonByBiz[biz.id]
                                            );
                                            setConfirmSuspendBizId(null);
                                            showToast(`${biz.name} suspendido.`);
                                          }}
                                          className="h-8 px-3 rounded-md bg-red-500 hover:bg-red-400 text-white font-semibold text-xs cursor-pointer"
                                        >
                                          Confirmar suspensión
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmSuspendBizId(null)}
                                          className="h-8 px-2 rounded-md border border-white/10 text-xs text-slate-400 hover:text-white cursor-pointer"
                                        >
                                          Cancelar
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmSuspendBizId(biz.id)}
                                        className="h-8 px-3 rounded-md border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 text-red-300 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                                      >
                                        <Ban className="w-3.5 h-3.5" />
                                        Suspender negocio
                                      </button>
                                    )}
                                  </div>
                                )}

                                {/* Permanent Delete Business (Root Wipe) */}
                                <div className="pt-2.5 border-t border-white/10">
                                  {confirmDeleteBizId === biz.id ? (
                                    <div className="rounded-lg bg-red-950/50 border border-red-500/40 p-3 space-y-2.5">
                                      <p className="text-xs text-red-200 leading-relaxed">
                                        <strong>¿Eliminar "{biz.name}" de raíz?</strong> Se borrarán
                                        permanentemente el negocio, su enlace{' '}
                                        <span className="font-mono">/b/{biz.slug}</span>, todas sus
                                        citas, bloqueos y notificaciones del servidor y la nube. Esta
                                        acción no se puede deshacer.
                                      </p>
                                      <div className="flex flex-wrap items-center gap-2">
                                        <button
                                          type="button"
                                          disabled={deletingBizId === biz.id}
                                          onClick={() => {
                                            setDeletingBizId(biz.id);
                                            void deleteBusinessPermanently(biz.id).then((res) => {
                                              setDeletingBizId(null);
                                              if (res.ok) {
                                                setConfirmDeleteBizId(null);
                                                setExpandedBizId((curr) =>
                                                  curr === biz.id ? null : curr
                                                );
                                                showToast(
                                                  `"${biz.name}" eliminado de raíz permanentemente.`
                                                );
                                              } else {
                                                showToast(
                                                  res.error || 'No se pudo eliminar el negocio.'
                                                );
                                              }
                                            });
                                          }}
                                          className="h-8 px-3 rounded-md bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                          {deletingBizId === biz.id
                                            ? 'Eliminando...'
                                            : 'Sí, eliminar de raíz'}
                                        </button>
                                        <button
                                          type="button"
                                          disabled={deletingBizId === biz.id}
                                          onClick={() => setConfirmDeleteBizId(null)}
                                          className="h-8 px-2.5 rounded-md border border-white/10 text-xs text-slate-300 hover:text-white cursor-pointer"
                                        >
                                          Cancelar
                                        </button>
                                      </div>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setConfirmSuspendBizId(null);
                                        setConfirmDeleteBizId(biz.id);
                                      }}
                                      className="h-8 px-3 rounded-md border border-rose-500/25 bg-rose-500/5 hover:bg-rose-500/15 text-rose-300 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      Eliminar negocio de raíz
                                    </button>
                                  )}
                                </div>
                              </div>

                              {/* Stuck Appointments / Holds for this Business */}
                              <div className="space-y-2 pt-3 border-t border-white/10">
                                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                  Liberar citas o bloqueos trabados
                                </h3>
                                {(metrics?.activeList.length ?? 0) === 0 && bizHolds.length === 0 ? (
                                  <p className="text-xs text-slate-500">
                                    Sin citas activas ni bloqueos retenidos en este negocio.
                                  </p>
                                ) : (
                                  <div className="divide-y divide-white/10 rounded-lg border border-white/10 bg-[#11141D] max-h-52 overflow-y-auto">
                                    {bizHolds.map((hold) => (
                                      <div
                                        key={hold.id}
                                        className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                                      >
                                        <div className="min-w-0">
                                          <p className="text-amber-300 font-medium truncate">
                                            Bloqueo checkout · {hold.clientName}
                                          </p>
                                          <p className="text-slate-400 font-mono text-[11px] tabular-nums">
                                            {hold.dateISO} {hold.time} · {getHoldRemainingSeconds(hold, nowMs)}s
                                          </p>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            forceReleasePaymentHold(hold.id);
                                            showToast('Bloqueo de pago liberado.');
                                          }}
                                          className="px-2.5 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 shrink-0 cursor-pointer"
                                        >
                                          Liberar
                                        </button>
                                      </div>
                                    ))}
                                    {(metrics?.activeList ?? []).slice(0, 8).map((apt) => (
                                      <div
                                        key={apt.id}
                                        className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                                      >
                                        <div className="min-w-0">
                                          <p className="text-slate-200 truncate">
                                            {apt.clientName} · {apt.serviceName}
                                          </p>
                                          <p className="text-slate-400 font-mono text-[11px] tabular-nums">
                                            {apt.dateISO} {formatTimeRange(apt.time, apt.endTime)} · {apt.status}
                                          </p>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            forceReleaseAppointment(
                                              apt.token,
                                              'Liberado desde rescate /sistema'
                                            );
                                            showToast(`Horario de ${apt.clientName} liberado.`);
                                          }}
                                          className="px-2.5 py-1 rounded bg-red-500/10 hover:bg-red-500/20 text-red-300 shrink-0 cursor-pointer"
                                        >
                                          Liberar cita
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>

                              {/* Membership & 7-Day Trial Control */}
                              <div className="space-y-2 pt-3 border-t border-white/10">
                                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                  Membresía y Prueba de 7 Días
                                </h3>
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      updateBusinessSubscription(biz.id, 'active', biz.billingCycle ?? 'monthly');
                                      showToast(`Membresía de ${biz.name} marcada como activa.`);
                                    }}
                                    className="h-8 px-2.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-medium cursor-pointer"
                                  >
                                    Activar membresía pagada
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      updateBusinessSubscription(biz.id, 'trial', biz.billingCycle ?? 'annual');
                                      showToast(`Prueba de 7 días reiniciada para ${biz.name}.`);
                                    }}
                                    className="h-8 px-2.5 rounded-md border border-white/10 hover:bg-white/[0.06] text-slate-300 text-xs cursor-pointer"
                                  >
                                    Dar 7 días de prueba
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          )}

          {/* ==================== MODULE 1B: REAL-TIME SUPPORT CHAT ==================== */}
          {activeTab === 'messages' && (
            <SystemChatTab onUnreadCountChange={setUnreadSupportChats} />
          )}

          {/* ==================== MODULE 1C: PLATFORM BILLING & SUBSCRIPTIONS ==================== */}
          {activeTab === 'billing' && <PlatformBillingConsole showToast={showToast} />}

          {/* ==================== MODULE 2: SINGLE-USE INVITES & PROMOTION ==================== */}
          {activeTab === 'invites' && (
            <section className="space-y-5">
              {/* Promotion & Sales WhatsApp Configuration Strip */}
              <div className="rounded-2xl bg-[#11141D] border border-white/10 p-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-white">
                      Modo de Alta en la Portada (/) y WhatsApp de Ventas
                    </h2>
                    <p className="text-xs text-slate-400">
                      Elige en 1 clic si el botón “Probar 14 días gratis” abre directo el formulario o te manda primero a WhatsApp.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate({ screen: 'landing' })}
                    className="h-8 px-3 rounded-md border border-white/15 hover:bg-white/[0.06] text-xs text-slate-200 inline-flex items-center gap-1.5 self-start cursor-pointer whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Abrir portada /
                  </button>
                </div>

                {/* 1-Click Registration Mode Selector */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelfServiceSignup(true);
                      showToast('Portada en modo Registro libre: “14 días gratis” abre directo el formulario.');
                    }}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer space-y-1 ${
                      selfServiceSignup
                        ? 'bg-emerald-500/10 border-emerald-500/50 text-white'
                        : 'bg-[#0B0D14] border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">Registro libre (directo al formulario)</span>
                      {selfServiceSignup && (
                        <span className="text-[11px] font-mono text-emerald-400 font-semibold">ACTIVO</span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Ideal para anuncios: el dueño entra directo a los 4 pasos y empieza sus 14 días gratis 24/7.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelfServiceSignup(false);
                      showToast('Portada en modo Solo por invitación: el botón pide enlace por WhatsApp.');
                    }}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer space-y-1 ${
                      !selfServiceSignup
                        ? 'bg-[#E5B96F]/12 border-[#E5B96F]/60 text-white'
                        : 'bg-[#0B0D14] border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">Solo por invitación (pasa por WhatsApp)</span>
                      {!selfServiceSignup && (
                        <span className="text-[11px] font-mono text-[#E5B96F] font-semibold">ACTIVO</span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Bloquea el formulario libre: te escriben por WhatsApp y tú les mandas un enlace único de 1 uso.
                    </p>
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <input
                    type="text"
                    value={salesWaDraft}
                    onChange={(e) => setSalesWaDraft(e.target.value)}
                    placeholder="Tu WhatsApp de ventas (ej: +1 305 555 0148)"
                    className="flex-1 max-w-xs h-9 px-3 rounded-lg bg-[#0B0D14] border border-white/15 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-[#E5B96F]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSalesWhatsapp(salesWaDraft);
                      showToast('WhatsApp comercial actualizado en la portada.');
                    }}
                    className="h-9 px-3.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer whitespace-nowrap"
                  >
                    Guardar WhatsApp de ventas
                  </button>
                </div>

                <div className="pt-3 border-t border-white/10 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-400 mr-1">Copiar enlace para publicar:</span>
                  {(
                    [
                      ['root', 'Portada raíz /', '/'],
                      ['ig', 'Instagram', '/?utm_source=instagram'],
                      ['fb', 'Facebook', '/?utm_source=facebook'],
                      ['tt', 'TikTok', '/?utm_source=tiktok'],
                      ['wa', 'WhatsApp', '/?utm_source=whatsapp'],
                    ] as const
                  ).map(([id, label, path]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() =>
                        void handleCopy(
                          `promo-${id}`,
                          buildPublicUrl(path),
                          `Enlace promocional (${label}) copiado.`
                        )
                      }
                      className="h-8 px-2.5 rounded-md bg-[#0B0D14] hover:bg-white/[0.06] border border-white/10 text-xs text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedId === `promo-${id}` ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-[#E5B96F]" />
                      )}
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Inline Generator Form */}
              <form
                onSubmit={handleGenerateInvite}
                className="rounded-2xl bg-[#11141D] border border-white/10 p-4 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-white">
                    Generar enlace único de alta (/crear)
                  </h2>
                  <span className="text-xs text-slate-400">
                    Cada enlace solo puede usarse 1 vez y vence automáticamente
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs text-slate-400">Negocio o dueño prospecto *</label>
                    <input
                      type="text"
                      required
                      value={prospectName}
                      onChange={(e) => setProspectName(e.target.value)}
                      placeholder="Ej: Barbería Norte"
                      className="w-full h-9 px-3 rounded-lg bg-[#0B0D14] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#E5B96F]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-slate-400">WhatsApp (opcional)</label>
                    <input
                      type="text"
                      value={prospectWhatsapp}
                      onChange={(e) => setProspectWhatsapp(e.target.value)}
                      placeholder="+52 55 1234 5678"
                      className="w-full h-9 px-3 rounded-lg bg-[#0B0D14] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#E5B96F]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-slate-400">Idioma inicial</label>
                    <select
                      value={inviteLang}
                      onChange={(e) => setInviteLang(e.target.value as AppLanguage)}
                      className="w-full h-9 px-3 rounded-lg bg-[#0B0D14] border border-white/15 text-xs text-white focus:outline-none focus:border-[#E5B96F]"
                    >
                      <option value="es">Español (Stripe / Transferencia)</option>
                      <option value="pt-BR">Português (Mercado Pago / Pix)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-slate-400">Vencimiento</label>
                    <select
                      value={inviteHours}
                      onChange={(e) => setInviteHours(Number(e.target.value))}
                      className="w-full h-9 px-3 rounded-lg bg-[#0B0D14] border border-white/15 text-xs text-white focus:outline-none focus:border-[#E5B96F]"
                    >
                      <option value={24}>24 horas</option>
                      <option value={72}>72 horas (3 días)</option>
                      <option value={168}>7 días</option>
                      <option value={720}>30 días</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <input
                    type="text"
                    value={inviteNote}
                    onChange={(e) => setInviteNote(e.target.value)}
                    placeholder="Nota interna opcional (ej: Plan mensual pagado, referido por...)"
                    className="flex-1 h-9 px-3 rounded-lg bg-[#0B0D14] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#E5B96F]"
                  />
                  <button
                    type="submit"
                    className="h-9 px-4 rounded-lg bg-[#E5B96F] hover:bg-[#efc884] text-[#090A0F] font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    Generar enlace de 1 uso
                  </button>
                </div>

                {/* Immediate Delivery Strip for newly generated invite */}
                {newlyCreatedInvite &&
                  invites.some((i) => i.token === newlyCreatedInvite.token && i.status === 'available') && (
                  <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-semibold text-emerald-300">
                        Enlace listo para {newlyCreatedInvite.prospectName}
                      </p>
                      <p className="text-xs font-mono text-slate-200 truncate">
                        {buildPublicUrl(`/crear?invite=${newlyCreatedInvite.token}`)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopy(
                            `new-inv-${newlyCreatedInvite.token}`,
                            buildPublicUrl(`/crear?invite=${newlyCreatedInvite.token}`),
                            'Enlace de invitación copiado.'
                          )
                        }
                        className="h-8 px-3 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Copiar enlace
                      </button>
                      <a
                        href={buildWhatsAppHref(
                          newlyCreatedInvite.prospectWhatsapp,
                          `Hola ${newlyCreatedInvite.prospectName}, aquí tienes tu enlace único para registrar tu negocio en Turno (1 solo uso): ${buildPublicUrl(`/crear?invite=${newlyCreatedInvite.token}`)}`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-8 px-3 rounded-md bg-white/10 hover:bg-white/15 text-white font-medium text-xs flex items-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                        Enviar por WhatsApp
                      </a>
                    </div>
                  </div>
                )}
              </form>

              {/* Invite List & Filters */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center rounded-lg bg-[#11141D] border border-white/10 p-0.5 text-xs overflow-x-auto no-scrollbar">
                    {(
                      [
                        ['all', 'Todas'],
                        ['available', 'Disponibles'],
                        ['used', 'Usadas'],
                        ['inactive', 'Vencidas / Revocadas'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setInviteFilter(key)}
                        className={`h-8 px-2.5 rounded-md cursor-pointer ${
                          inviteFilter === key
                            ? 'bg-white/15 text-white font-medium'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <span className="text-xs font-mono text-slate-500 tabular-nums">
                    {filteredInvites.length} invitación(es)
                  </span>
                </div>

                <div className="rounded-2xl bg-[#11141D] border border-white/10 divide-y divide-white/10 overflow-hidden">
                  {filteredInvites.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-400">
                      Aún no hay invitaciones en esta vista. Genera una arriba para entregar el formulario /crear.
                    </div>
                  ) : (
                    filteredInvites.map((inv) => {
                      const state = getEffectiveInviteState(inv, nowMs);
                      const inviteUrl = buildPublicUrl(`/crear?invite=${inv.token}`);
                      const stateStyle =
                        state === 'available'
                          ? 'text-emerald-400'
                          : state === 'used'
                            ? 'text-sky-400'
                            : state === 'revoked'
                              ? 'text-red-400'
                              : 'text-slate-500';
                      const stateLabel =
                        state === 'available'
                          ? 'Disponible'
                          : state === 'used'
                            ? 'Usada'
                            : state === 'revoked'
                              ? 'Revocada'
                              : 'Vencida';

                      return (
                        <div
                          key={inv.token}
                          className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2.5 flex-wrap">
                              <span className="text-sm font-semibold text-white">
                                {inv.prospectName}
                              </span>
                              <span className={`text-xs font-medium ${stateStyle}`}>
                                {stateLabel}
                              </span>
                              <span className="text-xs font-mono uppercase text-slate-500">
                                {inv.language}
                              </span>
                            </div>
                            <p className="text-xs text-slate-400 flex items-center gap-1.5 flex-wrap font-mono">
                              <span>{inv.token}</span>
                              <span>·</span>
                              <span className="font-sans">
                                Vence: {formatDateTimeShort(inv.expiresAt)}
                              </span>
                              {inv.usedByBusinessName && (
                                <>
                                  <span>·</span>
                                  <span className="font-sans text-sky-300">
                                    Usada por: {inv.usedByBusinessName}
                                  </span>
                                </>
                              )}
                              {inv.note && (
                                <>
                                  <span>·</span>
                                  <span className="font-sans text-slate-300">{inv.note}</span>
                                </>
                              )}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 flex-wrap shrink-0">
                            {state === 'available' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleCopy(
                                      `inv-${inv.token}`,
                                      inviteUrl,
                                      'Enlace de invitación copiado.'
                                    )
                                  }
                                  className="h-8 px-2.5 rounded-md bg-white/[0.06] hover:bg-white/10 border border-white/10 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer"
                                >
                                  {copiedId === `inv-${inv.token}` ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                  Copiar
                                </button>
                                <a
                                  href={buildWhatsAppHref(
                                    inv.prospectWhatsapp,
                                    `Hola ${inv.prospectName}, aquí tienes tu enlace único para crear tu negocio en Turno: ${inviteUrl}`
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="h-8 px-2.5 rounded-md bg-white/[0.06] hover:bg-white/10 border border-white/10 text-xs text-slate-200 flex items-center gap-1.5"
                                >
                                  <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                                  WhatsApp
                                </a>
                                <button
                                  type="button"
                                  onClick={() => navigate({ screen: 'crear', inviteToken: inv.token })}
                                  className="h-8 px-2.5 rounded-md border border-white/10 hover:bg-white/[0.05] text-xs text-slate-300 flex items-center gap-1 cursor-pointer"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  Probar
                                </button>
                                {confirmRevokeToken === inv.token ? (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        revokeBusinessInvite(inv.token);
                                        setConfirmRevokeToken(null);
                                        showToast('Invitación revocada.');
                                      }}
                                      className="h-8 px-2.5 rounded-md bg-red-500 text-white text-xs font-semibold cursor-pointer"
                                    >
                                      Revocar ya
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmRevokeToken(null)}
                                      className="h-8 px-2 rounded-md border border-white/10 text-xs text-slate-400 cursor-pointer"
                                    >
                                      No
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmRevokeToken(inv.token)}
                                    className="h-8 px-2.5 rounded-md border border-red-500/25 text-red-300 hover:bg-red-500/10 text-xs flex items-center gap-1 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    Revocar
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </section>
          )}

          {/* ==================== MODULE 3: GLOBAL PAYMENTS & HOLDS ==================== */}
          {activeTab === 'payments' && (
            <section className="space-y-5">
              {/* Sub-section A: Pending AI / Manual Payment Reviews across ALL businesses */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-white">
                    Comprobantes y pagos pendientes de revisión ({pendingPaymentAppointments.length})
                  </h2>
                </div>

                <div className="rounded-2xl bg-[#11141D] border border-white/10 divide-y divide-white/10 overflow-hidden">
                  {pendingPaymentAppointments.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-400">
                      No hay comprobantes pendientes de aprobación en ningún negocio.
                    </div>
                  ) : (
                    pendingPaymentAppointments.map((apt) => {
                      const biz = businesses.find(
                        (b) => b.id === apt.businessId || b.slug === apt.businessSlug
                      );
                      const bizLang = biz?.language ?? 'es';
                      const ai = apt.receiptVerification;
                      const showReceipt = expandedReceiptToken === apt.token;

                      return (
                        <div key={apt.token} className="p-4 space-y-3">
                          <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-mono text-[#E5B96F]">
                                  {biz?.name ?? apt.businessSlug}
                                </span>
                                <span className="text-slate-600">·</span>
                                <span className="text-sm font-semibold text-white">
                                  {apt.clientName}
                                </span>
                                <span className="text-xs font-mono text-slate-400">
                                  {apt.clientWhatsapp}
                                </span>
                              </div>
                              <p className="text-xs text-slate-300">
                                {apt.serviceName} ·{' '}
                                <span className="font-mono tabular-nums">
                                  {apt.dateISO} {formatTimeRange(apt.time, apt.endTime)}
                                </span>{' '}
                                · Monto:{' '}
                                <strong className="font-mono text-white">
                                  {formatCurrency(apt.paidAmount ?? apt.price, bizLang)}
                                </strong>
                              </p>
                              {ai && (
                                <p className="text-xs text-slate-400">
                                  IA:{' '}
                                  <span
                                    className={
                                      ai.verdict === 'verified'
                                        ? 'text-emerald-400 font-medium'
                                        : ai.verdict === 'rejected'
                                          ? 'text-red-400 font-medium'
                                          : 'text-amber-400 font-medium'
                                    }
                                  >
                                    {ai.verdict} ({Math.round(ai.confidence * 100)}%)
                                  </span>{' '}
                                  · {ai.reason}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-2 flex-wrap shrink-0">
                              {apt.receiptImage && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedReceiptToken(showReceipt ? null : apt.token)
                                  }
                                  className="h-8 px-2.5 rounded-md border border-white/15 bg-white/[0.04] hover:bg-white/10 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  {showReceipt ? 'Ocultar foto' : 'Ver comprobante'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  approvePendingPayment(apt.token, 'Super Admin (/sistema)');
                                  showToast(`Pago de ${apt.clientName} aprobado y cita confirmada.`);
                                }}
                                className="h-8 px-3 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Aprobar
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  rejectPendingPayment(apt.token, 'Super Admin (/sistema)');
                                  showToast(`Comprobante rechazado y horario liberado.`);
                                }}
                                className="h-8 px-3 rounded-md bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 font-medium text-xs flex items-center gap-1.5 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Rechazar y liberar
                              </button>
                            </div>
                          </div>

                          {showReceipt && apt.receiptImage && (
                            <div className="pt-2 border-t border-white/10 flex flex-col sm:flex-row gap-4">
                              <img
                                src={apt.receiptImage}
                                alt={`Comprobante de ${apt.clientName}`}
                                className="max-h-72 rounded-lg border border-white/10 object-contain bg-black/40"
                              />
                              {ai && (
                                <div className="text-xs text-slate-300 space-y-1.5 font-mono">
                                  <p>Banco/App: {ai.detectedBankOrApp || 'No detectado'}</p>
                                  <p>Monto detectado: {ai.detectedAmount ?? 'N/A'}</p>
                                  <p>Destinatario: {ai.detectedRecipient || 'No detectado'}</p>
                                  <p>Referencia: {ai.detectedReference || 'No detectada'}</p>
                                  {ai.redFlags.length > 0 && (
                                    <p className="text-red-300 font-sans">
                                      Alertas: {ai.redFlags.join(' · ')}
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Sub-section B: Active Payment Holds across ALL businesses */}
              <div className="space-y-3">
                <h2 className="text-sm font-semibold text-white">
                  Espacios retenidos en checkout ahora ({activeHolds.length})
                </h2>

                <div className="rounded-2xl bg-[#11141D] border border-white/10 divide-y divide-white/10 overflow-hidden">
                  {activeHolds.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-400">
                      No hay horarios retenidos esperando pago en este momento.
                    </div>
                  ) : (
                    activeHolds.map((hold) => {
                      const biz = businesses.find(
                        (b) => b.id === hold.businessId || b.slug === hold.businessSlug
                      );
                      const secs = getHoldRemainingSeconds(hold, nowMs);
                      const mm = String(Math.floor(secs / 60)).padStart(2, '0');
                      const ss = String(secs % 60).padStart(2, '0');
                      return (
                        <div
                          key={hold.id}
                          className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-mono text-[#E5B96F]">
                                {biz?.name ?? hold.businessSlug}
                              </span>
                              <span className="text-slate-600">·</span>
                              <span className="text-sm font-semibold text-white">
                                {hold.clientName}
                              </span>
                              <span className="text-xs font-mono text-amber-400 tabular-nums flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5" />
                                {mm}:{ss}
                              </span>
                            </div>
                            <p className="text-xs text-slate-400 font-mono tabular-nums">
                              {hold.dateISO} {formatTimeRange(hold.time, hold.endTime)} ·{' '}
                              <span className="font-sans">{hold.serviceName}</span>
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              forceReleasePaymentHold(hold.id);
                              showToast(`Espacio retenido de ${hold.clientName} liberado.`);
                            }}
                            className="h-8 px-3 rounded-md bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 font-medium text-xs shrink-0 cursor-pointer"
                          >
                            Liberar espacio ahora
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </section>
          )}

          {/* ==================== MODULE 4: AUDIT LOGS ==================== */}
          {activeTab === 'logs' && (
            <section className="space-y-4">
              {/* Filter Bar */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 flex-1">
                  <div className="relative min-w-[200px] flex-1 max-w-xs">
                    <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={logSearch}
                      onChange={(e) => setLogSearch(e.target.value)}
                      placeholder="Buscar evento, actor o negocio..."
                      className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#11141D] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#E5B96F]"
                    />
                  </div>

                  <select
                    value={logBizFilter}
                    onChange={(e) => setLogBizFilter(e.target.value)}
                    className="h-9 px-3 rounded-lg bg-[#11141D] border border-white/10 text-xs text-white focus:outline-none focus:border-[#E5B96F]"
                  >
                    <option value="all">Todos los negocios</option>
                    {businesses.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center rounded-lg bg-[#11141D] border border-white/10 p-0.5 text-xs overflow-x-auto">
                    {(
                      [
                        ['all', 'Todos'],
                        ['business', 'Negocios'],
                        ['invite', 'Invitaciones'],
                        ['booking', 'Citas'],
                        ['payment_ai', 'Pagos e IA'],
                        ['support', 'Soporte'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setLogCategoryFilter(key)}
                        className={`h-8 px-2.5 rounded-md whitespace-nowrap cursor-pointer ${
                          logCategoryFilter === key
                            ? 'bg-white/15 text-white font-medium'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleExportLogsCsv}
                    className="h-9 px-3 rounded-lg bg-white/[0.06] hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={handleExportLogsJson}
                    className="h-9 px-3 rounded-lg bg-white/[0.06] hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    JSON
                  </button>
                </div>
              </div>

              {/* Log Stream */}
              <div className="rounded-2xl bg-[#11141D] border border-white/10 divide-y divide-white/10 overflow-hidden">
                {filteredLogs.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-400">
                    No hay eventos registrados con estos filtros.
                  </div>
                ) : (
                  filteredLogs.map((entry) => {
                    const sevClass =
                      entry.severity === 'critical'
                        ? 'text-red-400'
                        : entry.severity === 'warning'
                          ? 'text-amber-400'
                          : 'text-slate-400';
                    const sevLabel =
                      entry.severity === 'critical'
                        ? 'CRÍTICO'
                        : entry.severity === 'warning'
                          ? 'ALERTA'
                          : 'INFO';

                    return (
                      <div
                        key={entry.id}
                        className="px-4 py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-xs hover:bg-white/[0.02]"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-slate-500 tabular-nums">
                              {formatDateTimeShort(entry.createdAt)}
                            </span>
                            <span className={`font-mono font-semibold ${sevClass}`}>
                              {sevLabel}
                            </span>
                            <span className="text-slate-500">·</span>
                            <span className="font-mono text-slate-400">{entry.category}</span>
                            {entry.businessName && (
                              <>
                                <span className="text-slate-500">·</span>
                                <span className="text-[#E5B96F] font-medium">
                                  {entry.businessName}
                                </span>
                              </>
                            )}
                          </div>
                          <p className="text-slate-200 leading-relaxed">{entry.summary}</p>
                        </div>
                        <span className="text-slate-500 shrink-0 sm:text-right">{entry.actor}</span>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          )}

          {/* ==================== MODULE: PROSPECTION RADAR & DEMOS ==================== */}
          {activeTab === 'prospects' && (
            <SystemProspectsTab
              systemToken={systemToken}
              defaultSalesWhatsapp={salesWhatsapp}
              onToast={showToast}
              onProspectsCountChange={setProspectsCount}
            />
          )}
        </main>
      </div>

      <SystemCommandPalette
        open={cmdOpen}
        onOpenChange={setCmdOpen}
        businesses={businesses}
        onSelectTab={setActiveTab}
        onEnterSupportMode={enterSupportMode}
        onDownloadBackup={handleDownloadBackup}
        onExportBusinessesCsv={handleExportBusinessesCsv}
        onExportLogsCsv={handleExportLogsCsv}
      />
    </div>
  );
}
