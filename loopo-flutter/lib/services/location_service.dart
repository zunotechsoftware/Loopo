import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:geocoding/geocoding.dart';
import 'package:geolocator/geolocator.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

class LocationService extends ChangeNotifier {
  static final LocationService _instance = LocationService._internal();
  factory LocationService() => _instance;
  LocationService._internal();

  static const String _storageKey = 'loopo_location';

  String _currentCity = 'Bangalore';
  String _currentState = 'Karnataka';
  String _currentCountry = 'India';
  double? _latitude = 12.9716;
  double? _longitude = 77.5946;
  bool _isRealGps = false;
  bool _isInitialized = false;
  bool _hasSavedLocation = false;

  String get currentCity => _currentCity;
  String get currentState => _currentState;
  String get currentCountry => _currentCountry;
  String get formattedLocation => '$_currentCity, $_currentCountry';
  String get displayName => '$_currentCity, $_currentState';
  double? get latitude => _latitude;
  double? get longitude => _longitude;
  bool get isRealGps => _isRealGps;
  bool get hasSavedLocation => _hasSavedLocation;

  static const List<Map<String, String>> popularCities = [
    {'city': 'Bangalore', 'state': 'Karnataka', 'country': 'India'},
    {'city': 'Mumbai', 'state': 'Maharashtra', 'country': 'India'},
    {'city': 'Delhi NCR', 'state': 'Delhi', 'country': 'India'},
    {'city': 'Hyderabad', 'state': 'Telangana', 'country': 'India'},
    {'city': 'Chennai', 'state': 'Tamil Nadu', 'country': 'India'},
    {'city': 'Pune', 'state': 'Maharashtra', 'country': 'India'},
    {'city': 'Kolkata', 'state': 'West Bengal', 'country': 'India'},
    {'city': 'Ahmedabad', 'state': 'Gujarat', 'country': 'India'},
  ];

  /// Load saved location from SharedPreferences on app start
  Future<void> loadSavedLocation() async {
    if (_isInitialized) return;
    _isInitialized = true;
    try {
      final prefs = await SharedPreferences.getInstance();
      final saved = prefs.getString(_storageKey);
      if (saved != null) {
        final data = jsonDecode(saved) as Map<String, dynamic>;
        _currentCity = data['city'] as String? ?? 'Bangalore';
        _currentState = data['state'] as String? ?? 'Karnataka';
        _currentCountry = data['country'] as String? ?? 'India';
        _latitude = (data['latitude'] as num?)?.toDouble();
        _longitude = (data['longitude'] as num?)?.toDouble();
        _isRealGps = data['isGps'] as bool? ?? false;
        _hasSavedLocation = true;
        debugPrint('Restored saved location: $_currentCity, $_currentState');
        notifyListeners();
      }
    } catch (e) {
      debugPrint('Failed to load saved location: $e');
    }
  }

