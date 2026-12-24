import React, { useEffect, useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_STORAGE_KEY = 'turno_pwa_install_dismissed_v1';

export const InstallAppBanner: React.FC = () => {
  const { route, currentPath, business, language } = useApp();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIosSafari, setIsIosSafari] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return window.sessionStorage.getItem(DISMISS_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    setIsStandalone(standalone);

    const ua = window.navigator.userAgent;
    const isIos = /iPhone|iPad|iPod/i.test(ua);
    const isOtherIosBrowser = /CriOS|FxiOS|EdgiOS/i.test(ua);
    setIsIosSafari(isIos && !isOtherIosBrowser);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setIsStandalone(true);
      setDeferredPrompt(null);
      setShowIosGuide(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  useEffect(() => {
    const bizName = (business?.name || '').trim();
    let appName = 'Turno';
    if (route.screen === 'admin') {
      appName = bizName ? `Turno · ${bizName}` : 'Turno · Painel';
    } else if (route.screen === 'booking') {
      appName = bizName || 'Agendar · Turno';
    } else if (route.screen === 'magic') {
      appName = bizName ? `Meu Horário · ${bizName}` : 'Meu Horário · Turno';
    } else if (route.screen === 'sistema') {
      appName = 'Turno Sistema';
    }

    const startPath = currentPath && currentPath.startsWith('/') ? currentPath : '/';
    const manifestHref = `/manifest.webmanifest?start=${encodeURIComponent(startPath)}&name=${encodeURIComponent(appName)}`;

    const manifestLink = document.getElementById('turno-pwa-manifest') as HTMLLinkElement | null;
    if (manifestLink) {
      manifestLink.setAttribute('href', manifestHref);
    }

    const appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (appleTitle) {
      appleTitle.setAttribute('content', appName);
    }
  }, [currentPath, route.screen, business?.name]);

  const hiddenByRoute = route.screen === 'landing' || route.screen === 'crear';
  const canInstall = Boolean(deferredPrompt) || isIosSafari;

  if (isStandalone || hiddenByRoute || dismissed || !canInstall) {
    return null;
  }

  const isEs = language === 'es';

  const getPanelLabel = () => {
    if (route.screen === 'admin') return isEs ? 'Instalar tu panel' : 'Instalar seu painel';
    if (route.screen === 'sistema') return isEs ? 'Instalar Sistema' : 'Instalar Sistema';
    if (route.screen === 'magic') return isEs ? 'Guardar tu cita' : 'Salvar seu horário';
    return isEs ? 'Instalar agenda' : 'Instalar agenda';
  };

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      try {
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setDeferredPrompt(null);
        }
      } catch {
        // ignore
      }
      return;
    }
    if (isIosSafari) {
      setShowIosGuide(true);
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISS_STORAGE_KEY, '1');
    } catch {
      // ignore
    }
  };

  return (
    <>
      <div className="fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-full border border-white/[0.12] bg-[#14171D]/95 px-3 py-1.5 shadow-xl">
        <button
          type="button"
          onClick={handleInstallClick}
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#F4F4F5] hover:text-[#C9A25B] transition-colors cursor-pointer"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#C9A25B] text-[#0B0C0E]">
            {isIosSafari && !deferredPrompt ? (
              <Smartphone className="h-3.5 w-3.5" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
          </span>
          <span>{getPanelLabel()}</span>
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label={isEs ? 'Cerrar' : 'Fechar'}
          className="rounded-full p-1 text-[#8E94A0] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {showIosGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-4"
          onClick={() => setShowIosGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl border border-zinc-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-zinc-900">
                  {isEs ? 'Instalar en tu iPhone' : 'Instalar no seu iPhone'}
                </h3>
                <p className="mt-1 text-xs text-zinc-600">
                  {isEs
                    ? 'Agrega este acceso directo a tu pantalla de inicio en 2 pasos:'
                    : 'Adicione este atalho na sua tela inicial em 2 passos:'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                className="rounded-full p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ol className="mt-4 space-y-3 text-sm text-zinc-800">
              <li className="flex items-center gap-3 rounded-xl bg-zinc-50 p-3 border border-zinc-200/80">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                  1
                </span>
                <span className="flex items-center gap-1.5 flex-wrap">
                  {isEs ? 'Toca el botón' : 'Toque no botão'}
                  <span className="inline-flex items-center gap-1 rounded bg-white px-2 py-0.5 text-xs font-semibold border border-zinc-200">
                    <Share className="h-3.5 w-3.5 text-blue-600" />
                    {isEs ? 'Compartir' : 'Compartilhar'}
                  </span>
                  {isEs ? 'abajo en Safari.' : 'abaixo no Safari.'}
                </span>
              </li>
              <li className="flex items-center gap-3 rounded-xl bg-zinc-50 p-3 border border-zinc-200/80">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                  2
                </span>
                <span>
                  {isEs
                    ? 'Elige "Agregar a inicio" y toca Agregar.'
                    : 'Escolha "Adicionar à Tela de Início" e toque em Adicionar.'}
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="mt-4 w-full rounded-xl bg-zinc-900 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 transition-colors"
            >
              {isEs ? 'Entendido' : 'Entendi'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
