import { addDays, toDateKey } from '../lib/dates.js'
import { HABIT_CHECK_IN_XP, STREAK_BONUSES, xpForTask } from '../lib/gamification.js'
import { getCurrentStreak } from '../lib/streaks.js'

/** Single local user until Supabase auth arrives (Phase 6). */
export const LOCAL_USER_ID = 'local-user'

export const SCHEMA_VERSION = 4

/** Total XP the sample user starts with: Level 9 (Operator), 385/500 XP to Level 10. */
const SAMPLE_TOTAL_XP = 2585

const newId = () => crypto.randomUUID()

/**
 * Realistic sample data for a second-year MBA student, generated relative to
 * `now` so the dashboard always shows a believable "today".
 */
export function createSeedData(now = new Date()) {
  const today = toDateKey(now)
  const nowIso = now.toISOString()

  /** ISO timestamp for `dateKey` at `time`, never later than `now`. */
  const at = (dateKey, time) => {
    const [hours, minutes] = time.split(':').map(Number)
    const [year, month, day] = dateKey.split('-').map(Number)
    const date = new Date(year, month - 1, day, hours, minutes)
    return new Date(Math.min(date.getTime(), now.getTime() - 60_000)).toISOString()
  }

  const base = (createdDateKey = addDays(today, -30)) => ({
    id: newId(),
    userId: LOCAL_USER_ID,
    createdAt: at(createdDateKey, '09:00'),
    updatedAt: nowIso,
  })

  // ---------------------------------------------------------------- profile
  const profile = {
    ...base(addDays(today, -45)),
    id: LOCAL_USER_ID,
    name: 'Aarav Mehta',
    occupationType: 'student',
    occupationLabel: 'MBA, Year 2',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    dayStart: '07:00',
    dayEnd: '23:00',
    theme: 'light',
    currency: 'INR',
  }

  // ------------------------------------------------- fixed weekly timetable
  // daysOfWeek: 0 = Sunday … 6 = Saturday
  const fixedEvent = (title, category, daysOfWeek, startTime, endTime, location) => ({
    ...base(addDays(today, -45)),
    title,
    category,
    daysOfWeek,
    startTime,
    endTime,
    location,
    validFrom: addDays(today, -45),
    validTo: null,
    source: 'manual',
    sourceFile: null,
  })

  const fixedEvents = [
    fixedEvent('Corporate Strategy', 'class', [1, 3, 5], '09:00', '10:30', 'Room 204'),
    fixedEvent('Business Analytics', 'class', [2, 4], '09:00', '10:30', 'Computer Lab 2'),
    fixedEvent('Marketing Management', 'class', [1, 3], '11:00', '12:30', 'Room 118'),
    fixedEvent('Operations Management', 'class', [2, 4, 5], '11:00', '12:30', 'Room 204'),
    fixedEvent('Financial Modelling Lab', 'lab', [2, 4], '14:00', '16:00', 'Computer Lab 1'),
    fixedEvent('Placement Prep Session', 'session', [5], '14:00', '15:30', 'Auditorium'),
    fixedEvent('Football practice', 'sport', [6], '17:00', '18:30', 'College ground'),
    fixedEvent('Weekly review', 'review', [0], '18:00', '18:30', 'Hostel room'),
  ]

  // ------------------------------------------------------------------ tasks
  const task = ({ title, priority, dueDate, estimatedMinutes, category, completedAt = null, notes = '' }) => ({
    ...base(addDays(dueDate, -3)),
    title,
    notes,
    priority,
    dueDate,
    estimatedMinutes,
    category,
    status: completedAt ? 'done' : 'todo',
    completedAt,
    source: 'manual',
    sourceFile: null,
  })

  const todayTasks = {
    slides: task({
      title: 'Finalise slides for the marketing case competition',
      priority: 1,
      dueDate: today,
      estimatedMinutes: 90,
      category: 'Academics',
    }),
    dcf: task({
      title: 'Revise DCF valuation for the finance mock interview',
      priority: 2,
      dueDate: today,
      estimatedMinutes: 60,
      category: 'Placements',
    }),
    cv: task({
      title: 'Update CV with summer internship impact metrics',
      priority: 2,
      dueDate: today,
      estimatedMinutes: 30,
      category: 'Placements',
    }),
    reading: task({
      title: 'Read 20 pages of current book',
      priority: 3,
      dueDate: today,
      estimatedMinutes: 20,
      category: 'Personal',
    }),
    callHome: task({
      title: 'Call home',
      priority: 4,
      dueDate: today,
      estimatedMinutes: 15,
      category: 'Personal',
    }),
    assignment: task({
      title: 'Submit Business Analytics assignment 4',
      priority: 1,
      dueDate: today,
      estimatedMinutes: 45,
      category: 'Academics',
      completedAt: at(today, '08:42'),
    }),
    messBill: task({
      title: 'Pay hostel mess bill',
      priority: 3,
      dueDate: today,
      estimatedMinutes: 10,
      category: 'Admin',
      completedAt: at(today, '08:55'),
    }),
    emailProfessor: task({
      title: 'Email Prof. Iyer about the project extension',
      priority: 2,
      dueDate: addDays(today, -1),
      estimatedMinutes: 15,
      category: 'Academics',
    }),
  }

  const upcomingTasks = [
    task({ title: 'Prepare GD notes on India’s EV policy', priority: 2, dueDate: addDays(today, 1), estimatedMinutes: 45, category: 'Placements' }),
    task({ title: 'Prep for Operations project group meeting', priority: 2, dueDate: addDays(today, 2), estimatedMinutes: 60, category: 'Academics' }),
    task({ title: 'Book train tickets for winter break', priority: 3, dueDate: addDays(today, 3), estimatedMinutes: 15, category: 'Admin' }),
    task({ title: 'Submit Operations project draft', priority: 1, dueDate: addDays(today, 5), estimatedMinutes: 120, category: 'Academics' }),
  ]

  // Completed history for the last 13 days (drives the weekly XP chart).
  const HISTORY_TITLES = [
    ['Prepare notes for Corporate Strategy class', 'Academics'],
    ['Solve 30 quantitative aptitude questions', 'Placements'],
    ['Review Business Analytics lecture recording', 'Academics'],
    ['Mock GD practice with batchmates', 'Placements'],
    ['Update placement tracker spreadsheet', 'Placements'],
    ['Summarise today’s business news editorial', 'Personal'],
    ['Laundry and room clean-up', 'Personal'],
    ['Finish Marketing case pre-read', 'Academics'],
    ['Reply to alumni mentor’s email', 'Placements'],
    ['Revise accounting ratios', 'Academics'],
    ['Pay phone bill', 'Admin'],
    ['Draft SOP for exchange programme', 'Academics'],
  ]
  const TASKS_PER_DAY = [3, 2, 4, 3, 1, 3, 2, 4, 2, 3, 3, 2, 1] // index 0 = yesterday
  const PRIORITY_CYCLE = [2, 3, 1, 4, 3, 2, 2, 3, 1, 3]
  const COMPLETION_TIMES = ['10:45', '13:10', '17:30', '21:15']

  let historyIndex = 0
  const historyTasks = TASKS_PER_DAY.flatMap((count, dayIndex) => {
    const dateKey = addDays(today, -(dayIndex + 1))
    return Array.from({ length: count }, (_, slot) => {
      const [title, category] = HISTORY_TITLES[historyIndex % HISTORY_TITLES.length]
      const priority = PRIORITY_CYCLE[historyIndex % PRIORITY_CYCLE.length]
      historyIndex += 1
      return task({
        title,
        priority,
        dueDate: dateKey,
        estimatedMinutes: [30, 45, 60, 20][slot % 4],
        category,
        completedAt: at(dateKey, COMPLETION_TIMES[slot % COMPLETION_TIMES.length]),
      })
    })
  })

  const tasks = [...Object.values(todayTasks), ...upcomingTasks, ...historyTasks]

  // ---------------------------------------------- today's planned task blocks
  const block = (taskRef, startTime, endTime) => ({
    ...base(today),
    date: today,
    startTime,
    endTime,
    kind: 'task',
    refId: taskRef.id,
  })

  const scheduleBlocks = [
    block(todayTasks.assignment, '08:00', '08:45'),
    block(todayTasks.emailProfessor, '13:00', '13:15'),
    block(todayTasks.cv, '16:15', '16:45'),
    block(todayTasks.slides, '19:00', '20:30'),
    block(todayTasks.dcf, '20:45', '21:45'),
    block(todayTasks.reading, '22:00', '22:20'),
  ]

  // ----------------------------------------------------------------- habits
  /** Check-in log: an unbroken run of `streak` days ending at `endKey`, plus scattered older days. */
  const buildLog = (endKey, streak, olderDays) => {
    const run = Array.from({ length: streak }, (_, index) => addDays(endKey, -index))
    const older = olderDays.map((offset) => addDays(endKey, -(streak + offset)))
    return [...run, ...older].sort()
  }
  const yesterday = addDays(today, -1)

  const habit = (title, icon, description, log) => ({
    ...base(addDays(today, -40)),
    title,
    icon,
    description,
    frequency: 'daily',
    targetPerPeriod: 1,
    log,
  })

  const habits = [
    habit('Morning workout', 'dumbbell', '45 minutes at the campus gym', buildLog(yesterday, 5, [2, 3, 5, 6, 7, 9, 12, 13])),
    habit('Read for 20 minutes', 'book', 'Non-course reading before bed', buildLog(today, 11, [2, 3, 4, 7, 8, 10])),
    habit('Aptitude practice', 'brain', '30 minutes of quant and logical reasoning', buildLog(yesterday, 6, [2, 3, 4, 6, 8, 9, 10, 14])),
    habit('Phone down by 11 pm', 'moon', 'No screens in the last hour of the day', buildLog(yesterday, 2, [2, 3, 5, 8, 9, 11])),
  ]

  // ------------------------------------------------------------------ goals
  const milestone = (title, doneDaysAgo = null) => ({
    id: newId(),
    title,
    isDone: doneDaysAgo !== null,
    doneAt: doneDaysAgo !== null ? at(addDays(today, -doneDaysAgo), '18:00') : null,
  })

  const goals = [
    {
      ...base(addDays(today, -60)),
      title: 'Secure a final placement offer',
      category: 'Career',
      targetDate: addDays(today, 75),
      milestones: [
        milestone('Finalise CV and cover letter', 40),
        milestone('Complete 10 mock interviews', 20),
        milestone('Shortlist 15 target companies', 9),
        milestone('Clear aptitude rounds at 5 companies'),
        milestone('Convert a final offer'),
      ],
      linkedTaskIds: [todayTasks.dcf.id, todayTasks.cv.id],
      linkedHabitIds: [habits[2].id],
    },
    {
      ...base(addDays(today, -50)),
      title: 'Run a 10K in under 60 minutes',
      category: 'Health',
      targetDate: addDays(today, 100),
      milestones: [
        milestone('Run 5K without stopping', 35),
        milestone('5K in under 30 minutes', 12),
        milestone('Complete an 8K long run'),
        milestone('10K in under 65 minutes'),
        milestone('10K in under 60 minutes'),
      ],
      linkedTaskIds: [],
      linkedHabitIds: [habits[0].id],
    },
    {
      ...base(addDays(today, -300)),
      title: 'Read 24 books this year',
      category: 'Personal growth',
      targetDate: addDays(today, 20),
      milestones: [
        milestone('6 books', 200),
        milestone('12 books', 120),
        milestone('18 books', 30),
        milestone('24 books'),
      ],
      linkedTaskIds: [todayTasks.reading.id],
      linkedHabitIds: [habits[1].id],
    },
  ]

  // ------------------------------------------------------------- XP ledger
  const xpEvent = (sourceType, sourceId, amount, reason, occurredAt) => ({
    id: newId(),
    userId: LOCAL_USER_ID,
    sourceType,
    sourceId,
    amount,
    reason,
    occurredAt,
  })

  const taskEvents = tasks
    .filter((item) => item.completedAt)
    .map((item) => xpEvent('task', item.id, xpForTask(item), 'Task completed', item.completedAt))

  const habitEvents = habits.flatMap((item) =>
    item.log.flatMap((dateKey) => {
      const sourceId = `${item.id}:${dateKey}`
      const occurredAt = at(dateKey, '07:30')
      const events = [xpEvent('habit', sourceId, HABIT_CHECK_IN_XP, 'Habit check-in', occurredAt)]
      const logSoFar = item.log.filter((key) => key <= dateKey)
      const streak = getCurrentStreak(logSoFar, dateKey, item.frequency)
      if (STREAK_BONUSES[streak]) {
        events.push(xpEvent('habit', sourceId, STREAK_BONUSES[streak], `${streak}-day streak bonus`, occurredAt))
      }
      return events
    }),
  )

  const earned = [...taskEvents, ...habitEvents].reduce((total, event) => total + event.amount, 0)
  const carryOver = xpEvent(
    'system',
    'carry-over',
    Math.max(0, SAMPLE_TOTAL_XP - earned),
    'Progress carried over',
    at(addDays(today, -30), '09:00'),
  )
  const xpEvents = [carryOver, ...taskEvents, ...habitEvents].sort((a, b) =>
    a.occurredAt.localeCompare(b.occurredAt),
  )

  // ------------------------------------------------- one-off dated events
  const oneOffEvent = (fields) => ({ ...base(addDays(today, -5)), notes: '', source: 'manual', sourceFile: null, linkedTaskIds: [], ...fields })

  const events = [
    oneOffEvent({
      title: 'Business Analytics quiz',
      type: 'exam',
      date: addDays(today, 4),
      startTime: '16:30',
      endTime: '17:15',
      location: 'Computer Lab 2',
      notes: 'Covers regression and forecasting (sessions 9–14).',
    }),
    oneOffEvent({
      title: 'Guest lecture: Careers in fintech',
      type: 'event',
      date: addDays(today, 2),
      startTime: '17:30',
      endTime: '18:30',
      location: 'Auditorium',
    }),
  ]

  // ------------------------------------------------- Cart Compass (shopping)
  const shoppingItem = (fields) => ({ ...base(addDays(today, -6)), quantity: 1, needBy: null, note: '', boughtOn: null, ...fields })

  const shoppingItems = [
    shoppingItem({ title: 'Formal shoes for placement interviews', price: 3499, priority: 'high', needBy: addDays(today, 5) }),
    shoppingItem({ title: 'Laptop charger (65 W)', price: 2199, priority: 'high', note: 'The old one only works at an angle.' }),
    shoppingItem({ title: 'Winter jacket', price: 2999, priority: 'medium' }),
    shoppingItem({ title: 'Noise-cancelling earphones', price: 1899, priority: 'medium' }),
    shoppingItem({ title: 'Desk plant', price: 349, quantity: 2, priority: 'low' }),
    shoppingItem({ title: 'Board game for the hostel', price: 1299, priority: 'low' }),
    shoppingItem({ title: 'A4 printer paper', price: 320, priority: 'high', boughtOn: addDays(today, -2) }),
    shoppingItem({ title: 'Highlighters (pack of 5)', price: 150, quantity: 2, priority: 'medium', boughtOn: addDays(today, -12) }),
  ]

  // ------------------------------------------------------ Burn Rate (spending)
  const spent = (daysAgo, title, amount, time, note = '') => {
    const spentOn = addDays(today, -daysAgo)
    const stamp = at(spentOn, time)
    return { id: newId(), userId: LOCAL_USER_ID, createdAt: stamp, updatedAt: stamp, title, amount, spentOn, note, source: 'manual' }
  }
  const everyFewDays = (step, from = 0) => Array.from({ length: 45 }, (_, daysAgo) => daysAgo).filter((daysAgo) => daysAgo >= from && (daysAgo - from) % step === 0)

  // Chai twice a day, so it tops the Top 10; the rest less often.
  const expenses = [
    ...everyFewDays(1).flatMap((daysAgo) => [spent(daysAgo, 'Chai', 20, '08:20'), spent(daysAgo, 'Chai', 20, '17:00')]),
    ...everyFewDays(5, 1).map((daysAgo) => spent(daysAgo, 'Auto', 100, '09:10')),
    ...everyFewDays(4, 2).map((daysAgo) => spent(daysAgo, 'Lunch at canteen', 80, '13:15')),
    ...everyFewDays(10, 3).map((daysAgo) => spent(daysAgo, 'Food delivery', 249, '21:30')),
    ...everyFewDays(14, 4).map((daysAgo) => spent(daysAgo, 'Groceries', 280, '18:40', 'Fruit, milk and bread')),
    spent(5, 'Movie', 350, '19:00', 'Weekend show'),
    spent(12, 'Mobile recharge', 299, '11:00'),
    spent(20, 'Photocopies', 60, '15:30', 'Case pack'),
  ]

  // ----------------------------------------------------------- achievements
  const unlocked = (achievementKey, daysAgo) => ({
    id: newId(),
    userId: LOCAL_USER_ID,
    achievementKey,
    unlockedAt: at(addDays(today, -daysAgo), '19:00'),
  })

  const userAchievements = [
    unlocked('first-light', 42),
    unlocked('early-operator', 26),
    unlocked('milestone-maker', 20),
    unlocked('seven-strong', 4),
  ]

  return {
    schemaVersion: SCHEMA_VERSION,
    profile,
    fixedEvents,
    tasks,
    scheduleBlocks,
    events,
    habits,
    goals,
    xpEvents,
    userAchievements,
    shoppingItems,
    expenses,
    deletions: {},
    resetAt: null,
  }
}

/**
 * An empty planner for someone starting fresh: a profile and nothing else
 * (no classes, tasks, habits, goals, XP, shopping or spending).
 */
export function createEmptyData(now = new Date()) {
  const nowIso = now.toISOString()
  return {
    schemaVersion: SCHEMA_VERSION,
    profile: {
      id: LOCAL_USER_ID,
      userId: LOCAL_USER_ID,
      createdAt: nowIso,
      updatedAt: nowIso,
      name: '',
      occupationType: 'student',
      occupationLabel: '',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      dayStart: '07:00',
      dayEnd: '23:00',
      theme: 'light',
      currency: 'INR',
    },
    fixedEvents: [],
    tasks: [],
    scheduleBlocks: [],
    events: [],
    habits: [],
    goals: [],
    xpEvents: [],
    userAchievements: [],
    shoppingItems: [],
    expenses: [],
    deletions: {},
    resetAt: null,
  }
}
