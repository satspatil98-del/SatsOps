import { useState } from 'react'
import { CalendarPlus, Plus, ScanText } from 'lucide-react'
import { CaptureDialog } from '../../components/capture/CaptureDialog.jsx'
import { PageHeader } from '../../components/layout/PageHeader.jsx'
import { Button } from '../../components/ui/Button.jsx'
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
          <>
            <Button icon={ScanText} onClick={() => setDialog({ type: 'capture' })}>
              From photo
            </Button>
            <Button icon={CalendarPlus} onClick={() => setDialog({ type: 'event', item: null })}>
              Add exam or event
            </Button>
            <Button variant="primary" icon={Plus} onClick={() => setDialog({ type: 'fixed', item: null })}>
              Add class
            </Button>
          </>
        }
      />

      <EventsList events={events} today={today} onEdit={(item) => setDialog({ type: 'event', item })} />
      <WeeklyTimetable
        fixedEvents={fixedEvents}
        todayWeekday={getDayOfWeek(today)}
        onEdit={(item) => setDialog({ type: 'fixed', item })}
      />

      <FixedEventDialog isOpen={dialog.type === 'fixed'} fixedEvent={dialog.item} onClose={closeDialog} />
      <EventDialog isOpen={dialog.type === 'event'} event={dialog.item} defaultDate={today} onClose={closeDialog} />
      <CaptureDialog isOpen={dialog.type === 'capture'} onClose={closeDialog} />
    </div>
  )
}
