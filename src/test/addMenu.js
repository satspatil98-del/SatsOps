import { fireEvent, screen } from '@testing-library/react'

/**
 * Open the page's "Add" menu and choose an option: "Task", "Exam or event",
 * "Class", "From a photo" or "From a file".
 */
export function chooseAdd(option) {
  fireEvent.click(screen.getByRole('button', { name: 'Add' }))
  fireEvent.click(screen.getByRole('menuitem', { name: option }))
}
