import { useId } from 'react'
import { ArrowLeft, FileText, ScanSearch } from 'lucide-react'
import { Button } from '../ui/Button.jsx'
import { DialogBody, DialogFooter } from '../ui/Dialog.jsx'
import { EmptyState } from '../ui/EmptyState.jsx'
import { Field, SelectInput } from '../ui/FormControls.jsx'
import { describeClass, describeEvent } from './captureDrafts.js'
import { ClassReviewItem } from './ClassReviewItem.jsx'
import { ReviewItem } from './ReviewItem.jsx'

const plural = (count, word, many = `${word}s`) => `${count} ${count === 1 ? word : many}`

function joinList(parts) {
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : (parts[0] ?? '')
}

function summarise(classDrafts, itemDrafts) {
  const classCount = classDrafts.filter((draft) => draft.status !== 'removed').length
  const ofType = (type) => itemDrafts.filter((draft) => draft.type === type).length
  const found = [
    classCount && plural(classCount, 'class', 'classes'),
    ofType('exam') && plural(ofType('exam'), 'exam'),
    ofType('event') && plural(ofType('event'), 'event'),
    ofType('task') && plural(ofType('task'), 'task'),
  ].filter(Boolean)
  const all = [...classDrafts, ...itemDrafts]
  const count = (status) => all.filter((draft) => draft.status === status).length
  const changes = [
    count('new') && `${count('new')} new`,
    count('changed') && `${count('changed')} changed`,
    count('removed') && `${count('removed')} to remove`,
    count('unchanged') && `${count('unchanged')} already saved`,
  ].filter(Boolean)
  return { found: joinList(found), changes: changes.join(' · ') }
}

