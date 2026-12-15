"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * Lightweight route transition wrapper for app layouts (Storefront, Admin, Superadmin).
 * Uses fast enter-only animation (no exit wait) so operational navigation stays snappy.
 */
interface AppPageTransitionProps {
  children: React.ReactNode;
  className?: string;
  duration?: number;
  y?: number;
}

export function AppPageTransition({
  children,
  className = "",
  duration = 0.2,
  y = 6,
}: AppPageTransitionProps) {
  const pathname = usePathname();

  return (
    <motion.div
      key={pathname}
      initial={{ opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration, ease: EASE_OUT_EXPO }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
