const listeners = new Set();
let seq = 1;

function emit(type, message, title = '', duration = 3800) {
  if (!message) return;
  const item = {
    id: `${Date.now()}-${seq++}`,
    type,
    title,
    message: String(message),
    duration,
  };
  listeners.forEach((fn) => fn(item));
  return item.id;
}

export function subscribeToasts(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export const toast = {
  success: (message, title = 'Success', duration = 3800) => emit('success', message, title, duration),
  error: (message, title = 'Action Failed', duration = 4500) => emit('error', message, title, duration),
  info: (message, title = 'Notice', duration = 3400) => emit('info', message, title, duration),
};
