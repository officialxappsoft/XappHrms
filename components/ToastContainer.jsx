'use client';
import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { subscribeToasts } from '@/lib/toast';

export default function ToastContainer() {
  const [items, setItems] = useState([]);

  useEffect(() => {
    return subscribeToasts((toastItem) => {
      setItems((prev) => [...prev.slice(-3), { ...toastItem, leaving: false }]);

      setTimeout(() => {
        setItems((prev) =>
          prev.map((x) => (x.id === toastItem.id ? { ...x, leaving: true } : x))
        );
        setTimeout(() => {
          setItems((prev) => prev.filter((x) => x.id !== toastItem.id));
        }, 220);
      }, toastItem.duration);
    });
  }, []);

  function dismiss(id) {
    setItems((prev) => prev.map((x) => (x.id === id ? { ...x, leaving: true } : x)));
    setTimeout(() => {
      setItems((prev) => prev.filter((x) => x.id !== id));
    }, 200);
  }

  if (!items.length) return null;

  return (
    <div className="toast-stack" aria-live="polite" aria-atomic="true">
      {items.map((item) => {
        const Icon =
          item.type === 'success' ? CheckCircle2 : item.type === 'error' ? AlertCircle : Info;
        return (
          <div
            key={item.id}
            className={`toast toast-${item.type}${item.leaving ? ' toast-leaving' : ''}`}
            role="status"
          >
            <div className="toast-icon">
              <Icon size={18} />
            </div>
            <div className="toast-body">
              {item.title && <div className="toast-title">{item.title}</div>}
              <div className="toast-msg">{item.message}</div>
            </div>
            <button
              type="button"
              className="toast-close"
              onClick={() => dismiss(item.id)}
              aria-label="Dismiss notification"
            >
              <X size={14} />
            </button>
            <span
              className="toast-progress"
              style={{ animationDuration: `${item.duration}ms` }}
            />
          </div>
        );
      })}
    </div>
  );
}
