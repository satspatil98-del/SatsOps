import { newEntity } from './entity.js'
import { insertItem, patchItem, removeWhere } from './storage.js'

// ---------------------------------------------- recurring weekly commitments

/** @param {object} values validated class fields, plus optional source ('manual' | 'photo' | 'file') and sourceFile */
export async function createFixedEvent(values) {
  return insertItem('fixedEvents', newEntity({ validFrom: null, validTo: null, source: 'manual', sourceFile: null, ...values }))
}

export async function updateFixedEvent(id, values) {
  return patchItem('fixedEvents', id, values)
}

export async function deleteFixedEvent(id) {
  await removeWhere('fixedEvents', (event) => event.id === id)
}

// ---------------------------------------------------- one-off dated events

/** @param {object} values validated event fields, plus optional source ('manual' | 'photo' | 'file'), sourceFile and linkedTaskIds */
export async function createEvent(values) {
  return insertItem('events', newEntity({ source: 'manual', sourceFile: null, linkedTaskIds: [], ...values }))
}

export async function updateEvent(id, values) {
  return patchItem('events', id, values)
}

export async function deleteEvent(id) {
  await removeWhere('events', (event) => event.id === id)
}
