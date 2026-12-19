import { AppShell } from './components/layout/AppShell.jsx'
import { DashboardPage } from './features/dashboard/DashboardPage.jsx'
import { ExpensesPage } from './features/expenses/ExpensesPage.jsx'
import { SchedulePage } from './features/schedule/SchedulePage.jsx'
import { SettingsPage } from './features/settings/SettingsPage.jsx'
import { ShoppingPage } from './features/shopping/ShoppingPage.jsx'
import { NotFoundPage } from './features/shared/NotFoundPage.jsx'
import { PlannedPage } from './features/shared/PlannedPage.jsx'
import { RouteErrorPage } from './features/shared/RouteErrorPage.jsx'
import { TasksPage } from './features/tasks/TasksPage.jsx'
import { TimetablePage } from './features/timetable/TimetablePage.jsx'

/**
 * Route tree. Exported separately from the browser router so tests can
 * mount it with a memory router.
 */
export const routes = [
  {
    path: '/',
    element: <AppShell />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'schedule', element: <SchedulePage /> },
      { path: 'tasks', element: <TasksPage /> },
      { path: 'timetable', element: <TimetablePage /> },
      { path: 'shopping', element: <ShoppingPage /> },
      { path: 'expenses', element: <ExpensesPage /> },
      { path: 'habits', element: <PlannedPage navKey="habits" /> },
      { path: 'goals', element: <PlannedPage navKey="goals" /> },
      { path: 'achievements', element: <PlannedPage navKey="achievements" /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]
