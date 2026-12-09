import React from 'react';
import { AlertTriangle, Download, RotateCcw } from 'lucide-react';
import { LEGACY_LOCALSTORAGE_KEY } from '../storage/repository';
import { reportClientError } from '../features/observability/errorTracker';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected display error',
    };
  }

  componentDidCatch(error: Error) {
    // Non-fatal error telemetry hook; avoid crashing fallback render
    if (import.meta.env.DEV) {
      console.error('[Dhanora ErrorBoundary]', error);
    }
    void reportClientError({
      message: error?.message || 'ErrorBoundary caught UI crash',
      stack: error?.stack,
      source: 'error-boundary',
    });
  }

  handleExportEmergencyBackup = () => {
    try {
      const raw =
        typeof localStorage !== 'undefined'
          ? localStorage.getItem(LEGACY_LOCALSTORAGE_KEY)
          : null;
      const payload = raw || JSON.stringify({ exportedAt: new Date().toISOString(), note: 'No local snapshot found' });
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `dhanora-emergency-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // ignore download failure in restricted environments
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isGu =
      typeof document !== 'undefined' && document.documentElement.lang === 'gu';

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f7f4ee] p-4 text-[#18201d] dark:bg-[#0d1412] dark:text-[#f2f5f3]">
        <div
          role="alert"
          className="wdw-ledger-sheet wdw-ledger-ruled w-full max-w-md p-6 text-center sm:p-8"
        >
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FEF3C7] text-[#904d00] dark:bg-[#904d00]/35 dark:text-[#fde68a]">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="font-editorial text-2xl font-semibold text-[#003527] dark:text-[#f2f5f3]">
            {isGu ? 'આ સ્ક્રીન લોડ કરવામાં મુશ્કેલી આવી' : 'Something interrupted this screen'}
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#4a544f] dark:text-[#b7c4be]">
            {isGu
              ? 'તમારા પરિવારનો સાચવેલો હિસાબ સુરક્ષિત છે. પેજ ફરીથી લોડ કરો અથવા સ્થાનિક બેકઅપ ડાઉનલોડ કરો.'
              : 'Your saved household ledger is safe on this device. Reload the page or download a local JSON backup below.'}
          </p>
          {this.state.errorMessage && (
            <p className="mt-3 rounded-lg bg-[#f2ede3] px-3 py-2 text-[11px] text-[#4a544f] dark:bg-[#1b2925] dark:text-[#b7c4be]">
              {this.state.errorMessage}
            </p>
          )}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' });
                if (typeof window !== 'undefined') {
                  window.location.reload();
                }
              }}
              className="wdw-btn-primary inline-flex min-h-[44px] items-center gap-2 px-4 text-xs font-bold"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{isGu ? 'પેજ ફરીથી લોડ કરો' : 'Reload screen'}</span>
            </button>
            <button
              type="button"
              onClick={this.handleExportEmergencyBackup}
              className="wdw-btn-secondary inline-flex min-h-[44px] items-center gap-2 px-4 text-xs font-semibold"
            >
              <Download className="h-4 w-4" />
              <span>{isGu ? 'બેકઅપ ડાઉનલોડ કરો' : 'Download JSON backup'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