/** Step 3: everything found, compared with what is saved, ready to edit and confirm. */
export function CaptureReview({
  kind,
  fileName,
  previewUrl,
  note,
  text,
  today,
  classDrafts,
  itemDrafts,
  classErrors,
  itemErrors,
  compare,
  onChangeClass,
  onChangeItem,
  onCreateBlank,
  onBack,
  onSave,
  isSaving,
}) {
  const compareId = useId()
  const isPhoto = kind === 'image'
  const { found, changes } = summarise(classDrafts, itemDrafts)
  const classesToReview = classDrafts.filter((draft) => draft.status !== 'unchanged')
  const savedClasses = classDrafts.filter((draft) => draft.status === 'unchanged')
  const itemsToReview = itemDrafts.filter((draft) => draft.status !== 'unchanged')
  const savedItems = itemDrafts.filter((draft) => draft.status === 'unchanged')
  const hasAnything = classDrafts.length + itemDrafts.length > 0

  const included = [...classDrafts, ...itemDrafts].filter((draft) => draft.isIncluded)
  const onlyAdding = included.every((draft) => draft.status === 'new' || !draft.status)
  const saveLabel =
    included.length === 0
      ? 'Nothing selected'
      : onlyAdding
        ? `Add ${plural(included.length, 'item')}`
        : `Save ${plural(included.length, 'change')}`

  return (
    <>
      <DialogBody className="space-y-5">
        <div className="flex items-start gap-3">
          {previewUrl ? (
            <img src={previewUrl} alt="Your photo" className="hidden h-20 w-28 shrink-0 rounded-lg border border-line object-cover object-top sm:block" />
          ) : (
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300">
              <FileText size={18} aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0 text-[13px]">
            {!previewUrl && <p className="truncate text-[12.5px] text-ink-subtle">{fileName}</p>}
            <p className="font-medium text-ink">
              {hasAnything ? `We found ${found}.` : `We couldn’t find any classes or dates in this ${isPhoto ? 'photo' : 'file'}.`}
            </p>
            {hasAnything && (
              <p className="mt-0.5 text-ink-muted">
                {changes}. Check the details, then save.
              </p>
            )}
            {note && <p className="mt-0.5 text-ink-subtle">{note}</p>}
          </div>
        </div>

        {compare.options.length > 1 && classDrafts.length > 0 && (
          <Field
            label="Compare with"
            htmlFor={compareId}
            hint={
              compare.value
                ? `Classes from “${compare.options.find((option) => option.value === compare.value)?.label}” that aren’t in this upload are marked for removal.`
                : 'Choose an earlier upload to also remove the classes it had that this one doesn’t.'
            }
          >
            <SelectInput id={compareId} value={compare.value} onChange={(event) => compare.onChange(event.target.value)} options={compare.options} />
          </Field>
        )}

        {classDrafts.length > 0 && (
          <section aria-labelledby={`${compareId}-classes`} className="space-y-2.5">
            <h3 id={`${compareId}-classes`} className="text-[13px] font-semibold text-ink">
              Weekly classes
            </h3>
            {classesToReview.length > 0 ? (
              <ul className="space-y-2.5">
                {classesToReview.map((draft) => (
                  <ClassReviewItem key={draft.key} draft={draft} errors={classErrors[draft.key]} onChange={onChangeClass(draft.key)} />
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-ink-muted">Your timetable already matches this upload.</p>
            )}
            {savedClasses.length > 0 && (
              <SavedList label={`${plural(savedClasses.length, 'class', 'classes')} already on your timetable`}>
                {savedClasses.map((draft) => (
                  <li key={draft.key}>
                    <span className="text-ink">{draft.title}</span> · {describeClass(draft)}
                  </li>
                ))}
              </SavedList>
            )}
          </section>
        )}

        {itemDrafts.length > 0 && (
          <section aria-labelledby={`${compareId}-items`} className="space-y-2.5">
            <h3 id={`${compareId}-items`} className="text-[13px] font-semibold text-ink">
              Exams, events and tasks
            </h3>
            <p className="text-[12.5px] text-ink-muted">Exams and events go on your schedule. Tasks go on your task list.</p>
            {itemsToReview.length > 0 && (
              <ol className="space-y-3">
                {itemsToReview.map((draft, index) => (
                  <ReviewItem key={draft.key} draft={draft} index={index} today={today} errors={itemErrors[draft.key]} onChange={onChangeItem(draft.key)} />
                ))}
              </ol>
            )}
            {savedItems.length > 0 && (
              <SavedList label={`${plural(savedItems.length, 'item')} already saved`}>
                {savedItems.map((draft) => (
                  <li key={draft.key}>
                    <span className="text-ink">{draft.title}</span> · {draft.type === 'task' ? `due ${describeEvent({ date: draft.date }).split(' · ')[0]}` : describeEvent(draft)}
                  </li>
                ))}
              </SavedList>
            )}
          </section>
        )}

        {!hasAnything && (
          <EmptyState
            icon={ScanSearch}
            title="Nothing to add yet"
            description={
              text
                ? 'You can still turn it into a task and fill in the details yourself.'
                : isPhoto
                  ? 'No readable text was found. Try a sharper, straight-on photo.'
                  : 'No readable text was found in this file.'
            }
            className="py-6"
          >
            {text && (
              <Button className="mt-4" onClick={onCreateBlank}>
                Create a task from it
              </Button>
            )}
          </EmptyState>
        )}

        {text && (
          <details className="group rounded-lg border border-line">
            <summary className="cursor-pointer px-3.5 py-2.5 text-[13px] font-medium text-ink-muted select-none hover:text-ink">
              Show what we read
            </summary>
            <pre className="max-h-48 overflow-auto border-t border-line px-3.5 py-3 font-sans text-[12.5px] leading-5 whitespace-pre-wrap text-ink-muted">
              {text}
            </pre>
          </details>
        )}
      </DialogBody>
      <DialogFooter className="justify-between">
        <Button variant="ghost" icon={ArrowLeft} onClick={onBack}>
          {isPhoto ? 'Another photo' : 'Another file'}
        </Button>
        <Button variant="primary" onClick={onSave} disabled={isSaving || included.length === 0}>
          {saveLabel}
        </Button>
      </DialogFooter>
    </>
  )
}

function SavedList({ label, children }) {
  return (
    <details className="rounded-lg border border-line">
      <summary className="cursor-pointer px-3.5 py-2.5 text-[13px] font-medium text-ink-muted select-none hover:text-ink">{label}</summary>
      <ul className="space-y-1 border-t border-line px-3.5 py-3 text-[12.5px] text-ink-muted tabular">{children}</ul>
    </details>
  )
}
