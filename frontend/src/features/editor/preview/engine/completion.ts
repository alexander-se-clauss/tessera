/**
 * Whether all required members are satisfied, such as the enemies of a group or the triggers of a listener. Who is a
 * member, what satisfies it and when this ends is up to the caller. Without members, nothing is ever complete.
 */
export function isComplete<T>(members: readonly T[], isSatisfied: (member: T) => boolean): boolean {
  return members.length > 0 && members.every(isSatisfied)
}
