import { apiClient, ApiResponse } from './apiClient';

export interface SavedSearch {
  id: string;
  query: string;
  categoryId: string | null;
  city: string | null;
  notificationsEnabled: boolean;
  createdAt: string;
  category?: { id: string; name: string } | null;
}

export const savedSearchesApi = {
  list(): Promise<ApiResponse<SavedSearch[]>> {
    return apiClient.get<SavedSearch[]>('/saved-searches');
  },
  create(payload: { query: string; categoryId?: string; city?: string }): Promise<ApiResponse<SavedSearch>> {
    return apiClient.post<SavedSearch>('/saved-searches', payload);
  },
  setNotifications(id: string, notificationsEnabled: boolean): Promise<ApiResponse<SavedSearch>> {
    return apiClient.patch<SavedSearch>(`/saved-searches/${id}`, { notificationsEnabled });
  },
  remove(id: string): Promise<ApiResponse<unknown>> {
    return apiClient.delete(`/saved-searches/${id}`);
  },
};
