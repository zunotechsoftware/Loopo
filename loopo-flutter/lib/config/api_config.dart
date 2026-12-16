import 'package:flutter_dotenv/flutter_dotenv.dart';

enum AppEnvironment { development, production }

class ApiConfig {
  // Reads APP_ENV from the loaded dotenv file; falls back to dart-define then 'development'
  static String get _envString =>
      dotenv.maybeGet('APP_ENV') ??
      const String.fromEnvironment('APP_ENV', defaultValue: 'development');

  // Reads the base URL from dotenv; falls back to dart-define override, then hardcoded dev URL
  static const String _overrideBaseUrl = String.fromEnvironment('API_BASE_URL');

  static const String _devBaseUrl = 'https://loopo-711b.onrender.com';
  static const String _prodBaseUrl =
      'https://api.loopoapp.in'; // Production API hostname

  static AppEnvironment get environment =>
      _envString.toLowerCase() == 'production'
      ? AppEnvironment.production
      : AppEnvironment.development;

  static String get baseUrl {
    // 1. dart-define takes highest priority (CI/CD overrides)
    if (_overrideBaseUrl.isNotEmpty) {
      return _overrideBaseUrl.endsWith('/')
          ? _overrideBaseUrl.substring(0, _overrideBaseUrl.length - 1)
          : _overrideBaseUrl;
    }

    // 2. Value from the loaded dotenv file (.env.development / .env.production)
    final envUrl = dotenv.maybeGet('API_BASE_URL');
    if (envUrl != null && envUrl.isNotEmpty) {
      return envUrl.endsWith('/')
          ? envUrl.substring(0, envUrl.length - 1)
          : envUrl;
    }

    // 3. Hardcoded fallback based on environment
    switch (environment) {
      case AppEnvironment.production:
        return _prodBaseUrl;
      case AppEnvironment.development:
        return _devBaseUrl;
    }
  }

  // ── API Endpoints ─────────────────────────────────────────────────────────
  static const String loginEndpoint = '/api/v1/auth/login';
  static const String registerEndpoint = '/api/v1/auth/register';
  static const String sendPhoneLoginOtpEndpoint = '/api/v1/auth/phone/send-otp';
  static const String verifyPhoneLoginOtpEndpoint =
      '/api/v1/auth/phone/verify-otp';
  static const String forgotPasswordEndpoint = '/api/v1/auth/forgot-password';
  static const String resetPasswordEndpoint = '/api/v1/auth/reset-password';
  static const String refreshTokenEndpoint = '/api/v1/auth/refresh';
  static const String categoriesEndpoint = '/api/v1/categories';
  static const String categoryTreeEndpoint = '/api/v1/categories/tree';
  static const String meEndpoint = '/api/v1/users/me';
  static const String updateProfileEndpoint = '/api/v1/users/me';
  static const String notificationSettingsEndpoint =
      '/api/v1/notification-settings';
  static const String searchEndpoint = '/api/v1/search';

  static const String productsEndpoint = '/api/v1/products';
  static const String myProductsEndpoint = '/api/v1/products/my';

  static const String chatConversationsEndpoint = '/api/v1/chat/conversations';
  static const String chatMessagesEndpoint = '/api/v1/chat/messages';
  // The real backend has no /kyc/verify endpoint at all - it's POST/PUT
  // /kyc (submit/update) plus POST /kyc/upload-url for each document image.
  static const String kycEndpoint = '/api/v1/kyc';
  static const String kycUploadUrlEndpoint = '/api/v1/kyc/upload-url';
  static const String kycMeEndpoint = '/api/v1/kyc/me';
  static const String favoritesEndpoint = '/api/v1/favorites';
  static const String notificationsEndpoint = '/api/v1/notifications';
  static const String addressesEndpoint = '/api/v1/addresses';
  static const String reportsEndpoint = '/api/v1/reports';
  static const String ordersEndpoint = '/api/v1/orders';
  static const String publicProfileEndpoint = '/api/v1/users/public';
  static const String blockedUsersEndpoint = '/api/v1/users/blocked';
  static const String chatBlockEndpoint = '/api/v1/chat/block';
  static const String offersEndpoint = '/api/v1/offers';
  static const String savedSearchesEndpoint = '/api/v1/saved-searches';
  static const String boostPackagesEndpoint = '/api/v1/boost/packages';

