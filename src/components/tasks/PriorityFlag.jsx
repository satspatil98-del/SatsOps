import { Flag } from 'lucide-react'
import { PRIORITIES } from '../../lib/tasks.js'
import { cn } from '../../lib/cn.js'
import { PRIORITY_STYLES } from './priorityStyles.js'

export function PriorityFlag({ priority, showLabel = false, className }) {
  const { short, label } = PRIORITIES[priority]
  return (
    <span
      className={cn('inline-flex items-center gap-1 text-[12px] font-medium', PRIORITY_STYLES[priority].text, className)}
      title={`${short}: ${label} priority`}
    >
      <Flag size={12} aria-hidden="true" />
      {short}
      {showLabel && <span className="font-normal">· {label}</span>}
      <span className="sr-only">{label} priority</span>
    </span>
  )
}
