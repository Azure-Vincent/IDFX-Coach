/** The text sizes on offer, as page zoom. Settings lists them, and Ctrl with plus, minus and 0 steps through them. */
export const TEXT_SIZES: [number, string][] = [[0.9, '90%, smaller'], [1, '100%, standard'], [1.1, '110%'], [1.2, '120%, large'], [1.3, '130%'], [1.4, '140%, larger'], [1.6, '160%, largest']]

/** The size a Ctrl shortcut asks for, or null when the key is not one of them. At either end of the range the size stays as it is. */
export function sizeForKey(key: string, now: number): number | null {
  const sizes = TEXT_SIZES.map(([v]) => v)
  if (key === '0') return 1
  if (key === '+' || key === '=') return sizes.find(v => v > now + 0.001) ?? sizes.at(-1)!
  if (key === '-' || key === '_') return sizes.findLast(v => v < now - 0.001) ?? sizes[0]!
  return null
}
