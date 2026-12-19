import { newEntity } from './entity.js'
import { insertItem, patchItem, removeWhere } from './storage.js'

/** Add an item to Cart Compass from validated values (see validateShoppingInput). */
export async function createShoppingItem(values) {
  return insertItem('shoppingItems', newEntity({ needBy: null, note: '', ...values, boughtOn: null }))
}

/** Update an item's editable fields. Resolves with the updated item. */
export async function updateShoppingItem(itemId, values) {
  return patchItem('shoppingItems', itemId, values)
}

/** Tick an item as bought on `boughtOn` (a date key), or untick it with null. */
export async function setShoppingItemBought(itemId, boughtOn) {
  return patchItem('shoppingItems', itemId, { boughtOn })
}

export async function deleteShoppingItem(itemId) {
  return removeWhere('shoppingItems', (item) => item.id === itemId)
}
