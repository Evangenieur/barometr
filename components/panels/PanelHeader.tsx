import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { PanelSizeButton } from '@/components/panels/PanelSize';
import { ShareButton } from '@/components/ui/ShareButton';
import { ui } from '@/lib/utils/i18n';
import type { Locale } from '@/lib/domains/types';

interface PanelHeaderProps {
  title: string;
  /** Small line above the title, e.g. the domain of an indicator */
  context?: string | undefined;
  icon?: ReactNode;
  /** Button placed before the close button */
  action?: ReactNode;
  onClose: () => void;
  locale: Locale;
}

export function PanelHeader({ title, context, icon, action, onClose, locale }: PanelHeaderProps) {
  return (
    <div className="flex items-start gap-3 ps-4 pe-3 py-3 border-b border-border-subtle flex-shrink-0">
      <div className="flex-1 min-w-0 flex items-center gap-2.5 min-h-[28px]">
        {icon}
        <div className="min-w-0">
          {context && <p className="text-xs text-text-muted">{context}</p>}
          <h2 className="text-md font-semibold text-text-primary text-balance">{title}</h2>
        </div>
        <ShareButton locale={locale} className="lg:hidden ms-auto" />
      </div>
      {action}
      <PanelSizeButton locale={locale} className="-me-2" />
      <button
        onClick={onClose}
        className="w-[28px] h-[28px] flex items-center justify-center rounded-md text-text-muted hover:text-text-primary hover:bg-elevated transition-colors flex-shrink-0"
        aria-label={ui('close', locale)}
      >
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  );
}
