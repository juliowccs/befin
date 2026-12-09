"use client";

import { toast } from "sonner";

export interface UndoDeleteToastOptions {
  message: string;
  restoreMessage: string;
  onUndo: () => Promise<boolean>;
}

/**
 * Shows a 7-second Sonner toast with a "Desfazer" action button that restores
 * the soft-deleted entity when clicked.
 */
export function showUndoDeleteToast({
  message,
  restoreMessage,
  onUndo,
}: UndoDeleteToastOptions): void {
  toast.success(message, {
    duration: 7000,
    action: {
      label: "Desfazer",
      onClick: () => {
        void onUndo()
          .then((restored) => {
            if (restored) {
              toast.success(restoreMessage);
            }
          })
          .catch(() => {
            toast.error("Não foi possível desfazer a exclusão.");
          });
      },
    },
  });
}
