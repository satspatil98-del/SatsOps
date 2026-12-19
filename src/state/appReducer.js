export const initialAppState = {
  status: 'loading', // 'loading' | 'ready' | 'error'
  error: null,
  profile: null,
  fixedEvents: [],
  events: [],
  tasks: [],
  scheduleBlocks: [],
  habits: [],
  goals: [],
  xpEvents: [],
  userAchievements: [],
  shoppingItems: [],
  expenses: [],
}

/** Insert or replace items by id. */
function upsert(items, updates) {
  const byId = new Map(updates.map((item) => [item.id, item]))
  const replaced = items.map((item) => byId.get(item.id) ?? item)
  const existingIds = new Set(items.map((item) => item.id))
  return [...replaced, ...updates.filter((item) => !existingIds.has(item.id))]
}

export function appReducer(state, action) {
  switch (action.type) {
    case 'data/loaded':
      return { ...initialAppState, ...action.data, status: 'ready' }
    case 'data/failed':
      return { ...state, status: 'error', error: action.error }
    case 'items/upserted':
      return { ...state, [action.collection]: upsert(state[action.collection], action.items) }
    case 'items/removed': {
      const ids = new Set(action.ids)
      return { ...state, [action.collection]: state[action.collection].filter((item) => !ids.has(item.id)) }
    }
    case 'xp/recorded':
      return { ...state, xpEvents: [...state.xpEvents, ...action.events] }
    case 'profile/updated':
      return { ...state, profile: { ...state.profile, ...action.profile } }
    default:
      throw new Error(`Unknown action: ${action.type}`)
  }
}
