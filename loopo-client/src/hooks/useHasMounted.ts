import { useEffect, useState } from 'react';

/**
 * False during server render and the first client (hydration) render, true
 * right after. Use it to gate UI that depends on browser-only state, such as
 * the saved location restored from localStorage.
 *
 * Content inside a <Suspense> boundary hydrates *after* the app's mount
 * effects have already restored that state, so rendering it directly made
 * the client HTML differ from the server's (e.g. "Near me (40 km)" vs
 * "Near me") and React threw a hydration mismatch.
 */
export function useHasMounted(): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}
