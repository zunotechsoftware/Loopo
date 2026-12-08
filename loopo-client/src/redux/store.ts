import { configureStore, combineReducers, UnknownAction } from '@reduxjs/toolkit';
import navigationReducer from './slices/navigationSlice';
import productsReducer from './slices/productsSlice';
import chatReducer from './slices/chatSlice';
import myAdsReducer from './slices/myAdsSlice';
import walletReducer from './slices/walletSlice';
import uiReducer from './slices/uiSlice';
import notificationsReducer from './slices/notificationsSlice';
import authReducer, { logoutUser } from './slices/authSlice';
import sellReducer from './slices/sellSlice';
import ratingsReducer from './slices/ratingsSlice';
import offersReducer from './slices/offersSlice';

const appReducer = combineReducers({
    navigation: navigationReducer,
    products: productsReducer,
    chat: chatReducer,
    myAds: myAdsReducer,
    wallet: walletReducer,
    ui: uiReducer,
    notifications: notificationsReducer,
    auth: authReducer,
    sell: sellReducer,
    ratings: ratingsReducer,
    offers: offersReducer,
});

/** On logout, drop every piece of per-account data so the next account on
 * this browser never sees the previous one's chats, drafts or alerts. */
const rootReducer = (state: ReturnType<typeof appReducer> | undefined, action: UnknownAction) => {
  if (state && logoutUser.match(action)) {
    return appReducer(
      {
        ...state,
        chat: undefined,
        myAds: undefined,
        wallet: undefined,
        notifications: undefined,
        sell: undefined,
        ratings: undefined,
        offers: undefined,
        products: { ...state.products, favorites: [] },
      } as unknown as ReturnType<typeof appReducer>,
      action,
    );
  }
  return appReducer(state, action);
};

export const store = configureStore({
  reducer: rootReducer,
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
