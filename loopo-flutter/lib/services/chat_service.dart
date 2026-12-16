import 'dart:convert';
import '../config/api_config.dart';
import 'api_client.dart';

class ChatService {
  /// Fetch all chat conversations for the current user.
  /// Optionally filter by [type]: 'buying' or 'selling'.
  Future<List<dynamic>> getConversations({String? type}) async {
    try {
      final queryParams = <String, String>{};
      if (type != null && type.isNotEmpty) queryParams['type'] = type;

      final uri = Uri.parse(
        ApiConfig.chatConversationsUrl,
      ).replace(queryParameters: queryParams.isNotEmpty ? queryParams : null);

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

  /// Fetch messages for a specific conversation.
  Future<List<dynamic>> getMessages(
    String conversationId, {
    int page = 1,
    int limit = 50,
  }) async {
    try {
      final uri = Uri.parse(
        '${ApiConfig.chatConversationsUrl}/$conversationId/messages',
      ).replace(
        queryParameters: {
          'limit': limit.toString(),
          'offset': ((page - 1) * limit).toString(),
        },
      );

      final response = await ApiClient.get(
        uri,
      ).timeout(const Duration(seconds: 15));

      if (response.statusCode == 200) {
        final body = jsonDecode(response.body);
        final data = body['data'];
        final List<dynamic> items = data is Map
            ? (data['items'] ?? [])
            : (data is List ? data : []);
        return items.reversed.toList();
      }
      return [];
    } catch (_) {
      return [];
    }
  }

  /// Marks the conversation read up to [messageId].
  Future<void> markRead(String messageId) async {
    try {
      await ApiClient.patch(
        Uri.parse('${ApiConfig.chatMessagesUrl}/$messageId/read'),
      ).timeout(const Duration(seconds: 10));
    } catch (_) {
      // Only affects the unread badge; retried next time the chat opens.
    }
  }

  /// Send a new message in a conversation.
  Future<Map<String, dynamic>?> sendMessage({
    required String conversationId,
    required String content,
    String type = 'TEXT',
  }) async {
    try {
      final response = await ApiClient.post(
        Uri.parse(ApiConfig.chatMessagesUrl),
        body: jsonEncode({
          'conversationId': conversationId,
          'content': content,
          'type': type,
        }),
      ).timeout(const Duration(seconds: 10));

      if (response.statusCode == 200 || response.statusCode == 201) {
        final body = jsonDecode(response.body);
        return body['data'] as Map<String, dynamic>?;
      }
      return null;
    } catch (_) {
      return null;
    }
  }

  /// Start a new conversation for a given listing (product).
  Future<Map<String, dynamic>?> startConversation({
    required String productId,
  }) async {
    try {
      final response = await ApiClient.post(
        Uri.parse(ApiConfig.chatConversationsUrl),
        body: jsonEncode({'productId': productId}),
      ).timeout(const Duration(seconds: 10));

      if (response.statusCode == 200 || response.statusCode == 201) {
        final body = jsonDecode(response.body);
        return body['data'] as Map<String, dynamic>?;
      }
      return null;
    } catch (_) {
      return null;
    }
  }
}
