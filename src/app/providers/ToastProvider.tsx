/**
 * ToastProvider.tsx
 * Mounts the app's toast regions (see shared/ui/toast) and the poll that
 * offers a reload when a newer deploy is live.
 */

import { ToastRegions } from '@/shared/ui/toast';
import { useNewVersionToast } from '@/shared/hooks/useNewVersionToast';

export function ToastProvider() {
  useNewVersionToast();

  return <ToastRegions />;
}
