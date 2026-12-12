/** Helpers for reading the XML inside Office files, ignoring namespace prefixes. */

export function parseXml(bytes) {
  const text = typeof bytes === 'string' ? bytes : new TextDecoder().decode(bytes)
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length) throw new Error('This file is damaged.')
  return doc
}

/** Descendant elements with this local name (any namespace). */
export const descendants = (node, localName) => [...node.getElementsByTagNameNS('*', localName)]

/** Direct child elements with this local name. */
export const children = (node, localName) => [...node.children].filter((child) => child.localName === localName)

export const child = (node, localName) => children(node, localName)[0] ?? null

/** Attribute value by local name, whatever its prefix (w:val, r:id …). */
export function attr(element, localName) {
  if (!element) return null
  for (const attribute of element.attributes) if (attribute.localName === localName) return attribute.value
  return null
}
