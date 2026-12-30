import { INFO_TEXT } from '@/lib/info/text';
import { fill, t } from '@/lib/utils/i18n';
import type { Locale } from '@/lib/domains/types';

export type InfoText = (key: keyof typeof INFO_TEXT, values?: Record<string, string | number>) => string;

export const infoText = (locale: Locale): InfoText => (key, values = {}) => fill(t(INFO_TEXT[key], locale), values);
