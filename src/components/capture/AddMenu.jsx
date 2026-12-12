import { CalendarPlus, Camera, FileUp, ListPlus, Plus, Repeat } from 'lucide-react'
import { MenuButton } from '../ui/MenuButton.jsx'

const TYPED = {
  task: { key: 'task', label: 'Task', hint: 'Something to do, with a due date', icon: ListPlus },
  event: { key: 'event', label: 'Exam or event', hint: 'A one-off date on your schedule', icon: CalendarPlus },
  class: { key: 'class', label: 'Class', hint: 'Repeats every week', icon: Repeat },
}

/**
 * The one "Add" button on Dashboard, My Schedule, Tasks and Fixed Timetable:
 * type something in, or bring it in from a photo or a file.
 * @param {{ types: Array<'task' | 'event' | 'class'>, onSelect: (choice: 'task' | 'event' | 'class' | 'photo' | 'file') => void }} props
 */
export function AddMenu({ types, onSelect, className }) {
  const groups = [
    { label: 'Type it in', items: types.map((type) => ({ ...TYPED[type], onSelect: () => onSelect(type) })) },
    {
      label: 'Bring it in',
      items: [
        { key: 'photo', label: 'From a photo', hint: 'Screenshot, photo or camera', icon: Camera, onSelect: () => onSelect('photo') },
        { key: 'file', label: 'From a file', hint: 'PDF, Excel, Word or CSV', icon: FileUp, onSelect: () => onSelect('file') },
      ],
    },
  ]
  return <MenuButton label="Add" icon={Plus} groups={groups} className={className} />
}
