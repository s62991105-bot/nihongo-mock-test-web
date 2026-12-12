import { Component, type ReactNode } from 'react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import './index.css';
import App from './App.tsx';

interface CrashScreenProps {
  kind: string;
  message: string;
  details?: string;
}

function CrashScreen({ kind, message, details = '' }: CrashScreenProps) {
  const report = [`Type: ${kind}`, `Message: ${message}`, details].filter(Boolean).join('\n\n');
  return (
    <div className="min-h-screen bg-slate-50 p-4 text-slate-900">
      <div className="mx-auto max-w-2xl space-y-3 rounded-2xl border border-red-200 bg-white p-4 shadow-sm">
        <h1 className="text-base font-extrabold text-red-700">App error</h1>
        <p className="text-xs text-slate-600">অ্যাপ বন্ধ না করে error-টা এখানে দেখাচ্ছে। Screenshot/copy করে পাঠান।</p>
        <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap break-words rounded-xl bg-slate-100 p-3 text-[10px] leading-relaxed text-slate-800">
          {report || 'Unknown error'}
        </pre>
      </div>
    </div>
  );
}

let root: Root | null = null;

function renderCrash(kind: string, message: string, details = '') {
  try {
    root?.render(<CrashScreen kind={kind} message={message || 'Unknown error'} details={details} />);
  } catch {
    // If React itself cannot render the diagnostic screen, keep the app alive.
  }
}

class CrashBoundary extends Component<{ children: ReactNode }, { error: Error | null; componentStack: string }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { error: null, componentStack: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(_error: Error, info: { componentStack?: string }) {
    this.setState({ componentStack: info.componentStack ?? '' });
  }

  render() {
    if (this.state.error) {
      return (
        <CrashScreen
          kind="React render error"
          message={this.state.error.message || 'Unknown render error'}
          details={[this.state.error.stack, this.state.componentStack].filter(Boolean).join('\n\n')}
        />
      );
    }
    return this.props.children;
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  root = createRoot(rootEl);

  window.addEventListener('error', (event) => {
    const error = event.error instanceof Error ? event.error : null;
    renderCrash(
      'JavaScript error',
      event.message || error?.message || 'Unknown error',
      error?.stack || `${event.filename}:${event.lineno}:${event.colno}`
    );
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const message = reason instanceof Error ? reason.message : String(reason ?? 'Unknown rejection');
    const details = reason instanceof Error ? reason.stack : '';
    renderCrash('Unhandled promise rejection', message, details ?? '');
  });

  root.render(
    <StrictMode>
      <CrashBoundary>
        <App />
      </CrashBoundary>
    </StrictMode>
  );
}
