import { CalendarDays, ShoppingCart, TrendingUp } from 'lucide-react'

/** From this width the dashboard shows every card at once; below it, one card per tab. */
export const DESKTOP_QUERY = '(min-width: 1024px)'

/** The dashboard's tabs on phones and tablets, in the order the user drew them. */
export const DASHBOARD_TABS = [
  { key: 'day', label: 'Your day', icon: CalendarDays },
  { key: 'cart', label: 'Cart Compass', icon: ShoppingCart },
  { key: 'week', label: 'This week', icon: TrendingUp },
]

export const DEFAULT_DASHBOARD_TAB = 'day'

export const isDashboardTab = (value) => DASHBOARD_TABS.some((tab) => tab.key === value)
