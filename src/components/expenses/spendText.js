/** 'once', '2 times'. */
export const spendTimes = (count) => (count === 1 ? 'once' : `${count} times`)

/** 0.234 → '23%'. */
export const spendShare = (share) => `${Math.round(share * 100)}%`
