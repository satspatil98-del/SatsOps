import { newEntity } from './entity.js'
import { insertItem, patchItem, removeWhere } from './storage.js'

// ---------------------------------------------- recurring weekly commitments

export async function createFixedEvent(values) {
  return insertItem('fixedEvents', newEntity({ ...values, validFrom: null, validTo: null, source: 'manual' }))
}

export async function updateFixedEvent(id, values) {
  return patchItem('fixedEvents', id, values)
}

export async function deleteFixedEvent(id) {
  await removeWhere('fixedEvents', (event) => event.id === id)
}

// ---------------------------------------------------- one-off dated events

/** @param {object} values validated event fields, plus optional source ('manual' | 'photo') and linkedTaskIds */
export async function createEvent(values) {
  return insertItem('events', newEntity({ source: 'manual', linkedTaskIds: [], ...values }))
}

export async function updateEvent(id, values) {
  return patchItem('events', id, values)
}

export async function deleteEvent(id) {
  await removeWhere('events', (event) => event.id === id)
}
