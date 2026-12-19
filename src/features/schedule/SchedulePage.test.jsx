import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { pinToday } from '../../test/fakeToday.js'
import { renderApp } from '../../test/renderApp.jsx'
import { chooseAdd } from '../../test/addMenu.js'
import { createEmptyData } from '../../data/seed.js'

// Friday 11 December 2026, 09:00
pinToday()

async function renderSchedule(path = '/schedule') {
  const result = renderApp(path)
  await screen.findByRole('heading', { level: 1, name: 'My Schedule' })
  return result
}

const rangeLabel = () => screen.getByRole('heading', { level: 2, name: /2026$/ }).textContent
const search = (router) => new URLSearchParams(router.state.location.search)
const dialog = (name) => screen.getByRole('dialog', { name })
const agenda = (name) => screen.getByRole('region', { name })
const xpToNextLevel = () => Number(screen.getAllByRole('link', { name: /XP to next level/ })[0].getAttribute('aria-label').match(/(\d+) XP to next level/)[1])

describe('My Schedule on a phone', () => {
  it('opens on today’s agenda with classes, task blocks, due tasks and free time', async () => {
    await renderSchedule()
    expect(rangeLabel()).toBe('Friday, 11 December 2026')
    expect(screen.getByRole('button', { name: /^Friday 11 December, today/ }).getAttribute('aria-pressed')).toBe('true')

    const today = agenda('Friday 11 December, today')
    const strategy = within(today).getByRole('button', { name: 'Corporate Strategy, 9:00 am to 10:30 am, Class' })
    // On at 09:00, so it carries the "Now" badge.
    expect(strategy.parentElement.textContent).toMatch(/Now$/)
    expect(within(today).getByRole('button', { name: /^Update CV with summer internship impact metrics, 4:15 pm to 4:45 pm, Planned task$/ })).toBeTruthy()
    expect(within(today).getByRole('region', { name: 'Due today' }).textContent).toMatch(/Call home/)
    // 4:45 pm block + 10 min buffer → 7:00 pm block − 10 min buffer.
    expect(within(today).getByText('1h 55m free').parentElement.textContent).toMatch(/4:55 pm – 6:50 pm/)
    expect(within(screen.getByRole('region', { name: 'At a glance' })).getByText(/Business Analytics quiz/)).toBeTruthy()
  })

  it('moves by day with previous, next and Today, and keeps the date in the URL', async () => {
    const { router } = await renderSchedule()
    fireEvent.click(screen.getByRole('button', { name: 'Next day' }))
    expect(rangeLabel()).toBe('Saturday, 12 December 2026')
    expect(search(router).get('date')).toBe('2026-12-12')
    expect(search(router).get('view')).toBe('day')

    fireEvent.click(screen.getByRole('button', { name: 'Previous day' }))
    fireEvent.click(screen.getByRole('button', { name: 'Previous day' }))
    expect(rangeLabel()).toBe('Thursday, 10 December 2026')

    fireEvent.click(screen.getByRole('button', { name: 'Today' }))
    expect(rangeLabel()).toBe('Friday, 11 December 2026')
    expect(search(router).has('date')).toBe(false)
    expect(screen.getByRole('button', { name: 'Today' }).disabled).toBe(true)
  })

  it('selects a day from the week strip; past days show no free time', async () => {
    await renderSchedule()
    fireEvent.click(screen.getByRole('button', { name: /^Wednesday 9 December/ }))
    expect(rangeLabel()).toBe('Wednesday, 9 December 2026')
    const wednesday = agenda('Wednesday 9 December')
    expect(within(wednesday).getByRole('button', { name: /^Corporate Strategy, 9:00 am/ })).toBeTruthy()
    expect(within(wednesday).queryByText(/free$/)).toBeNull()
  })

  it('switches between day, week and month', async () => {
    const { router } = await renderSchedule()
    fireEvent.click(screen.getByRole('radio', { name: 'Week' }))
    expect(rangeLabel()).toBe('7 – 13 Dec 2026')
    expect(search(router).get('view')).toBe('week')
    const sunday = screen.getByRole('region', { name: 'Sunday 13 December' })
    expect(within(sunday).getByRole('button', { name: /^Guest lecture: Careers in fintech, 5:30 pm to 6:30 pm, Event$/ })).toBeTruthy()

    fireEvent.click(screen.getByRole('radio', { name: 'Month' }))
    expect(rangeLabel()).toBe('December 2026')
    const month = screen.getByRole('group', { name: 'December 2026' })
    expect(within(month).getAllByRole('button')).toHaveLength(35)

    // Selecting a date shows its agenda next to the grid.
    fireEvent.click(within(month).getByRole('button', { name: /^Tuesday 15 December 2026, .*1 exam/ }))
    const tuesday = agenda('Tuesday 15 December')
    expect(within(tuesday).getByRole('button', { name: /^Business Analytics quiz, 4:30 pm to 5:15 pm, Exam$/ })).toBeTruthy()

    fireEvent.click(within(tuesday).getByRole('button', { name: 'Open day' }))
    expect(rangeLabel()).toBe('Tuesday, 15 December 2026')
    expect(screen.getByRole('radio', { name: 'Day' }).getAttribute('aria-checked')).toBe('true')
  })

  it('opens a day from the week list', async () => {
    await renderSchedule('/schedule?view=week')
    fireEvent.click(screen.getByRole('button', { name: 'Open Monday 7 December' }))
    expect(rangeLabel()).toBe('Monday, 7 December 2026')
  })

  it('reads the view and date from the URL and ignores invalid values', async () => {
    await renderSchedule('/schedule?view=month&date=2026-12-25')
    expect(rangeLabel()).toBe('December 2026')
    expect(screen.getByRole('button', { name: /^Friday 25 December 2026/ }).getAttribute('aria-pressed')).toBe('true')
  })

  it('falls back to today’s day view for invalid URL values', async () => {
    await renderSchedule('/schedule?view=year&date=2026-02-30')
    expect(rangeLabel()).toBe('Friday, 11 December 2026')
  })

  it('supports keyboard shortcuts, except while typing or in a dialog', async () => {
    await renderSchedule()
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(rangeLabel()).toBe('Saturday, 12 December 2026')
    fireEvent.keyDown(window, { key: 'w' })
    expect(rangeLabel()).toBe('7 – 13 Dec 2026')
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(rangeLabel()).toBe('30 Nov – 6 Dec 2026')
    fireEvent.keyDown(window, { key: 'm', metaKey: true })
    expect(rangeLabel()).toBe('30 Nov – 6 Dec 2026')
    fireEvent.keyDown(window, { key: 't' })
    expect(rangeLabel()).toBe('7 – 13 Dec 2026')

    chooseAdd('Task')
    const title = within(dialog('Add task')).getByLabelText('Title')
    fireEvent.keyDown(title, { key: 'm' })
    fireEvent.keyDown(window, { key: 'd' })
    expect(rangeLabel()).toBe('7 – 13 Dec 2026')
  })

  it('moves the view switch with the arrow keys without changing the date', async () => {
    await renderSchedule()
    const day = screen.getByRole('radio', { name: 'Day' })
    day.focus()
    fireEvent.keyDown(day, { key: 'ArrowRight' })
    expect(screen.getByRole('radio', { name: 'Week' }).getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Week' }))
    expect(rangeLabel()).toBe('7 – 13 Dec 2026')
  })

  it('changes day with a horizontal swipe and ignores vertical scrolls', async () => {
    await renderSchedule()
    const today = agenda('Friday 11 December, today')
    fireEvent.touchStart(today, { touches: [{ clientX: 40, clientY: 300 }] })
    fireEvent.touchEnd(today, { changedTouches: [{ clientX: 60, clientY: 500 }] })
    expect(rangeLabel()).toBe('Friday, 11 December 2026')

    fireEvent.touchStart(today, { touches: [{ clientX: 300, clientY: 300 }] })
    fireEvent.touchEnd(today, { changedTouches: [{ clientX: 120, clientY: 320 }] })
    expect(rangeLabel()).toBe('Saturday, 12 December 2026')
  })

  it('opens the right editor for a class, an exam and a planned task', async () => {
    await renderSchedule()
    fireEvent.click(screen.getByRole('button', { name: /^Corporate Strategy, 9:00 am/ }))
    expect(within(dialog('Edit class or commitment')).getByLabelText('Name').value).toBe('Corporate Strategy')
    fireEvent.click(within(dialog('Edit class or commitment')).getByRole('button', { name: 'Cancel' }))

    fireEvent.click(screen.getByRole('button', { name: /^Read 20 pages of current book, 10:00 pm/ }))
    expect(within(dialog('Edit task')).getByLabelText('Title').value).toBe('Read 20 pages of current book')
    fireEvent.click(within(dialog('Edit task')).getByRole('button', { name: 'Cancel' }))

    fireEvent.click(screen.getByRole('button', { name: /^Next exam/ }))
    expect(within(dialog('Edit exam or event')).getByLabelText('Name').value).toBe('Business Analytics quiz')
  })

  it('completes a planned task from the agenda and awards XP', async () => {
    await renderSchedule()
    const before = xpToNextLevel()
    const checkbox = screen.getByRole('checkbox', { name: 'Mark “Update CV with summer internship impact metrics” as done' })
    fireEvent.click(checkbox)
    await waitFor(() => expect(xpToNextLevel()).toBe(before - 25))
    expect(screen.getByRole('checkbox', { name: 'Mark “Update CV with summer internship impact metrics” as not done' }).checked).toBe(true)
  })

  it('adds a task due on the selected date', async () => {
    await renderSchedule('/schedule?view=day&date=2026-12-14')
    chooseAdd('Task')
    expect(within(dialog('Add task')).getByLabelText(/Due date/).value).toBe('2026-12-14')
  })
})

describe('Weekly classes start on their first day', () => {
  const lowerBody = (name) => within(agenda(name)).queryAllByRole('button', { name: /^Lower body/ })

  async function addGym(router, firstDay) {
    chooseAdd('Class')
    const form = dialog('Add class or commitment')
    fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'Lower body' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Saturday' }))
    fireEvent.change(within(form).getByLabelText('Starts'), { target: { value: '18:00' } })
    fireEvent.change(within(form).getByLabelText('Ends'), { target: { value: '20:00' } })
    if (firstDay) fireEvent.change(within(form).getByLabelText('First day'), { target: { value: firstDay } })
    fireEvent.click(within(form).getByRole('button', { name: 'Add to timetable' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add class or commitment' })).toBeNull())
  }

  it('a new class starts on the day being viewed and never shows in the weeks before', async () => {
    const { router } = await renderSchedule('/schedule?view=day&date=2026-12-07')
    chooseAdd('Class')
    expect(within(dialog('Add class or commitment')).getByLabelText('First day').value).toBe('2026-12-07')
    fireEvent.click(within(dialog('Add class or commitment')).getByRole('button', { name: 'Cancel' }))
    await addGym(router)

    await router.navigate('/schedule?view=day&date=2026-12-12')
    expect(await screen.findByRole('region', { name: 'Saturday 12 December' })).toBeTruthy()
    expect(lowerBody('Saturday 12 December')).toHaveLength(1)
    await router.navigate('/schedule?view=day&date=2026-12-05')
    expect(await screen.findByRole('region', { name: 'Saturday 5 December' })).toBeTruthy()
    expect(lowerBody('Saturday 5 December')).toHaveLength(0)
    await router.navigate('/schedule?view=day&date=2026-11-28')
    expect(await screen.findByRole('region', { name: 'Saturday 28 November' })).toBeTruthy()
    expect(lowerBody('Saturday 28 November')).toHaveLength(0)
  })

  it('a class saved without a first day says so, and an earlier first day brings back the past weeks', async () => {
    // Entered today (Fri 11 Dec) before the form had a first day, though the gym started on Sat 28 Nov.
    const planner = createEmptyData()
    planner.fixedEvents.push({
      id: 'gym',
      userId: planner.profile.userId,
      createdAt: '2026-12-11T08:30:00',
      updatedAt: '2026-12-11T08:30:00',
      title: 'Lower body',
      category: 'session',
      daysOfWeek: [6],
      startTime: '18:00',
      endTime: '20:00',
      location: 'Gym',
      source: 'manual',
      sourceFile: null,
    })
    localStorage.setItem('satsops:v1', JSON.stringify(planner))
    const { router } = await renderSchedule('/schedule?view=day&date=2026-12-05')
    expect(lowerBody('Saturday 5 December')).toHaveLength(0)

    await router.navigate('/schedule?view=day&date=2026-12-12')
    fireEvent.click((await screen.findAllByRole('button', { name: /^Lower body/ }))[0])
    let form = dialog('Edit class or commitment')
    expect(within(form).getByLabelText('First day').value).toBe('2026-12-11')
    expect(within(form).getByText(/saved without a first day, so it shows from 11 Dec 2026, the day you added it/)).toBeTruthy()
    fireEvent.change(within(form).getByLabelText('First day'), { target: { value: '2026-11-28' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit class or commitment' })).toBeNull())

    for (const [date, name] of [
      ['2026-12-05', 'Saturday 5 December'],
      ['2026-11-28', 'Saturday 28 November'],
    ]) {
      await router.navigate(`/schedule?view=day&date=${date}`)
      expect(await screen.findByRole('region', { name })).toBeTruthy()
      expect(lowerBody(name)).toHaveLength(1)
    }
    await router.navigate('/schedule?view=day&date=2026-11-21')
    expect(await screen.findByRole('region', { name: 'Saturday 21 November' })).toBeTruthy()
    expect(lowerBody('Saturday 21 November')).toHaveLength(0)

    await router.navigate('/schedule?view=day&date=2026-11-28')
    fireEvent.click((await screen.findAllByRole('button', { name: /^Lower body/ }))[0])
    form = dialog('Edit class or commitment')
    expect(within(form).getByLabelText('First day').value).toBe('2026-11-28')
    expect(within(form).queryByText(/saved without a first day/)).toBeNull()
  })

  it('the first day can be moved, and a last day ends it', async () => {
    const { router } = await renderSchedule()
    await addGym(router, '2026-12-19')

    await router.navigate('/schedule?view=day&date=2026-12-12')
    expect(await screen.findByRole('region', { name: 'Saturday 12 December' })).toBeTruthy()
    expect(lowerBody('Saturday 12 December')).toHaveLength(0)

    await router.navigate('/schedule?view=day&date=2026-12-19')
    fireEvent.click((await screen.findAllByRole('button', { name: /^Lower body/ }))[0])
    const form = dialog('Edit class or commitment')
    expect(within(form).getByLabelText('First day').value).toBe('2026-12-19')
    fireEvent.change(within(form).getByLabelText(/^Last day/), { target: { value: '2026-12-26' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit class or commitment' })).toBeNull())

    await router.navigate('/schedule?view=day&date=2026-12-26')
    expect(await screen.findByRole('region', { name: 'Saturday 26 December' })).toBeTruthy()
    expect(lowerBody('Saturday 26 December')).toHaveLength(1)
    await router.navigate('/schedule?view=day&date=2027-01-02')
    expect(await screen.findByRole('region', { name: 'Saturday 2 January' })).toBeTruthy()
    expect(lowerBody('Saturday 2 January')).toHaveLength(0)
  })
})

describe('My Schedule on a tablet or desktop', () => {
  const originalMatchMedia = window.matchMedia
  beforeEach(() => {
    window.matchMedia = (query) => ({
      matches: query.includes('min-width'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })
  })
  afterEach(() => {
    window.matchMedia = originalMatchMedia
  })

  it('opens on the week grid with day headers, all-day chips and blocks', async () => {
    await renderSchedule()
    expect(rangeLabel()).toBe('7 – 13 Dec 2026')
    const week = screen.getByRole('region', { name: 'Week' })
    expect(within(week).getAllByRole('button', { name: /^Corporate Strategy, 9:00 am to 10:30 am, Class$/ })).toHaveLength(3)
    expect(within(week).getByRole('button', { name: /^Guest lecture: Careers in fintech, 5:30 pm/ })).toBeTruthy()
    expect(within(week).getByRole('button', { name: '1 task due on Friday 11 December' })).toBeTruthy()

    fireEvent.click(within(week).getByRole('button', { name: 'Open Sunday 13 December' }))
    expect(rangeLabel()).toBe('Sunday, 13 December 2026')
  })
})
