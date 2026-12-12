/**
 * A made-up end-of-term exam timetable, laid out like a typical university date
 * sheet (dates down the side, three exam slots across), as the photo reader
 * returns it: course codes, "------" for empty slots, the left edge of the
 * photo cutting off the start of some weekdays, and one 5 read as an S.
 */
export const EXAM_GRID_HEADING = [
  'UNIVERSITY OF EXAMPLE 2 November 20.',
  'SCHOOL OF MANAGEMENT',
  'FINAL EXAMINATION TIME TABLE (ACADEMIC YEAR: 2026-27)',
  'MASTER OF BUSINESS ADMINISTRATION',
].join('\n')

export const EXAM_GRID_ROWS = [
  ['DAY & DATE', 'TIMING & SUBJECT', 'TIMING & SUBJECT', 'TIMING & SUBJECT'],
  ['', '9:00 am to 11:00 am', '12:00 pm to 2:00 pm', '03:30 pm to 05:30 pm'],
  ['onday, 14 December, 2026', '', 'Corporate Valuation and\nRestructuring (701FI0E011)', 'Negotiation Skills (701HR0E002)'],
  ['onday, 14 December, 2026', '', '', 'Design Thinking Lab &\nInnovation (701OP0E026)'],
  ['uesday, 15 December, 2026', '', 'Business Valuation\n(701FI0E031)', 'Retail Analytics (701MK0E029'],
  ['ednesday, 16 December, 2026', '', 'Platform Business Models\n(701OP0E079)', ''],
  ['Monday, 11 January, 2027', '', 'Climate Finance (701FI0E057)', 'Brand Strategy\n(701MK0E007)'],
  ['Friday, 1S January, 2027', 'Public Economics (701EC0E019)', 'Bond Markets\n(701FI0E030)', ''],
  ['', '', 'Risk Management (701FI0E040)\nTreasury Management (701FI0E041)', ''],
]

export const EXAM_GRID_AFTER = 'INSTRUCTIONS TO CANDIDATES\nCandidates must be present THIRTY MINUTES before the stipulated time.'