  /// Persist current location to SharedPreferences
  Future<void> _saveLocation() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_storageKey, jsonEncode({
        'city': _currentCity,
        'state': _currentState,
        'country': _currentCountry,
        'latitude': _latitude,
        'longitude': _longitude,
        'isGps': _isRealGps,
      }));
    } catch (e) {
      debugPrint('Failed to save location: $e');
    }
  }

  void setLocation({
    required String city,
    required String state,
    required String country,
    double? lat,
    double? lng,
    bool isGps = false,
  }) {
    _currentCity = city;
    _currentState = state;
    _currentCountry = country;
    if (lat != null) _latitude = lat;
    if (lng != null) _longitude = lng;
    _isRealGps = isGps;
    _hasSavedLocation = true;
    _saveLocation();
    notifyListeners();
  }

  /// Why the last [detectCurrentLocation] call didn't get a GPS fix (null
  /// when GPS worked). Screens show this so the user knows to enable
  /// location services or grant permission.
  String? _lastError;
  String? get lastError => _lastError;

  /// 'gps', 'ip' (approximate, from the network) or 'none' (failed - the
  /// previous location was kept) for the last detection.
  String _lastSource = 'none';
  String get lastSource => _lastSource;

  /// True when location permission is permanently denied, so the UI can
  /// offer to open the app's settings.
  bool _permissionBlocked = false;
  bool get permissionBlocked => _permissionBlocked;

  Future<bool> openSettings() =>
      _permissionBlocked ? Geolocator.openAppSettings() : Geolocator.openLocationSettings();

  /// Real GPS location (Android, iOS and web), with reverse geocoding.
  ///
  /// Fixes over the previous version:
  /// - a 4s timeout at medium accuracy often expired before a cold GPS fix,
  ///   so phones silently fell back to the much less accurate IP lookup;
  ///   now waits up to 15s and falls back to the last known position;
  /// - if reverse geocoding failed (e.g. no network for the geocoder, or the
  ///   web build, where the geocoding plugin isn't available) the real GPS
  ///   fix was thrown away; now the coordinates are always kept;
  /// - when everything failed it set the location to "Bangalore" while
  ///   keeping whatever coordinates were there before, so the city and the
  ///   coordinates used for "Near me" could disagree. Now a failure leaves
  ///   the previous location untouched and reports why.
  Future<Map<String, String>> detectCurrentLocation() async {
    _lastError = null;
    _permissionBlocked = false;
    Position? position;

    try {
      if (!await Geolocator.isLocationServiceEnabled()) {
        _lastError = 'Location services are turned off on this device.';
      } else {
        var permission = await Geolocator.checkPermission();
        if (permission == LocationPermission.denied) {
          permission = await Geolocator.requestPermission();
        }
        if (permission == LocationPermission.deniedForever) {
          _permissionBlocked = true;
          _lastError = 'Location permission is blocked. Allow it in Settings to use GPS.';
        } else if (permission == LocationPermission.denied ||
            permission == LocationPermission.unableToDetermine) {
          _lastError = 'Location permission was not granted.';
        } else {
          try {
            position = await Geolocator.getCurrentPosition(
              locationSettings: const LocationSettings(
                accuracy: LocationAccuracy.high,
                timeLimit: Duration(seconds: 15),
              ),
            );
          } catch (e) {
            debugPrint('GPS fix failed: $e');
            if (!kIsWeb) {
              position = await Geolocator.getLastKnownPosition();
            }
            if (position == null) {
              _lastError = 'Could not get a GPS fix. Try again outdoors or near a window.';
            }
          }
        }
      }
    } catch (e) {
      debugPrint('Location error: $e');
      _lastError ??= 'Could not access the device location.';
    }

    if (position != null) {
      final place = await _reverseGeocode(position.latitude, position.longitude);
      setLocation(
        city: place['city']!,
        state: place['state']!,
        country: place['country']!,
        lat: position.latitude,
        lng: position.longitude,
        isGps: true,
      );
      _lastSource = 'gps';
      return place;
    }

    return _fallbackIpLocation();
  }

  /// City / state / country for coordinates: the native geocoder first
  /// (Android / iOS), then BigDataCloud's free keyless endpoint (the same one
  /// the website uses), then a neutral label - never discarding the fix.
  Future<Map<String, String>> _reverseGeocode(double lat, double lng) async {
    if (!kIsWeb) {
      try {
        final placemarks = await placemarkFromCoordinates(lat, lng)
            .timeout(const Duration(seconds: 6));
        if (placemarks.isNotEmpty) {
          final p = placemarks.first;
          final city = [p.locality, p.subAdministrativeArea, p.administrativeArea]
              .firstWhere((v) => v != null && v.isNotEmpty, orElse: () => null);
          if (city != null) {
            return {
              'city': city,
              'state': p.administrativeArea ?? '',
              'country': p.country ?? '',
            };
          }
        }
      } catch (e) {
        debugPrint('Native reverse geocoding failed: $e');
      }
    }
    try {
      final res = await http
          .get(Uri.parse(
              'https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=$lat&longitude=$lng&localityLanguage=en'))
          .timeout(const Duration(seconds: 6));
      if (res.statusCode == 200) {
        final geo = jsonDecode(res.body);
        final city = (geo['city']?.toString().isNotEmpty == true ? geo['city'] : geo['locality'])?.toString();
        if (city != null && city.isNotEmpty) {
          return {
            'city': city,
            'state': geo['principalSubdivision']?.toString() ?? '',
            'country': geo['countryName']?.toString() ?? '',
          };
        }
      }
    } catch (e) {
      debugPrint('Web reverse geocoding failed: $e');
    }
    return {'city': 'Current location', 'state': '', 'country': ''};
  }

  /// Approximate, network-based location when GPS isn't available. Only
  /// applied when the lookup returns real coordinates.
  Future<Map<String, String>> _fallbackIpLocation() async {
    try {
      final response = await http
          .get(Uri.parse('https://ipapi.co/json/'))
          .timeout(const Duration(seconds: 6));

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        final lat = double.tryParse(data['latitude']?.toString() ?? '');
        final lng = double.tryParse(data['longitude']?.toString() ?? '');
        final city = data['city']?.toString();
        if (lat != null && lng != null && city != null && city.isNotEmpty) {
          final region = data['region']?.toString() ?? '';
          final country = data['country_name']?.toString() ?? '';
          setLocation(city: city, state: region, country: country, lat: lat, lng: lng, isGps: false);
          _lastSource = 'ip';
          return {'city': city, 'state': region, 'country': country};
        }
      }
    } catch (e) {
      debugPrint('IP fallback error: $e');
    }

    _lastSource = 'none';
    _lastError ??= 'Could not detect your location.';
    return {'city': _currentCity, 'state': _currentState, 'country': _currentCountry, 'failed': 'true'};
  }
}
