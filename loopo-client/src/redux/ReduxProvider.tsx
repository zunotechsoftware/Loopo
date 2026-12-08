'use client';

import React, { useEffect } from 'react';
import { Provider, useDispatch } from 'react-redux';
import { store, AppDispatch } from './store';
import { initAuthThunk } from './slices/authSlice';
import { userIdFromToken } from '@/services/apiClient';
import { setLocationData, loadSavedLocation, setDarkMode, loadDarkMode } from './slices/uiSlice';

/** Inner component that can access the store dispatch */
function AppInit({ children }: { children: React.ReactNode }) {
  const dispatch = useDispatch<AppDispatch>();

  useEffect(() => {
    // On app startup: check for a stored token and load the current user
    dispatch(initAuthThunk());

    // Initial state always starts from DEFAULT_LOCATION (see uiSlice) so
    // server and client render identically on first paint; the real
    // localStorage-saved location is applied here, post-mount, once
    // hydration is already done.
    dispatch(setLocationData(loadSavedLocation()));
    // Restore the saved theme (also applies/removes the <html> class).
    dispatch(setDarkMode(loadDarkMode()));
  }, [dispatch]);

  // All tabs share one stored token. If another tab signs into a different
  // account (or out), this tab would keep showing the old user while sending
  // requests as the new one - e.g. a listing saved under the wrong account.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== 'loopo_access_token') return;
      if (userIdFromToken(e.oldValue) !== userIdFromToken(e.newValue)) {
        window.location.reload();
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  return <>{children}</>;
}

export function ReduxProvider({ children }: { children: React.ReactNode }) {
  return (
    <Provider store={store}>
      <AppInit>{children}</AppInit>
    </Provider>
  );
}
