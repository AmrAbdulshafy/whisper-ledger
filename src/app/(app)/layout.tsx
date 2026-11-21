import { AppShell } from '@/components/layout/app-shell';
import { ModalProvider } from '@/components/modals/ModalProvider';
import { ModalManager } from '@/components/modals/ModalManager';

export default function AppGroupLayout({ children }: { children: React.ReactNode }) {
  return (
    <ModalProvider>
      <AppShell>{children}</AppShell>
      <ModalManager />
    </ModalProvider>
  );
}
