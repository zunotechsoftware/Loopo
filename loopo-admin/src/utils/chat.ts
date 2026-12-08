/** The logged-in admin's user id (from the stored session). */
export function currentAdminId(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    return JSON.parse(localStorage.getItem('user') || 'null')?.id;
  } catch {
    return undefined;
  }
}

/**
 * The other person in a conversation. Every messages component used to take
 * `participants[1]` blindly, so depending on participant order the panel
 * showed the admin themself or the wrong side of a buyer/seller chat.
 */
export function getRecipientUser(conv: any): any {
  const participants: any[] = conv?.participants || [];
  if (conv?.isUserOnly) return participants[0]?.user || {};
  const me = currentAdminId();
  const other = participants.find((p) => p?.user && p.user.id !== me);
  return other?.user || participants[0]?.user || {};
}
