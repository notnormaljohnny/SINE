import type { useOfflineStatus } from './useOfflineStatus';

const messages = {
  development: 'Offline režim je dostupný v produkčním sestavení.',
  unsupported:
    'Tento kontext nepodporuje offline režim. Použij HTTPS nebo localhost.',
  preparing: 'Připravuji offline režim…',
  ready: 'Offline režim je připraven.',
  failed:
    'Offline režim se nepodařilo připravit. Zkontroluj připojení a znovu otevři aplikaci.',
};

export default function OfflineStatus({
  status,
  waiting,
}: ReturnType<typeof useOfflineStatus>) {
  return (
    <div className="offline-status" role="status" data-offline={status}>
      <p>{messages[status]}</p>
      {waiting && (
        <p>
          Nová verze je připravena. Aktivuje se po zavření všech otevřených
          karet SINE a novém otevření.
        </p>
      )}
    </div>
  );
}
