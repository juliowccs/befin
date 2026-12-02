"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";

function Toaster({ ...props }: ToasterProps) {
  return (
    <Sonner
      theme="light"
      position="top-center"
      closeButton
      className="toaster group"
      toastOptions={{
        classNames: {
          toast:
            "group toast !bg-card !text-primary !border !border-border-subtle !font-sans !rounded-2xl !shadow-lg",
          success:
            "!border-emerald-500/30 [&_[data-icon]]:!text-emerald-600",
          error:
            "!bg-red-600 !text-white !border-red-700 [&_[data-description]]:!text-red-100 [&_[data-icon]]:!text-white",
          title: "!text-sm !font-semibold",
          description: "!text-xs !text-secondary",
          actionButton:
            "!rounded-xl !text-xs !font-medium !px-3 !py-1.5 cursor-pointer",
          cancelButton:
            "!rounded-xl !text-xs !font-medium !px-3 !py-1.5 cursor-pointer",
          closeButton:
            "!left-auto !right-0 !translate-x-[35%] cursor-pointer",
        },
      }}
      {...props}
    />
  );
}

export { Toaster };
