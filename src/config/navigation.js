import {
  CalendarClock,
  CalendarDays,
  Flame,
  LayoutDashboard,
  ListChecks,
  Repeat,
  Settings,
  ShoppingCart,
  Target,
  Trophy,
} from 'lucide-react'

/**
 * Single source of truth for navigation and page metadata.
 * `isAvailable: false` pages render the "planned" state described by `planned`.
 */
export const NAV_ITEMS = Object.freeze([
  {
    key: 'dashboard',
    label: 'Dashboard',
    path: '/',
    icon: LayoutDashboard,
    section: 'plan',
    isAvailable: true,
  },
  {
    key: 'schedule',
    label: 'My Schedule',
    path: '/schedule',
    icon: CalendarDays,
    section: 'plan',
    isAvailable: true,
    phase: 3,
    description: 'Your day and week, planned around fixed commitments.',
    planned: [
      'Calendar with day, week and month views, and a swipeable agenda on phones',
      'Free time between commitments, and Plan my day to fit tasks into it',
      'Add from file: PDF, Excel, CSV or Word timetables, updated by re-uploading',
      'Export to Google or Apple Calendar, and a shareable “My week” card',
    ],
  },
  {
    key: 'tasks',
    label: 'Tasks',
    path: '/tasks',
    icon: ListChecks,
    section: 'plan',
    isAvailable: true,
    phase: 2,
    description: 'Every personal and professional task in one place.',
    planned: [
      'Create, edit and delete tasks with due dates and time estimates',
      'Four priority levels with smart sorting',
      'Filter by category, status and due date',
      'XP for every completed task',
    ],
  },
  {
    key: 'timetable',
    label: 'Fixed Timetable',
    path: '/timetable',
    icon: CalendarClock,
    section: 'plan',
    isAvailable: true,
    phase: 2,
    description: 'The recurring commitments your week is built around.',
    planned: [
      'Weekly grid of classes, shifts and recurring meetings',
      'Manual entry with days, times and locations',
      'Upload from PDF, Excel or an image (Phase 7)',
      'Review-and-confirm step before anything is saved',
    ],
  },
  {
    key: 'shopping',
    label: 'Cart Compass',
    path: '/shopping',
    icon: ShoppingCart,
    section: 'plan',
    isAvailable: true,
  },
  {
    key: 'expenses',
    label: 'Burn Rate',
    path: '/expenses',
    icon: Flame,
    section: 'plan',
    isAvailable: true,
  },
  {
    key: 'habits',
    label: 'Habit Tracker',
    path: '/habits',
    icon: Repeat,
    section: 'grow',
    isAvailable: false,
    phase: 4,
    description: 'Small daily actions, tracked with streaks.',
    planned: [
      'Daily, weekday and n-times-a-week habits',
      'Streaks, history heatmap and completion rate',
      'Streak bonuses at 7 and 30 days',
      'Check in from here or straight from the dashboard',
    ],
  },
  {
    key: 'goals',
    label: 'Goals',
    path: '/goals',
    icon: Target,
    section: 'grow',
    isAvailable: false,
    phase: 4,
    description: 'Long-term outcomes broken into milestones.',
    planned: [
      'Goals with target dates and milestones',
      'Link tasks and habits to the goals they serve',
      'Progress calculated from milestones',
      'XP for every milestone reached',
    ],
  },
  {
    key: 'achievements',
    label: 'Achievements',
    path: '/achievements',
    icon: Trophy,
    section: 'grow',
    isAvailable: false,
    phase: 5,
    description: 'Your level, rank and badges.',
    planned: [
      'Full badge collection with bronze, silver and gold tiers',
      'Automatic unlocking as you hit milestones',
      'XP history and rank progression',
      'Level-up moments with a summary of what you achieved',
    ],
  },
  {
    key: 'settings',
    label: 'Settings',
    path: '/settings',
    icon: Settings,
    section: 'system',
    isAvailable: true,
  },
])

export const NAV_SECTIONS = Object.freeze([
  { key: 'plan', label: 'Plan' },
  { key: 'grow', label: 'Grow' },
])

export function getNavItem(key) {
  return NAV_ITEMS.find((item) => item.key === key)
}

/**
 * Whether an area is built (`isAvailable`). Until it is, it stays out of the
 * menu, and the parts of other pages that belong to it (the dashboard's Habits
 * card, goals, badges) stay hidden too, so nothing shows "coming soon".
 * Its page still answers its address, with the planned state.
 */
export function isFeatureAvailable(key) {
  return getNavItem(key)?.isAvailable === true
}

/** The built areas in one menu section. */
export function getMenuItems(sectionKey) {
  return NAV_ITEMS.filter((item) => item.section === sectionKey && item.isAvailable)
}
