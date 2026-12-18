import { useEffect, useState } from 'react';

type Status = 'development' | 'unsupported' | 'preparing' | 'ready' | 'failed';

export function useOfflineStatus() {
  const [status, setStatus] = useState<Status>(
    !import.meta.env.PROD
      ? 'development'
      : typeof navigator !== 'undefined' &&
          'serviceWorker' in navigator &&
          globalThis.isSecureContext
        ? 'preparing'
        : 'unsupported',
  );
  const [waiting, setWaiting] = useState(false);

  useEffect(() => {
    if (
      !import.meta.env.PROD ||
      !('serviceWorker' in navigator) ||
      !globalThis.isSecureContext
    )
      return;
    let disposed = false;
    let registration: ServiceWorkerRegistration | undefined;
    let timer: ReturnType<typeof setTimeout>;
    let revision = 0;
    let pendingPort: MessagePort | undefined;
    const container = navigator.serviceWorker;
    const workers = new Set<ServiceWorker>();
    const build = document.querySelector<HTMLMetaElement>(
      'meta[name=sine-build]',
    )?.content;

    function watch(worker: ServiceWorker | null | undefined) {
      if (!worker || workers.has(worker)) return;
      workers.add(worker);
      worker.addEventListener('statechange', refresh);
    }

    function refresh() {
      if (disposed || !registration) return;
      watch(registration.installing);
      watch(registration.waiting);
      watch(registration.active);
      setWaiting(Boolean(registration.waiting && container.controller));
      const controller = container.controller;
      const attempt = ++revision;
      clearTimeout(timer);
      pendingPort?.close();
      if (!controller) {
        setStatus(registration.installing ? 'preparing' : 'failed');
        return;
      }
      const channel = new MessageChannel();
      pendingPort = channel.port1;
      function done(value: Status) {
        channel.port1.close();
        if (!disposed && attempt === revision) {
          clearTimeout(timer);
          setStatus(value);
        }
      }
      timer = setTimeout(() => done('failed'), 5000);
      channel.port1.onmessage = ({ data }) => {
        if (data?.build !== build) {
          setWaiting(true);
          done('failed');
        } else done(data.available === true ? 'ready' : 'failed');
      };
      controller.postMessage('sine-offline-status', [channel.port2]);
    }

    container.addEventListener('controllerchange', refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);
    void container
      .register(new URL('sw.js', document.baseURI), { updateViaCache: 'none' })
      .then(
        (result) => {
          if (disposed) return;
          registration = result;
          result.addEventListener('updatefound', refresh);
          refresh();
        },
        () => {
          if (!disposed) setStatus('failed');
        },
      );

    return () => {
      disposed = true;
      clearTimeout(timer);
      pendingPort?.close();
      registration?.removeEventListener('updatefound', refresh);
      for (const worker of workers)
        worker.removeEventListener('statechange', refresh);
      container.removeEventListener('controllerchange', refresh);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', refresh);
    };
  }, []);
  return { status, waiting };
}
