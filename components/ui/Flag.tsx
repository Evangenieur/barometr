import { getFlagUrl } from '@/lib/utils/flags';
import { cn } from '@/lib/utils/cn';

/** Decorative: always shown next to the country name */
export function Flag({ code, className }: { code: string; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={getFlagUrl(code)}
      alt=""
      loading="lazy"
      // They come from another site: without the network, no broken image
      onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }}
      onLoad={(e) => { e.currentTarget.style.visibility = ''; }}
      className={cn('w-5 h-[14px] object-cover rounded-[2px] ring-1 ring-white/10 flex-shrink-0', className)}
    />
  );
}
