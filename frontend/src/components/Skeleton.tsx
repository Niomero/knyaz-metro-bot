/** Skeleton-загрузчики: показываем форму контента до его прихода. */

interface SkeletonProps {
  className?: string
  rounded?: string
}

export function Skeleton({ className = 'h-4 w-full', rounded = 'rounded-xl' }: SkeletonProps) {
  return (
    <span
      className={`block shimmer bg-surface ${rounded} ${className}`}
      aria-hidden="true"
    />
  )
}

export function PackageSkeletonGrid({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="glass rounded-card space-y-3 p-4">
          <Skeleton className="h-10 w-10" rounded="rounded-2xl" />
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-9 w-full" rounded="rounded-2xl" />
        </div>
      ))}
    </div>
  )
}

export function OrderSkeletonList({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="glass rounded-card space-y-3 p-4">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-6 w-24" rounded="rounded-full" />
          </div>
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-3 w-24" />
        </div>
      ))}
    </div>
  )
}

export function StatSkeletonGrid({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="glass rounded-card space-y-2 p-4">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-6 w-24" />
        </div>
      ))}
    </div>
  )
}
