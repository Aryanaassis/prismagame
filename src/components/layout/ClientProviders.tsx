"use client";

import ProgressBarProvider from "@/components/layout/ProgressBarProvider";
import { Toaster } from "@/components/ui/toaster";

export default function ClientProviders() {
  return (
    <ProgressBarProvider>
      <Toaster />
    </ProgressBarProvider>
  );
}