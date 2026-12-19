import { useState } from 'react'
import { AddMenu } from '../../components/capture/AddMenu.jsx'
import { CaptureDialog } from '../../components/capture/CaptureDialog.jsx'
import { PageHeader } from '../../components/layout/PageHeader.jsx'
import { usePageTitle } from '../../hooks/usePageTitle.js'
import { getDayOfWeek } from '../../lib/dates.js'
import { useEvents, useFixedEvents, useToday } from '../../state/hooks.js'
import { EventDialog } from '../../components/timetable/EventDialog.jsx'
import { EventsList } from './components/EventsList.jsx'
import { FixedEventDialog } from '../../components/timetable/FixedEventDialog.jsx'
import { WeeklyTimetable } from './components/WeeklyTimetable.jsx'

export function TimetablePage() {
  usePageTitle('Fixed Timetable')
  const today = useToday()
  const fixedEvents = useFixedEvents()
  const events = useEvents()
  const [dialog, setDialog] = useState({ type: null, item: null })
  const closeDialog = () => setDialog({ type: null, item: null })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fixed Timetable"
        description="Your recurring classes and commitments, plus one-off dates like exams. Tasks are planned around these."
        actions={
          <AddMenu types={['class', 'event']} onSelect={(type) => setDialog({ type: type === 'class' ? 'fixed' : type, item: null })} />
        }
      />

      <EventsList events={events} today={today} onEdit={(item) => setDialog({ type: 'event', item })} />
      <WeeklyTimetable
        fixedEvents={fixedEvents}
        today={today}
        todayWeekday={getDayOfWeek(today)}
        onEdit={(item) => setDialog({ type: 'fixed', item })}
      />

      <FixedEventDialog isOpen={dialog.type === 'fixed'} fixedEvent={dialog.item} onClose={closeDialog} />
      <EventDialog isOpen={dialog.type === 'event'} event={dialog.item} defaultDate={today} onClose={closeDialog} />
      <CaptureDialog
        isOpen={dialog.type === 'photo' || dialog.type === 'file'}
        mode={dialog.type === 'file' ? 'file' : 'photo'}
        onClose={closeDialog}
      />
    </div>
  )
}
