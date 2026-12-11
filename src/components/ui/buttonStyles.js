import { cn } from '../../lib/cn.js'

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-[background-color,color,border-color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50'

const VARIANTS = {
  primary: 'bg-brand-600 text-white shadow-card hover:bg-brand-700',
  secondary: 'border border-line bg-surface text-ink shadow-card hover:bg-surface-hover hover:border-line-strong',
  ghost: 'text-ink-muted hover:bg-surface-hover hover:text-ink',
  danger: 'bg-rose-600 text-white shadow-card hover:bg-rose-700',
}

const SIZES = {
  sm: 'h-8 px-3 text-[13px]',
  md: 'h-9 px-3.5 text-sm',
}

/** Class names for a button-styled element (also used for <Link>s that look like buttons). */
export function buttonClasses({ variant = 'secondary', size = 'md', className } = {}) {
  return cn(BASE, VARIANTS[variant], SIZES[size], className)
}
