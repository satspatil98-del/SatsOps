import { Search, X } from 'lucide-react'
import { SelectInput, TextInput } from '../../../components/ui/FormControls.jsx'
import { SegmentedControl } from '../../../components/ui/SegmentedControl.jsx'
import { PRIORITIES } from '../../../lib/tasks.js'

const STATUS_OPTIONS = [
  { value: 'open', label: 'Open' },
  { value: 'done', label: 'Completed' },
  { value: 'all', label: 'All' },
]

const PRIORITY_OPTIONS = [
  { value: 'all', label: 'All priorities' },
  ...[1, 2, 3, 4].map((priority) => ({ value: priority, label: `${PRIORITIES[priority].short} · ${PRIORITIES[priority].label}` })),
]

export function TaskFilters({ filters, categories, onChange }) {
  const set = (name) => (value) => onChange({ ...filters, [name]: value })
  const categoryOptions = [{ value: 'all', label: 'All categories' }, ...categories.map((category) => ({ value: category, label: category }))]

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
      <div className="relative min-w-0 flex-1">
        <Search size={16} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-subtle" />
        <TextInput
          id="task-search"
          type="search"
          aria-label="Search tasks"
          placeholder="Search tasks"
          value={filters.query}
          onChange={(event) => set('query')(event.target.value)}
          className="pr-9 pl-9 [&::-webkit-search-cancel-button]:hidden"
        />
        {filters.query && (
          <button
            type="button"
            onClick={() => set('query')('')}
            aria-label="Clear search"
            className="absolute top-1/2 right-1.5 grid size-7 -translate-y-1/2 place-items-center rounded-md text-ink-subtle hover:bg-surface-hover hover:text-ink"
          >
            <X size={14} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl label="Status" options={STATUS_OPTIONS} value={filters.status} onChange={set('status')} />
        <SelectInput
          id="task-priority-filter"
          aria-label="Filter by priority"
          value={filters.priority}
          onChange={(event) => set('priority')(event.target.value === 'all' ? 'all' : Number(event.target.value))}
          options={PRIORITY_OPTIONS}
          className="w-auto min-w-36"
        />
        <SelectInput
          id="task-category-filter"
          aria-label="Filter by category"
          value={filters.category}
          onChange={(event) => set('category')(event.target.value)}
          options={categoryOptions}
          className="w-auto min-w-36"
        />
      </div>
    </div>
  )
}