  // ── Full URLs ─────────────────────────────────────────────────────────────
  static String get loginUrl => '$baseUrl$loginEndpoint';
  static String get registerUrl => '$baseUrl$registerEndpoint';
  static String get sendPhoneLoginOtpUrl =>
      '$baseUrl$sendPhoneLoginOtpEndpoint';
  static String get verifyPhoneLoginOtpUrl =>
      '$baseUrl$verifyPhoneLoginOtpEndpoint';
  static String get forgotPasswordUrl => '$baseUrl$forgotPasswordEndpoint';
  static String get resetPasswordUrl => '$baseUrl$resetPasswordEndpoint';
  static String get refreshTokenUrl => '$baseUrl$refreshTokenEndpoint';
  static String get categoriesUrl => '$baseUrl$categoriesEndpoint';
  static String get categoryTreeUrl => '$baseUrl$categoryTreeEndpoint';
  static String get meUrl => '$baseUrl$meEndpoint';
  static String get updateProfileUrl => '$baseUrl$updateProfileEndpoint';
  static String get notificationSettingsUrl =>
      '$baseUrl$notificationSettingsEndpoint';
  static String get searchUrl => '$baseUrl$searchEndpoint';

  static String get productsUrl => '$baseUrl$productsEndpoint';
  static String get myProductsUrl => '$baseUrl$myProductsEndpoint';

  static String get chatConversationsUrl =>
      '$baseUrl$chatConversationsEndpoint';
  static String get chatMessagesUrl => '$baseUrl$chatMessagesEndpoint';
  static String get kycUrl => '$baseUrl$kycEndpoint';
  static String get kycUploadUrlUrl => '$baseUrl$kycUploadUrlEndpoint';
  static String get kycMeUrl => '$baseUrl$kycMeEndpoint';
  static String get favoritesUrl => '$baseUrl$favoritesEndpoint';
  static String get notificationsUrl => '$baseUrl$notificationsEndpoint';
  static String get addressesUrl => '$baseUrl$addressesEndpoint';
  static String get reportsUrl => '$baseUrl$reportsEndpoint';
  static String get ordersUrl => '$baseUrl$ordersEndpoint';
  static String get blockedUsersUrl => '$baseUrl$blockedUsersEndpoint';
  static String get offersUrl => '$baseUrl$offersEndpoint';
  static String get madeOffersUrl => '$baseUrl$offersEndpoint/made';
  static String get receivedOffersUrl => '$baseUrl$offersEndpoint/received';
  static String get savedSearchesUrl => '$baseUrl$savedSearchesEndpoint';
  static String get boostPackagesUrl => '$baseUrl$boostPackagesEndpoint';

  static String productDetailUrl(String id) => '$baseUrl$productsEndpoint/$id';
  static String publishProductUrl(String id) =>
      '$baseUrl$productsEndpoint/$id/publish';
  static String pauseProductUrl(String id) =>
      '$baseUrl$productsEndpoint/$id/pause';
  static String resumeProductUrl(String id) =>
      '$baseUrl$productsEndpoint/$id/resume';
  static String archiveProductUrl(String id) =>
      '$baseUrl$productsEndpoint/$id/archive';
  static String soldProductUrl(String id) =>
      '$baseUrl$productsEndpoint/$id/sold';
  static String productImageUploadUrlUrl(String productId) =>
      '$baseUrl$productsEndpoint/$productId/images/upload-url';
  static String productImageDirectUploadUrl(String productId) =>
      '$baseUrl$productsEndpoint/$productId/images/upload';
  static String productImageDeleteUrl(String imageId) =>
      '$baseUrl$productsEndpoint/images/$imageId';
  static String get kycDirectUploadUrl => '$baseUrl$kycEndpoint/upload';
  static String get supportTicketsUrl => '$baseUrl/api/v1/support/tickets';
  static String supportTicketUrl(String id) => '$baseUrl/api/v1/support/tickets/$id';
  static String supportTicketReplyUrl(String id) => '$baseUrl/api/v1/support/tickets/$id/reply';
  static String productImagesUrl(String productId) =>
      '$baseUrl$productsEndpoint/$productId/images';
  static String conversationMessagesUrl(String conversationId) =>
      '$chatMessagesUrl?conversationId=$conversationId';
  static String notificationReadUrl(String id) => '$notificationsUrl/$id/read';
  static String notificationDeleteUrl(String id) => '$notificationsUrl/$id';
  static String favoriteUrl(String productId) => '$favoritesUrl/$productId';
  static String orderDetailUrl(String id) => '$ordersUrl/$id';
  static String publicProfileUrl(String userId) =>
      '$baseUrl$publicProfileEndpoint/$userId';
  static String chatBlockUrl(String userId) =>
      '$baseUrl$chatBlockEndpoint/$userId';
  static String offerAcceptUrl(String id) => '$offersUrl/$id/accept';
  static String offerRejectUrl(String id) => '$offersUrl/$id/reject';
  static String offerWithdrawUrl(String id) => '$offersUrl/$id/withdraw';
  static String savedSearchUrl(String id) => '$savedSearchesUrl/$id';
}
