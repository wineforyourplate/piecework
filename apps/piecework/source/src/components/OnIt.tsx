import { cx } from '@/lib/ui'

/** The little "On it" tag on a task you've started and not finished. */
export function OnIt({ className }: { className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full bg-plum-tint px-2 py-px align-middle text-[12px] font-extrabold text-plum', className)}>
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-plum" aria-hidden />
      On it
    </span>
  )
}
