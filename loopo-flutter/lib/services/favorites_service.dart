import 'dart:convert';
import '../config/api_config.dart';
import 'api_client.dart';

class FavoritesService {
  /// Fetch all favorited products for the current user.
  Future<List<dynamic>> getFavorites({int page = 1, int limit = 50}) async {
    try {
      final uri = Uri.parse(ApiConfig.favoritesUrl).replace(
        queryParameters: {'page': page.toString(), 'limit': limit.toString()},
      );
      final response = await ApiClient.get(
        uri,
      ).timeout(const Duration(seconds: 15));

      if (response.statusCode == 200) {
        final body = jsonDecode(response.body);
        final data = body['data'];
        if (data is Map && data.containsKey('items'))
          return data['items'] ?? [];
        return data is List ? data : [];
      }
      return [];
    } catch (_) {
      return [];
    }
  }

  /// Add a product to favorites (POST /favorites/:productId).
  Future<bool> addFavorite(String productId) async {
    try {
      final response = await ApiClient.post(
        Uri.parse(ApiConfig.favoriteUrl(productId)),
      ).timeout(const Duration(seconds: 10));
      return response.statusCode == 200 || response.statusCode == 201;
    } catch (_) {
      return false;
    }
  }

  /// Remove a product from favorites (DELETE /favorites/:productId).
  Future<bool> removeFavorite(String productId) async {
    try {
      final response = await ApiClient.delete(
        Uri.parse(ApiConfig.favoriteUrl(productId)),
      ).timeout(const Duration(seconds: 10));
      return response.statusCode == 200;
    } catch (_) {
      return false;
    }
  }
}
