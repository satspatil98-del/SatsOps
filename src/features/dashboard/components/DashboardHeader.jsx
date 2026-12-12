import { useState } from 'react'
import { AddMenu } from '../../../components/capture/AddMenu.jsx'
import { CaptureDialog } from '../../../components/capture/CaptureDialog.jsx'
import { PageHeader } from '../../../components/layout/PageHeader.jsx'
import { TaskDialog } from '../../../components/tasks/TaskDialog.jsx'
import { EventDialog } from '../../../components/timetable/EventDialog.jsx'
import { FixedEventDialog } from '../../../components/timetable/FixedEventDialog.jsx'
import { formatLongDate, getDayPeriod, timeToMinutes } from '../../../lib/dates.js'
import { useProfile } from '../../../state/hooks.js'
import { useDashboardData } from '../useDashboardData.js'

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`

function buildSummary({ taskStats, timeline, nowMinutes }) {
  const ahead = timeline.filter((item) => item.kind !== 'task' && timeToMinutes(item.endTime) > nowMinutes)
  const examsAhead = ahead.filter((item) => item.kind === 'event' && item.eventType === 'exam').length
  const commitmentsAhead = ahead.length - examsAhead

  const parts = []
  if (taskStats.remaining > 0) parts.push(`${plural(taskStats.remaining, 'task')} left`)
  if (examsAhead > 0) parts.push(plural(examsAhead, 'exam'))
  if (commitmentsAhead > 0) parts.push(`${plural(commitmentsAhead, 'fixed commitment')} still ahead`)

  if (taskStats.total > 0 && taskStats.remaining === 0 && examsAhead === 0) {
    return 'Everything on today’s list is done. Enjoy the rest of your day.'
  }
  if (parts.length === 0) return 'A clear day. A good time to get ahead on something.'
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]
  return `You have ${list} today.`
}

export function DashboardHeader() {
  const profile = useProfile()
  const data = useDashboardData()
  const firstName = profile.name.split(' ')[0]
  const [openDialog, setOpenDialog] = useState(null)
  const closeDialog = () => setOpenDialog(null)

  return (
    <>
      <PageHeader
        eyebrow={formatLongDate(data.today)}
        title={`Good ${getDayPeriod(data.now)}, ${firstName}`}
        description={buildSummary(data)}
        actions={<AddMenu types={['task', 'event', 'class']} onSelect={setOpenDialog} />}
      />
      <TaskDialog isOpen={openDialog === 'task'} onClose={closeDialog} defaults={{ dueDate: data.today }} />
      <EventDialog isOpen={openDialog === 'event'} defaultDate={data.today} onClose={closeDialog} />
      <FixedEventDialog isOpen={openDialog === 'class'} onClose={closeDialog} />
      <CaptureDialog
        isOpen={openDialog === 'photo' || openDialog === 'file'}
        mode={openDialog === 'file' ? 'file' : 'photo'}
        onClose={closeDialog}
      />
    </>
  )
}
