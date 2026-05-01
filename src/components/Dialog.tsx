import { type ReactNode } from "react";
export function Dialog({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50" onClick={onClose}>
      <div className="bg-white rounded p-6 max-w-md w-full" onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}
