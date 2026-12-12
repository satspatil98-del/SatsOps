import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '../../lib/cn.js'
import { buttonClasses } from './buttonStyles.js'

const MENU_WIDTH = 272

/**
 * A button that opens a menu of actions, grouped under small headings.
 * Keyboard: Enter, Space or ↓ opens it on the first item (↑ on the last);
 * ↑ ↓ Home End move; Escape or Tab closes it.
 *
 * @param {{ label: string, icon?: Function, variant?: string, groups: Array<{ label: string, items: Array<{ key: string, label: string, hint?: string, icon?: Function, onSelect: () => void }> }> }} props
 */
export function MenuButton({ label, icon: Icon, variant = 'primary', groups, className }) {
  const [isOpen, setIsOpen] = useState(false)
  const [alignStart, setAlignStart] = useState(false)
  const buttonRef = useRef(null)
  const menuRef = useRef(null)
  const startIndex = useRef(0)
  const menuId = useId()

  const menuItems = () => [...(menuRef.current?.querySelectorAll('[role="menuitem"]') ?? [])]

  const open = (index) => {
    const rect = buttonRef.current.getBoundingClientRect()
    // Line up with the button's left edge when there's room to the right (a button on the
    // left of a card or page); otherwise with its right edge, so it never runs off the screen.
    const fitsStart = rect.left + MENU_WIDTH <= window.innerWidth - 8
    const fitsEnd = rect.right - MENU_WIDTH >= 8
    setAlignStart(fitsStart || !fitsEnd)
    startIndex.current = index
    setIsOpen(true)
  }

  const close = ({ restoreFocus = true } = {}) => {
    setIsOpen(false)
    if (restoreFocus) buttonRef.current?.focus()
  }

  useEffect(() => {
    if (!isOpen) return undefined
    const list = menuItems()
    list.at(startIndex.current)?.focus()
    const handlePointerDown = (event) => {
      if (!menuRef.current?.contains(event.target) && !buttonRef.current?.contains(event.target)) close({ restoreFocus: false })
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [isOpen])

  const handleButtonKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      open(0)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      open(-1)
    }
  }

  const handleMenuKeyDown = (event) => {
    const list = menuItems()
    const index = list.indexOf(document.activeElement)
    const focusAt = (next) => list.at((next + list.length) % list.length)?.focus()
    if (event.key === 'ArrowDown') focusAt(index + 1)
    else if (event.key === 'ArrowUp') focusAt(index - 1)
    else if (event.key === 'Home') focusAt(0)
    else if (event.key === 'End') focusAt(-1)
    else if (event.key === 'Escape') close()
    else if (event.key === 'Tab') close({ restoreFocus: false })
    else return
    if (event.key !== 'Tab') event.preventDefault()
  }

  const select = (item) => {
    // Focus goes back to the button first, so a dialog the item opens returns focus there.
    close()
    item.onSelect()
  }

  return (
    <div className={cn('relative', className)}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={isOpen ? menuId : undefined}
        onClick={() => (isOpen ? close() : open(0))}
        onKeyDown={handleButtonKeyDown}
        className={buttonClasses({ variant })}
      >
        {Icon && <Icon size={16} aria-hidden="true" />}
        {label}
        <ChevronDown size={16} aria-hidden="true" className={cn('-mr-1 transition-transform duration-150', isOpen && 'rotate-180')} />
      </button>
      {isOpen && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={label}
          onKeyDown={handleMenuKeyDown}
          style={{ width: MENU_WIDTH }}
          className={cn(
            'absolute top-full z-40 mt-1.5 max-w-[calc(100vw-1rem)] rounded-xl border border-line bg-surface p-1.5 shadow-raised motion-safe:animate-dialog-in',
            alignStart ? 'left-0' : 'right-0',
          )}
        >
          {groups.map((group, groupIndex) => (
            <div key={group.label} role="group" aria-label={group.label} className={cn(groupIndex > 0 && 'mt-1 border-t border-line pt-1')}>
              <p aria-hidden="true" className="px-2.5 pt-1.5 pb-1 text-[11.5px] font-medium tracking-wide text-ink-subtle uppercase">
                {group.label}
              </p>
              {group.items.map((item) => {
                const ItemIcon = item.icon
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    aria-labelledby={`${menuId}-${item.key}`}
                    aria-describedby={item.hint ? `${menuId}-${item.key}-hint` : undefined}
                    onClick={() => select(item)}
                    className="flex w-full items-start gap-3 rounded-lg px-2.5 py-2 text-left transition-colors duration-150 outline-none hover:bg-surface-hover focus-visible:bg-surface-hover focus-visible:ring-2 focus-visible:ring-brand-500/60"
                  >
                    {ItemIcon && (
                      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-surface-muted text-ink-muted">
                        <ItemIcon size={16} aria-hidden="true" />
                      </span>
                    )}
                    <span className="min-w-0">
                      <span id={`${menuId}-${item.key}`} className="block text-[13.5px] font-medium text-ink">
                        {item.label}
                      </span>
                      {item.hint && (
                        <span id={`${menuId}-${item.key}-hint`} className="block text-[12px] text-ink-subtle">
                          {item.hint}
                        </span>
                      )}
                    </span>
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
