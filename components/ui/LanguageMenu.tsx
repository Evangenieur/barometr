'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { useNavigation } from '@/lib/context/NavigationContext';
import { LOCALES, localeInfo } from '@/lib/i18n/locales';
import { cn } from '@/lib/utils/cn';
import { ui } from '@/lib/utils/i18n';

/** The code of the current language, which opens the list of languages over the map */
export function LanguageMenu({ className }: { className?: string }) {
  const { locale, setLocale } = useNavigation();
  const [isOpen, setOpen] = useState(false);
  const id = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const items = () => Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? []);

  useEffect(() => {
    if (isOpen) listRef.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
  }, [isOpen]);

  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    if (e.key === 'Escape') {
      // Closes this list only, not the panel behind it
      e.nativeEvent.stopImmediatePropagation();
      close();
      return;
    }
    if (e.key === 'Tab') {
      setOpen(false);
      return;
    }
    const all = items();
    const current = all.indexOf(document.activeElement as HTMLButtonElement);
    const next = {
      ArrowDown: (current + 1) % all.length,
      ArrowUp: (current - 1 + all.length) % all.length,
      Home: 0,
      End: all.length - 1,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    all[next]?.focus();
  };

  const label = `${ui('language', locale)}${localeInfo(locale).colon}${localeInfo(locale).name}`;

  return (
    <div className="relative" onKeyDown={handleKeyDown}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={isOpen ? id : undefined}
        aria-label={label}
        title={label}
        className={cn(className, isOpen && 'bg-white/10')}
      >
        <span className="text-xs font-medium uppercase" aria-hidden="true">{locale}</span>
      </button>

      {isOpen && (
        <>
          {/* A tap elsewhere closes the list, without touching the map */}
          <div className="fixed inset-0" onClick={close} aria-hidden="true" />
          <div
            ref={listRef}
            id={id}
            role="menu"
            aria-label={ui('language', locale)}
            className="language-menu absolute top-full end-0 mt-1 w-[184px] p-1 overflow-y-auto rounded-xl shadow-md"
          >
            {LOCALES.map(({ id: code, name, dir }) => {
              const isCurrent = code === locale;
              return (
                <button
                  key={code}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isCurrent}
                  tabIndex={-1}
                  onClick={() => {
                    setLocale(code);
                    close();
                  }}
                  className={cn(
                    'w-full h-[44px] md:h-[36px] flex items-center gap-3 px-3 rounded-lg text-start text-base transition-colors duration-100 hover:bg-white/10 active:bg-white/10 focus-visible:bg-white/10 focus-visible:outline-none',
                    isCurrent ? 'text-text-primary font-medium' : 'text-text-secondary hover:text-text-primary focus-visible:text-text-primary'
                  )}
                >
                  <span className="flex-1 min-w-0 truncate leading-[1.7]">
                    <bdi lang={code} dir={dir}>{name}</bdi>
                  </span>
                  {isCurrent && <Check size={15} className="flex-shrink-0" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
