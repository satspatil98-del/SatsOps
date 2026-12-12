import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MenuButton } from './MenuButton.jsx'

const GROUPS = [{ label: 'Type it in', items: [{ key: 'task', label: 'Task', onSelect: () => {} }] }]

/** Open the menu with the button at a given place on a 1440px-wide screen. */
function openAt({ left, right }) {
  render(<MenuButton label="Add" groups={GROUPS} />)
  const button = screen.getByRole('button', { name: 'Add' })
  vi.spyOn(button, 'getBoundingClientRect').mockReturnValue({ left, right, top: 0, bottom: 40, width: right - left, height: 40 })
  vi.stubGlobal('innerWidth', 1440)
  fireEvent.click(button)
  return screen.getByRole('menu')
}

afterEach(() => {
  vi.unstubAllGlobals()
})

// Which way the menu opens is a layout rule, so these check the alignment class it sets.
describe('MenuButton', () => {
  it('opens from the button’s left edge when there is room to the right', () => {
    // The dashboard's Add button, near the left of the Today card.
    expect(openAt({ left: 321, right: 420 }).className).toMatch(/\bleft-0\b/)
  })

  it('opens from the button’s right edge when it sits at the right of the screen', () => {
    // A page header's Add button, at the far right.
    expect(openAt({ left: 1300, right: 1400 }).className).toMatch(/\bright-0\b/)
  })
})
