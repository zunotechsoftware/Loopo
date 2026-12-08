import 'dart:convert';
import 'dart:io';
import '../config/api_config.dart';
import 'api_client.dart';

class KycService {
  /// Requests a signed S3 upload URL for one KYC document image, uploads the
  /// file directly to it, and returns the resulting MediaFile id (what
  /// submitKyc's frontImageId/backImageId/selfieImageId expect).
  ///
  /// [slot] must be 'FRONT', 'BACK', or 'SELFIE'.
  Future<String> uploadDocumentImage({
    required File file,
    required String slot,
  }) async {
    final fileName = file.path.split(Platform.pathSeparator).last;
    final ext = fileName.contains('.')
        ? fileName.split('.').last.toLowerCase()
        : 'jpg';
    final mimeType = switch (ext) {
      'png' => 'image/png',
      'webp' => 'image/webp',
      _ => 'image/jpeg',
    };
    final bytes = await file.readAsBytes();
    if (bytes.length > 5 * 1024 * 1024) {
      throw Exception('The $slot image must be under 5MB.');
    }

    // Uploaded through our API (POST /kyc/upload). The previous flow PUT the
    // file straight to an S3 presigned URL, which failed whenever the
    // storage host wasn't reachable from the device.
    final response = await ApiClient.multipart(
      Uri.parse(ApiConfig.kycDirectUploadUrl),
      fileField: 'file',
      bytes: bytes,
      fileName: fileName,
      mimeType: mimeType,
      fields: {'slot': slot},
    );
    final body = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode != 200 && response.statusCode != 201) {
      throw Exception(
        body['message'] ?? 'Could not upload the $slot image (${response.statusCode})',
      );
    }
    final data = body['data'] as Map<String, dynamic>;
    return data['mediaId'] as String;
  }

  /// Submits (or updates, if [isUpdate]) the current user's KYC application.
  /// All three images must already be uploaded via [uploadDocumentImage].
  Future<Map<String, dynamic>> submitKyc({
    required String documentType,
    required String documentNumber,
    required String frontImageId,
    required String selfieImageId,
    String? backImageId,
    bool isUpdate = false,
  }) async {
    final payload = <String, dynamic>{
      'documentType': documentType,
      'documentNumber': documentNumber,
      'frontImageId': frontImageId,
      'selfieImageId': selfieImageId,
      if (backImageId != null) 'backImageId': backImageId,
      'submit': true,
    };

    final response =
        await (isUpdate
                ? ApiClient.put(
                    Uri.parse(ApiConfig.kycUrl),
                    body: jsonEncode(payload),
                  )
                : ApiClient.post(
                    Uri.parse(ApiConfig.kycUrl),
                    body: jsonEncode(payload),
                  ))
            .timeout(const Duration(seconds: 20));

    final body = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode == 200 || response.statusCode == 201) {
      return body['data'] as Map<String, dynamic>;
    }
    throw Exception(
      body['message'] ?? 'KYC submission failed (${response.statusCode})',
    );
  }

  /// Fetches the current user's latest KYC application, if any.
  /// Returns null if none exists yet (404).
  Future<Map<String, dynamic>?> getMyKyc() async {
    final response = await ApiClient.get(
      Uri.parse(ApiConfig.kycMeUrl),
    ).timeout(const Duration(seconds: 15));
    if (response.statusCode == 404) return null;
    final body = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode == 200) {
      return body['data'] as Map<String, dynamic>;
    }
    throw Exception(
      body['message'] ?? 'Could not load KYC status (${response.statusCode})',
    );
  }
}
