import { Check, Minus, PenLine, Plus } from 'lucide-react'
import { Badge } from '../ui/Badge.jsx'

const STATUS = {
  new: { label: 'New', tone: 'success', icon: Plus },
  changed: { label: 'Changed', tone: 'brand', icon: PenLine },
  unchanged: { label: 'Already saved', tone: 'neutral', icon: Check },
  removed: { label: 'Not in this upload', tone: 'danger', icon: Minus },
}

/** How a found item compares with what is already saved. */
export function ImportStatusBadge({ status }) {
  const config = STATUS[status]
  if (!config) return null
  return (
    <Badge tone={config.tone} icon={config.icon}>
      {config.label}
    </Badge>
  )
}
