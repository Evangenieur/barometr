import { cn } from '@/lib/utils/cn';

/** No text: the language is not known yet */
export function LoadingScreen({ className }: { className?: string }) {
  return (
    <div className={cn('w-screen h-app bg-void flex items-center justify-center', className)}>
      <div className="w-8 h-8 border-2 border-accent-blue border-t-transparent rounded-full animate-spin" />
    </div>
  );
}
