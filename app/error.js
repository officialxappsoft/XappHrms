'use client';
import { startTransition } from 'react';
import { useRouter } from 'next/navigation';

export default function ErrorBoundary({ error, reset }) {
  const router = useRouter();

  function handleRetry() {
    startTransition(() => {
      router.refresh();
      reset();
    });
  }

  return (
    <div className="wrap" style={{ maxWidth: 520, paddingTop: 48 }}>
      <div className="card" style={{ padding: 24, textAlign: 'center' }}>
        <h2 style={{ marginTop: 0 }}>Connection Issue</h2>
        <p className="note" style={{ marginBottom: 18 }}>
          {error?.message || 'Could not load this page right now. Please try again.'}
        </p>
        <div className="row" style={{ justifyContent: 'center', gap: 10 }}>
          <button type="button" className="btn" onClick={handleRetry}>
            Try Again
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => window.location.reload()}
          >
            Reload Page
          </button>
        </div>
      </div>
    </div>
  );
}
