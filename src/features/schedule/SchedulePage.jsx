import { useState } from 'react'
import { AddMenu } from '../../components/capture/AddMenu.jsx'
import { CaptureDialog } from '../../components/capture/CaptureDialog.jsx'
import { PageHeader } from '../../components/layout/PageHeader.jsx'
import { TaskDialog } from '../../components/tasks/TaskDialog.jsx'
import { EventDialog } from '../../components/timetable/EventDialog.jsx'
import { FixedEventDialog } from '../../components/timetable/FixedEventDialog.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { useNow } from '../../hooks/useNow.js'
import { usePageTitle } from '../../hooks/usePageTitle.js'
import { useSwipe } from '../../hooks/useSwipe.js'
import { getNextExam, getWeekStart } from '../../lib/calendar.js'
import { addDays, minutesSinceMidnight, toDateKey } from '../../lib/dates.js'
import { useAppActions } from '../../state/hooks.js'
import { DayAgenda } from './components/DayAgenda.jsx'
import { DaySummary } from './components/DaySummary.jsx'
import { MonthGrid } from './components/MonthGrid.jsx'
import { ScheduleToolbar } from './components/ScheduleToolbar.jsx'
import { WeekAgenda } from './components/WeekAgenda.jsx'
import { WeekGrid } from './components/WeekGrid.jsx'
import { WeekStrip } from './components/WeekStrip.jsx'
import { useCalendarData } from './useCalendarData.js'
import { useCalendarNavigation } from './useCalendarNavigation.js'
import { useCalendarShortcuts } from './useCalendarShortcuts.js'

const SLIDE = { 1: 'motion-safe:animate-slide-next', '-1': 'motion-safe:animate-slide-prev', 0: 'motion-safe:animate-fade-in' }

export function SchedulePage() {
  usePageTitle('My Schedule')
  const now = useNow()
  const today = toDateKey(now)
  const nowMinutes = minutesSinceMidnight(now)
  const { view, date, direction, isWide, setView, selectDate, step, goToday } = useCalendarNavigation(today)
  const data = useCalendarData({ today, nowMinutes })
  const { toggleTask } = useAppActions()
  const [dialog, setDialog] = useState({ type: null, item: null })
  const closeDialog = () => setDialog({ type: null, item: null })

  useCalendarShortcuts({ onToday: goToday, onStep: step, onView: setView })
  const swipeRange = useSwipe({ onSwipeLeft: () => step(1), onSwipeRight: () => step(-1) })
  const swipeWeek = useSwipe({ onSwipeLeft: () => selectDate(addDays(date, 7)), onSwipeRight: () => selectDate(addDays(date, -7)) })

  /** Open the editor behind a timeline item: the class, the exam or event, or the task. */
  const openItem = (item) => {
    if (item.kind === 'task') {
      const task = data.tasks.find((candidate) => candidate.id === item.taskId)
      if (task) setDialog({ type: 'task', item: task })
    } else if (item.kind === 'event') {
      const event = data.events.find((candidate) => candidate.id === item.refId)
      if (event) setDialog({ type: 'event', item: event })
    } else {
      const fixedEvent = data.fixedEvents.find((candidate) => candidate.id === item.refId)
      if (fixedEvent) setDialog({ type: 'fixed', item: fixedEvent })
    }
  }
  const openEvent = (event) => setDialog({ type: 'event', item: event })
  const editTask = (task) => setDialog({ type: 'task', item: task })
  const openDay = (dateKey) => selectDate(dateKey, 'day')

  const plan = view === 'week' ? null : data.getDayPlan(date)
  const rangeKey = view === 'month' ? date.slice(0, 7) : view === 'week' ? getWeekStart(date) : date
  const agendaProps = { today, nowMinutes, onOpenItem: openItem, onOpenEvent: openEvent, onEditTask: editTask, onToggleTask: toggleTask }

  return (
    <div className="space-y-5">
      <PageHeader
        title="My Schedule"
        description="Classes, exams, events and planned tasks in one calendar, with the free time in between."
        actions={
          <AddMenu types={['task', 'event', 'class']} onSelect={(type) => setDialog({ type: type === 'class' ? 'fixed' : type, item: null })} />
        }
      />

      <ScheduleToolbar
        view={view}
        date={date}
        isShowingToday={date === today}
        onToday={goToday}
        onStep={step}
        onViewChange={setView}
      />

      {view === 'day' && (
        <>
          <div {...swipeWeek}>
            <WeekStrip date={date} today={today} getMarkers={data.getMarkers} onSelect={selectDate} />
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div key={rangeKey} {...swipeRange} className={SLIDE[direction]}>
              <DayAgenda dateKey={date} plan={plan} {...agendaProps} />
            </div>
            <DaySummary summary={plan.summary} nextExam={getNextExam(data.events, today)} today={today} onOpenEvent={openEvent} />
          </div>
        </>
      )}

      {view === 'week' && (
        <div key={rangeKey} {...swipeRange} className={SLIDE[direction]}>
          {isWide ? (
            <WeekGrid
              date={date}
              today={today}
              nowMinutes={nowMinutes}
              getDayPlan={data.getDayPlan}
              dayStart={data.dayStart}
              dayEnd={data.dayEnd}
              onOpenItem={openItem}
              onOpenEvent={openEvent}
              onOpenDay={openDay}
            />
          ) : (
            <WeekAgenda date={date} today={today} getDayPlan={data.getDayPlan} onOpenItem={openItem} onOpenEvent={openEvent} onOpenDay={openDay} />
          )}
        </div>
      )}

      {view === 'month' && (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div key={rangeKey} {...swipeRange} className={SLIDE[direction]}>
            <MonthGrid date={date} today={today} getMarkers={data.getMarkers} onSelect={selectDate} />
          </div>
          <DayAgenda
            key={date}
            dateKey={date}
            plan={plan}
            {...agendaProps}
            action={
              <Button size="sm" onClick={() => openDay(date)} className="h-10 md:h-8">
                Open day
              </Button>
            }
          />
        </div>
      )}

      <TaskDialog isOpen={dialog.type === 'task'} task={dialog.item} defaults={{ dueDate: date }} onClose={closeDialog} />
      <EventDialog isOpen={dialog.type === 'event'} event={dialog.item} defaultDate={date} onClose={closeDialog} />
      <FixedEventDialog isOpen={dialog.type === 'fixed'} fixedEvent={dialog.item} defaultStartDate={date} onClose={closeDialog} />
      <CaptureDialog
        isOpen={dialog.type === 'photo' || dialog.type === 'file'}
        mode={dialog.type === 'file' ? 'file' : 'photo'}
        onClose={closeDialog}
      />
    </div>
  )
}
