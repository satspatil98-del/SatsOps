import { createContext } from 'react'

/** Read-only app data (changes on every update). */
export const AppStateContext = createContext(null)

/** Stable action functions (never change identity). */
export const AppActionsContext = createContext(null)
