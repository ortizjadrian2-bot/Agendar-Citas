import type { ReactNode } from 'react';
import { Drawer } from 'vaul';

interface MobileDrawerSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  maxWidthClass?: string;
  children: ReactNode;
}

/**
 * Touch-friendly bottom sheet powered by vaul (iOS/Android feel on mobile,
 * clean elevated drawer on desktop).
 */
export function MobileDrawerSheet({
  open,
  onOpenChange,
  title,
  maxWidthClass = 'max-w-2xl',
  children,
}: MobileDrawerSheetProps) {
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs" />
        <Drawer.Content
          className={`fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[92dvh] w-full ${maxWidthClass} flex-col rounded-t-3xl border border-white/15 bg-[#11141D] text-slate-100 shadow-2xl outline-none`}
        >
          <div className="mx-auto mt-3 mb-1.5 h-1.5 w-12 shrink-0 rounded-full bg-white/20" />
          {title && <Drawer.Title className="sr-only">{title}</Drawer.Title>}
          <div className="overflow-y-auto px-5 pb-6 pt-2">{children}</div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
