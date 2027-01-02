import { Hand, MoveHorizontal, Pause, Play, Share2, Trash2 } from 'lucide-react';
import { COMPARE_COLORS } from '@/lib/compare';
import { MAX_REST_S } from '@/lib/clock';
import { infoText } from '@/lib/info/infoText';
import { MAX_NOTE } from '@/lib/notes';
import { cn } from '@/lib/utils/cn';
import { ui } from '@/lib/utils/i18n';
import type { ReactNode } from 'react';
import type { Locale } from '@/lib/domains/types';

/** The keyframes on the dial, on the share button and here */
const DOT = 'w-[8px] h-[8px] rounded-full bg-[#F0445A]';

function Act({ picture, isRed = false, title, text }: { /** What there is to touch, as it looks on the map */ picture: ReactNode; isRed?: boolean; title: string; text: string }) {
  return (
    <li className="flex items-start gap-3">
      <span className={cn('relative mt-0.5 w-[36px] h-[36px] flex-shrink-0 rounded-full flex items-center justify-center text-text-primary', isRed ? 'bg-[#E5334B]' : 'bg-white/[0.08]')} aria-hidden="true">
        {picture}
      </span>
      <div className="min-w-0">
        <h4 className="text-base font-semibold text-text-primary">{title}</h4>
        <p className="text-sm text-text-secondary text-pretty">{text}</p>
      </div>
    </li>
  );
}

function Acts({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2.5 text-lg font-semibold text-text-primary">{title}</h3>
      <ul className="space-y-4">{children}</ul>
    </section>
  );
}

/** How to record moves while the years play, touch them up and send them. One Act for each thing that can be done. */
export function InfoFilm({ locale }: { locale: Locale }) {
  const tx = infoText(locale);
  return (
    <div className="space-y-6">
      <p className="text-base text-text-secondary text-pretty">{tx('filmLead')}</p>
      <Acts title={tx('filmMake')}>
        <Act isRed picture={<Play size={17} />} title={tx('filmPlay')} text={tx('filmPlayText')} />
        <Act picture={<Hand size={17} />} title={tx('filmMove')} text={tx('filmMoveText')} />
        <Act
          // Three rows of a ranking, one of them followed
          picture={<span className="flex flex-col gap-[3px]"><i className="w-[16px] h-[3px] rounded-full bg-white/30" /><i className="w-[16px] h-[4px] rounded-full bg-accent-blue" /><i className="w-[16px] h-[3px] rounded-full bg-white/30" /></span>}
          title={tx('filmFollow')}
          text={tx('filmFollowText')}
        />
        <Act
          // Two curves of the dial
          picture={<svg width="18" height="16" viewBox="0 0 18 16" fill="none" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round"><path d="M1 13l5-3 5 1 6-8" stroke={COMPARE_COLORS[0]} /><path d="M1 5l5 1 5 4 6 2" stroke={COMPARE_COLORS[1]} /></svg>}
          title={tx('filmCompare')}
          text={tx('filmCompareText')}
        />
        <Act picture={<span className="relative"><Share2 size={17} /><span className={cn(DOT, 'absolute -top-[4px] -end-[5px]')} /></span>} title={ui('share', locale)} text={tx('filmShareText')} />
      </Acts>
      <Acts title={tx('filmEdit')}>
        <Act picture={<span className={DOT} />} title={tx('filmGo')} text={tx('filmGoText')} />
        <Act picture={<span className="flex flex-col items-center gap-[1px]"><span className={DOT} /><MoveHorizontal size={17} /></span>} title={tx('filmShift')} text={tx('filmShiftText')} />
        <Act picture={<Pause size={17} />} title={tx('filmRest')} text={tx('filmRestText', { max: MAX_REST_S })} />
        <Act picture={<span className="text-[12px] font-extrabold tabular-nums">2020</span>} title={tx('filmNote')} text={tx('filmNoteText', { max: MAX_NOTE })} />
        <Act picture={<Trash2 size={17} strokeWidth={1.75} />} title={tx('filmErase')} text={tx('filmEraseText')} />
        <Act picture={<span className="flex flex-col items-center gap-[2px]"><span className={cn(DOT, '!w-[6px] !h-[6px] opacity-40')} /><span className="text-[12px] leading-none font-extrabold tabular-nums">2020</span></span>} title={tx('filmLock')} text={tx('filmLockText')} />
      </Acts>
      <p className="text-xs text-text-muted text-pretty">{tx('filmWhere')}</p>
    </div>
  );
}
