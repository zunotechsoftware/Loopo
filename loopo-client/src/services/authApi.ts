import { apiClient, setAuthToken, setRefreshToken, clearAuthToken, ApiResponse } from './apiClient';

export interface LoginPayload {
  email: string;
  password?: string;
}

export interface RegisterPayload {
  email: string;
  password?: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
}

export interface AuthResponseData {
  accessToken?: string;
  refreshToken?: string;
  user?: {
    id: string;
    email: string;
    firstName?: string;
    lastName?: string;
    phone?: string;
    role?: string;
  };
}

export const authApi = {
  async login(payload: LoginPayload): Promise<ApiResponse<AuthResponseData>> {
    const res = await apiClient.post<AuthResponseData>('/auth/login', payload);
    if (res.success && res.data?.accessToken) {
      setAuthToken(res.data.accessToken);
      // The refresh token was already being returned here and simply
      // discarded - with no way to renew the access token, every session
      // silently stopped working 15 minutes in (JWT_ACCESS_EXPIRATION),
      // with no way to recover short of logging in again.
      if (res.data.refreshToken) setRefreshToken(res.data.refreshToken);
    }
    return res;
  },

  async register(payload: RegisterPayload): Promise<ApiResponse<AuthResponseData>> {
    const res = await apiClient.post<AuthResponseData>('/auth/register', payload);
    if (res.success && res.data?.accessToken) {
      setAuthToken(res.data.accessToken);
      if (res.data.refreshToken) setRefreshToken(res.data.refreshToken);
    }
    return res;
  },

  async getProfile(): Promise<ApiResponse<any>> {
    return apiClient.get('/auth/profile');
  },

  async forgotPassword(email: string): Promise<ApiResponse<any>> {
    return apiClient.post('/auth/forgot-password', { email });
  },

  async changePassword(currentPassword: string, newPassword: string): Promise<ApiResponse<any>> {
    return apiClient.post('/auth/change-password', { currentPassword, newPassword });
  },

  async verifyPhoneOtp(phone: string, otp: string): Promise<ApiResponse<any>> {
    return apiClient.post('/auth/verify-phone-otp', { phone, otp });
  },

  /** Pre-authentication phone OTP: send a real code (queued for SMS
   * delivery) to log in, or verify a phone number right after email
   * registration - not the same as verifyPhoneOtp above, which requires
   * an existing session and just confirms phone ownership on it. */
  async sendPhoneLoginOtp(phone: string): Promise<ApiResponse<any>> {
    return apiClient.post('/auth/phone/send-otp', { phone });
  },

  async verifyPhoneLoginOtp(phone: string, otp: string): Promise<ApiResponse<AuthResponseData>> {
    const res = await apiClient.post<AuthResponseData>('/auth/phone/verify-otp', { phone, otp });
    if (res.success && res.data?.accessToken) {
      setAuthToken(res.data.accessToken);
      if (res.data.refreshToken) setRefreshToken(res.data.refreshToken);
    }
    return res;
  },

  async logout(): Promise<void> {
    clearAuthToken();
    apiClient.post('/auth/logout', {}).catch(() => {});
  },
};
