'use client';

import { useEffect } from 'react';
import { X } from 'lucide-react';
import { BAND_COLORS } from '@/lib/scoring';
import { useNavigation } from '@/lib/context/NavigationContext';
import { ui } from '@/lib/utils/i18n';
import { cn } from '@/lib/utils/cn';

interface ToastProps {
  message: string;
  type?: 'success' | 'info' | 'error';
  duration?: number;
  onDismiss: () => void;
  /** Something more to do, which goes with the message */
  action?: { label: string; run: () => void } | undefined;
}

const typeConfig = {
  success: { bg: 'bg-surface border-score-excellent/40', icon: '✓', color: BAND_COLORS.good },
  info:    { bg: 'bg-surface border-border-accent/40',   icon: 'ℹ', color: '#5CA4F5' },
  error:   { bg: 'bg-surface border-score-critical/40',  icon: '✕', color: BAND_COLORS.critical },
};

export function Toast({ message, type = 'success', duration = 2000, onDismiss, action }: ToastProps) {
  const { locale } = useNavigation();
  useEffect(() => {
    const timer = setTimeout(onDismiss, duration);
    return () => clearTimeout(timer);
  }, [duration, onDismiss]);

  const config = typeConfig[type];

  return (
    <div
      className={cn(
        'fixed bottom-[calc(1.5rem+var(--bottom-clear))] left-1/2 -translate-x-1/2 z-[200]',
        'w-max max-w-[calc(100vw-2rem)] flex items-center gap-3 px-4 py-3 rounded-lg border',
        'shadow-lg animate-toast-in',
        config.bg
      )}
      role="alert"
      aria-live="polite"
    >
      <span className="text-sm font-medium" style={{ color: config.color }}>
        {config.icon}
      </span>
      <span className="text-sm text-text-primary text-pretty">{message}</span>
      {action && (
        <button onClick={() => { action.run(); onDismiss(); }} data-keeps-replay className="ps-3 border-s border-border-default text-sm font-medium text-text-primary underline underline-offset-4 whitespace-nowrap">
          {action.label}
        </button>
      )}
      <button
        onClick={onDismiss}
        className="text-text-muted hover:text-text-secondary transition-colors ms-1"
        aria-label={ui('close', locale)}
      >
        <X size={14} />
      </button>
    </div>
  );
}
