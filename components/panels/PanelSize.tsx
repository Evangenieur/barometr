'use client';

import { createContext, useContext } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { ui } from '@/lib/utils/i18n';
import type { Locale } from '@/lib/domains/types';

/** Given by whatever holds a panel that can fill the screen */
export const PanelSize = createContext<{
  isFull: boolean;
  toggleFull: () => void;
  /** Steps aside for the map. false: it was in view already */
  showMap?: () => boolean;
} | null>(null);

/** Next to the close button: fills the screen, then goes back to part of it */
export function PanelSizeButton({ className, locale }: { className?: string; locale: Locale }) {
  const size = useContext(PanelSize);
  if (!size) return null;
  const Icon = size.isFull ? Minimize2 : Maximize2;
  const label = ui(size.isFull ? 'reduce' : 'enlarge', locale);
  return (
    <button
      onClick={size.toggleFull}
      className={cn('w-[28px] h-[28px] flex items-center justify-center rounded-md text-text-muted hover:text-text-primary hover:bg-elevated transition-colors flex-shrink-0', className)}
      aria-label={label}
      title={label}
    >
      <Icon size={16} aria-hidden="true" />
    </button>
  );
}
