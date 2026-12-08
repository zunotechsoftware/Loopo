import 'dart:convert';
import '../config/api_config.dart';
import 'api_client.dart';

/// Support tickets for the logged-in user (POST/GET /support/tickets).
/// Tickets created here appear in the admin portal's Support Tickets page,
/// and admin replies show up in [getTicket].
class SupportService {
  Map<String, dynamic> _decode(String body) {
    try {
      final d = jsonDecode(body);
      return d is Map<String, dynamic> ? d : <String, dynamic>{};
    } catch (_) {
      return <String, dynamic>{};
    }
  }

  String _error(Map<String, dynamic> body, int status) {
    final errors = body['errors'];
    if (errors is List && errors.isNotEmpty) return errors.join('. ');
    final msg = body['message'];
    if (msg is List) return msg.join('. ');
    return (msg ?? 'Request failed ($status)').toString();
  }

  Future<List<Map<String, dynamic>>> getMyTickets() async {
    final res = await ApiClient.get(Uri.parse(ApiConfig.supportTicketsUrl))
        .timeout(const Duration(seconds: 20));
    final body = _decode(res.body);
    if (res.statusCode != 200) throw Exception(_error(body, res.statusCode));
    final data = body['data'];
    return data is List ? data.cast<Map<String, dynamic>>() : [];
  }

  Future<Map<String, dynamic>> createTicket({
    required String subject,
    required String message,
    String category = 'General',
  }) async {
    final res = await ApiClient.post(
      Uri.parse(ApiConfig.supportTicketsUrl),
      body: jsonEncode({'subject': subject, 'message': message, 'category': category}),
    ).timeout(const Duration(seconds: 20));
    final body = _decode(res.body);
    if (res.statusCode != 200 && res.statusCode != 201) {
      throw Exception(_error(body, res.statusCode));
    }
    return body['data'] as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> getTicket(String id) async {
    final res = await ApiClient.get(Uri.parse(ApiConfig.supportTicketUrl(id)))
        .timeout(const Duration(seconds: 20));
    final body = _decode(res.body);
    if (res.statusCode != 200) throw Exception(_error(body, res.statusCode));
    return body['data'] as Map<String, dynamic>;
  }

  Future<void> reply(String id, String message) async {
    final res = await ApiClient.post(
      Uri.parse(ApiConfig.supportTicketReplyUrl(id)),
      body: jsonEncode({'message': message}),
    ).timeout(const Duration(seconds: 20));
    if (res.statusCode != 200 && res.statusCode != 201) {
      throw Exception(_error(_decode(res.body), res.statusCode));
    }
  }
}
