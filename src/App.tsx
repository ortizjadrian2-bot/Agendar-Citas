import { lazy, Suspense, useEffect, useRef } from 'react';
import { Toaster } from 'sonner';
import { DemoFloatingBar } from './components/DemoFloatingBar';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InstallAppBanner } from './components/InstallAppBanner';
import { AppProvider, useApp } from './context/AppContext';
import { useViewTransition } from './hooks/useTurnoMotion';

const AdminPanelScreen = lazy(() =>
  import('./screens/AdminPanelScreen').then((m) => ({ default: m.AdminPanelScreen }))
);
const BookingLandingScreen = lazy(() =>
  import('./screens/BookingLandingScreen').then((m) => ({ default: m.BookingLandingScreen }))
);
const CreateBusinessScreen = lazy(() =>
  import('./screens/CreateBusinessScreen').then((m) => ({ default: m.CreateBusinessScreen }))
);
const LandingShowcaseScreen = lazy(() =>
  import('./screens/LandingShowcaseScreen').then((m) => ({ default: m.LandingShowcaseScreen }))
);
const MagicPassScreen = lazy(() =>
  import('./screens/MagicPassScreen').then((m) => ({ default: m.MagicPassScreen }))
);
const SystemAdminScreen = lazy(() =>
  import('./screens/SystemAdminScreen').then((m) => ({ default: m.SystemAdminScreen }))
);

function ScreenFallback() {
  return (
    <div className="min-h-dvh flex items-center justify-center bg-[#0B0C0E]">
      <div className="h-7 w-7 rounded-full border-2 border-[#C9A25B]/25 border-t-[#C9A25B] animate-spin" />
    </div>
  );
}

function AppShell() {
  const { route, business, pendingSyncCount, syncNotice, dismissSyncNotice, language } = useApp();
  const isPt = language === 'pt-BR';

  // Keep <title> synced with active language and screen
  useEffect(() => {
    const bizName = business?.name?.trim() || 'Turno';
    let nextTitle = isPt
      ? 'Turno — Automatize seus Agendamentos 24/7 e Cobre Sinal via Pix com IA'
      : 'Turno — Automatiza tus Reservas 24/7 y Cobra Anticipos con IA';
    if (route.screen === 'booking') {
      nextTitle = `${bizName} · ${isPt ? 'Agendar horário' : 'Reservar cita'} · Turno`;
    } else if (route.screen === 'admin') {
      nextTitle = `${bizName} · ${isPt ? 'Painel do Negócio' : 'Panel del Negocio'} · Turno`;
    } else if (route.screen === 'magic') {
      nextTitle = `${isPt ? 'Meu Agendamento' : 'Mi Reserva'} · ${bizName} · Turno`;
    } else if (route.screen === 'crear') {
      nextTitle = `${isPt ? 'Criar meu negócio' : 'Crear mi negocio'} · Turno`;
    } else if (route.screen === 'sistema') {
      nextTitle = `${isPt ? 'Central de Comando' : 'Puesto de Mando'} · Turno`;
    }
    document.title = nextTitle;
  }, [isPt, route.screen, business?.name]);

  // Auto-load self-hosted Umami analytics script when configured on the VPS
  useEffect(() => {
    let active = true;
    fetch('/api/public/analytics-config')
      .then((res) => (res.ok ? res.json() : null))
      .then((cfg: { umamiScriptUrl?: string; umamiWebsiteId?: string } | null) => {
        if (!active || !cfg?.umamiScriptUrl || !cfg?.umamiWebsiteId) return;
        if (document.querySelector('script[data-turno-umami="1"]')) return;
        const script = document.createElement('script');
        script.defer = true;
        script.src = cfg.umamiScriptUrl;
        script.setAttribute('data-website-id', cfg.umamiWebsiteId);
        script.setAttribute('data-turno-umami', '1');
        document.head.appendChild(script);
      })
      .catch(() => {
        // Optional analytics; ignore when offline
      });
    return () => {
      active = false;
    };
  }, []);

  const screenKey =
    route.screen === 'booking'
      ? `booking-${route.slug}-${route.rescheduleToken ?? 'new'}`
      : route.screen === 'magic'
        ? `magic-${route.token}`
        : route.screen === 'admin'
          ? `admin-${route.slug ?? 'active'}`
          : route.screen === 'crear'
            ? `crear-${route.inviteToken ?? 'direct'}-${route.skipIntro ? '1' : '0'}`
            : route.screen;

  const screenRef = useRef<HTMLDivElement | null>(null);
  useViewTransition(screenRef, screenKey, { scrollTop: true, staggerChildren: false });

  return (
    <div className="min-h-dvh text-[#F4F4F5] relative">
      <div ref={screenRef} key={screenKey}>
        <Suspense fallback={<ScreenFallback />}>
          {route.screen === 'landing' && (
            <LandingShowcaseScreen utmSource={route.utmSource} />
          )}
          {route.screen === 'sistema' && <SystemAdminScreen />}
          {route.screen === 'crear' && (
            <CreateBusinessScreen
              inviteToken={route.inviteToken}
              initialPlan={route.plan}
              skipIntro={route.skipIntro}
            />
          )}
          {route.screen === 'admin' && <AdminPanelScreen />}
          {route.screen === 'booking' && (
            <BookingLandingScreen
              rescheduleToken={route.rescheduleToken}
              startInBooking={route.startInBooking}
            />
          )}
          {route.screen === 'magic' && <MagicPassScreen token={route.token} />}
        </Suspense>
      </div>

      {(pendingSyncCount > 0 || syncNotice) && (
        <div
          role="status"
          className="fixed top-3 right-3 z-50 max-w-sm rounded-xl border border-amber-400/35 bg-[#121521]/95 backdrop-blur-md px-3.5 py-2.5 text-xs text-amber-100 shadow-xl flex items-center gap-2.5"
        >
          <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
          <span className="leading-snug">
            {syncNotice ??
              (isPt
                ? `Sem conexão · ${pendingSyncCount} agendamento(s) na fila com horário bloqueado para sincronizar automaticamente.`
                : `Sin conexión · ${pendingSyncCount} cita(s) en cola con horario bloqueado para sincronizar automáticamente.`)}
          </span>
          {syncNotice && (
            <button
              type="button"
              onClick={dismissSyncNotice}
              className="text-amber-300 hover:text-white font-semibold shrink-0 cursor-pointer"
            >
              OK
            </button>
          )}
        </div>
      )}

      <InstallAppBanner />
      <DemoFloatingBar />
      <Toaster position="top-right" richColors theme="dark" closeButton />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
