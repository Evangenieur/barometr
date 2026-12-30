'use client';

import { useRef } from 'react';
import { useTurn } from '@/lib/motion';
import { hasRaisedOrdinals, ordinalSuffix } from '@/lib/utils/format';
import type { Locale } from '@/lib/domains/types';

function put(node: Element | null, text: string) {
  if (node && node.textContent !== text) node.textContent = text;
}

interface RollingProps {
  /** null: the last figure stays, for the time it takes to fade */
  value: number | null;
  /** `isSettled`: the published figure, as opposed to one on the way to it */
  format: (value: number, isSettled: boolean) => string;
  className?: string;
}

/** A figure that turns to the next one */
export function Rolling({ value, format, className }: RollingProps) {
  const ref = useRef<HTMLSpanElement>(null);
  useTurn(value, (v, isSettled) => put(ref.current, format(v, isSettled)));
  return <span ref={ref} className={className} />;
}

/** Same, inside an SVG text */
export function RollingTspan({ value, format }: RollingProps) {
  const ref = useRef<SVGTSpanElement>(null);
  useTurn(value, (v, isSettled) => put(ref.current, format(v, isSettled)));
  return <tspan ref={ref} />;
}

export const wholeNumber = (value: number) => String(Math.round(value));
/** A year changes when it is over, like the ones of the dial */
export const wholeYear = (value: number) => String(Math.floor(value + 0.001));

/** A rank with its ordinal letters: 2e, 1er */
export function RollingRank({ rank, bare = false, locale }: { rank: number | null; /** Without letters where they are not raised */ bare?: boolean; locale: Locale }) {
  const number = useRef<HTMLSpanElement>(null);
  const suffix = useRef<HTMLElement>(null);
  const isRaised = hasRaisedOrdinals(locale);
  useTurn(rank, (v) => {
    const n = Math.round(v);
    put(number.current, String(n));
    put(suffix.current, ordinalSuffix(n, locale));
  });
  const Suffix = isRaised ? 'sup' : 'span';
  return (
    <>
      <span ref={number} />
      {(isRaised || !bare) && <Suffix ref={suffix as never} />}
    </>
  );
}
