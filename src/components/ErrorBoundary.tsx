import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

function isPortugueseFallback(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const saved = window.localStorage.getItem('turno_lang_v1');
    if (saved === 'pt-BR') return true;
    if (saved === 'es') return false;
  } catch {
    // ignore
  }
  return (window.navigator?.language || '').toLowerCase().startsWith('pt');
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const isPt = isPortugueseFallback();
    let message =
      error?.message ||
      (isPt ? 'Erro inesperado na aplicação.' : 'Error inesperado en la aplicación.');
    try {
      const parsed = JSON.parse(message);
      if (parsed && typeof parsed.error === 'string') {
        message = isPt
          ? `Erro de acesso aos dados (${parsed.operationType || 'operação'}): ${parsed.error}`
          : `Error de acceso a datos (${parsed.operationType || 'operación'}): ${parsed.error}`;
      }
    } catch {
      // Plain error message
    }
    return { hasError: true, errorMessage: message };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ErrorBoundary caught error:', error, info);
  }

  handleReload = () => {
    this.setState({ hasError: false, errorMessage: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      const isPt = isPortugueseFallback();
      return (
        <div className="min-h-screen bg-[#0D0F17] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-xl bg-[#141722] border border-white/10 p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-base font-semibold text-white">
                  {isPt ? 'Algo deu errado' : 'Algo salió mal'}
                </h1>
                <p className="text-xs text-slate-400">
                  {isPt
                    ? 'Ocorreu um erro ao carregar esta tela.'
                    : 'Ocurrió un error al cargar esta pantalla.'}
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-300 bg-black/30 border border-white/10 rounded-lg p-3 font-mono break-words">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              {isPt ? 'Recarregar aplicativo' : 'Recargar aplicación'}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
