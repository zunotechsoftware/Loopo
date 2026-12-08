import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import '../config/api_config.dart';
import '../services/category_service.dart';
import '../services/location_service.dart';
import '../services/saved_search_service.dart';
import '../services/auth_session.dart';
import '../theme/app_colors.dart';
import 'product_detail_screen.dart';

/// Real marketplace search (GET /search).
///
/// This screen used to filter a hardcoded list of six fake listings with a
/// hardcoded category list, so price range, category ("Vehicles" vs "Cars")
/// and "Near me" never touched real data. Every filter is now applied
/// server-side, and "Near me" runs a real geo-radius search around the
/// user's current location.
class SearchScreen extends StatefulWidget {
  final String initialQuery;
  final String? initialCategoryId;
  final bool openFilters;
  final bool nearbyOnly;

  const SearchScreen({
    super.key,
    this.initialQuery = '',
    this.initialCategoryId,
    this.openFilters = false,
    this.nearbyOnly = false,
  });

  @override
  State<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends State<SearchScreen> {
  static const double _maxPrice = 2000000;
  static const _conditions = {
    '': 'Any condition',
    'NEW': 'New',
    'LIKE_NEW': 'Like new',
    'GOOD': 'Good',
    'FAIR': 'Fair',
    'POOR': 'Poor',
  };
  static const _sorts = {
    'newest': 'Newest first',
    'price_asc': 'Price: low to high',
    'price_desc': 'Price: high to low',
    'distance': 'Nearest first',
  };

  final _categoryService = CategoryService();
  final _location = LocationService();
  late final TextEditingController _searchController;
  Timer? _debounce;

  List<Map<String, dynamic>> _categories = [];
  String? _categoryId;
  RangeValues _priceRange = const RangeValues(0, _maxPrice);
  String _condition = '';
  String _sort = 'newest';
  bool _nearby = false;
  double _radiusKm = 15;
  bool _detecting = false;

  List<Map<String, dynamic>> _results = [];
  int _total = 0;
  bool _loading = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _searchController = TextEditingController(text: widget.initialQuery);
    _categoryId = widget.initialCategoryId;
    _nearby = widget.nearbyOnly;
    _loadCategories();
    _search();
    if (widget.openFilters) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _openFilters());
    }
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _loadCategories() async {
    final list = await _categoryService.getRootCategories();
    if (!mounted) return;
    setState(() {
      _categories = list.whereType<Map>().map((c) => Map<String, dynamic>.from(c)).toList();
    });
  }

  bool get _priceFiltered => _priceRange.start > 0 || _priceRange.end < _maxPrice;

  Future<void> _search() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    final q = <String, String>{'page': '1', 'limit': '40'};
    final text = _searchController.text.trim();
    if (text.isNotEmpty) q['query'] = text;
    if (_categoryId != null) q['categoryId'] = _categoryId!;
    if (_priceRange.start > 0) q['minPrice'] = _priceRange.start.round().toString();
    if (_priceRange.end < _maxPrice) q['maxPrice'] = _priceRange.end.round().toString();
    if (_condition.isNotEmpty) q['condition'] = _condition;
    final lat = _location.latitude;
    final lng = _location.longitude;
    final useGeo = _nearby && lat != null && lng != null;
    if (useGeo) {
      q['latitude'] = lat.toString();
      q['longitude'] = lng.toString();
      q['radiusKm'] = _radiusKm.round().toString();
    }
    switch (_sort) {
      case 'price_asc':
        q['sortBy'] = 'price';
        q['sortOrder'] = 'asc';
      case 'price_desc':
        q['sortBy'] = 'price';
        q['sortOrder'] = 'desc';
      case 'distance':
        if (useGeo) {
          q['sortBy'] = 'distance';
          q['sortOrder'] = 'asc';
        }
      default:
        q['sortBy'] = 'createdAt';
        q['sortOrder'] = 'desc';
    }
    try {
      final uri = Uri.parse(ApiConfig.searchUrl).replace(queryParameters: q);
      final res = await http.get(uri, headers: {'Accept': 'application/json'}).timeout(const Duration(seconds: 15));
      final body = jsonDecode(res.body);
      if (res.statusCode != 200) {
        throw Exception(body is Map ? (body['message'] ?? 'Search failed') : 'Search failed');
      }
      final data = body is Map ? body['data'] : null;
      final items = data is Map && data['items'] is List ? data['items'] as List : const [];
      if (!mounted) return;
      setState(() {
        _results = items.whereType<Map>().map((m) => Map<String, dynamic>.from(m)).toList();
        _total = data is Map && data['total'] is num ? (data['total'] as num).toInt() : _results.length;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = 'Could not load results. Pull down to retry.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _onQueryChanged(String _) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 450), _search);
  }

  Future<bool> _ensureLocation() async {
    // The location service starts with Bangalore coordinates as a default;
    // only trust them if the user picked a location or GPS confirmed it.
    final known = _location.hasSavedLocation || _location.isRealGps;
    if (known && _location.latitude != null && _location.longitude != null) return true;
    setState(() => _detecting = true);
    try {
      await _location.detectCurrentLocation();
    } catch (_) {/* handled below */}
    if (mounted) setState(() => _detecting = false);
    final ok = _location.lastSource != 'none' && _location.latitude != null && _location.longitude != null;
    if (!ok && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(_location.lastError ?? 'Could not get your location.'),
          action: SnackBarAction(label: 'Settings', onPressed: () => _location.openSettings()),
        ),
      );
    }
    return ok;
  }

  Future<void> _toggleNearby() async {
    if (!_nearby && !await _ensureLocation()) return;
    setState(() => _nearby = !_nearby);
    _search();
  }

  Future<void> _saveSearch() async {
    final text = _searchController.text.trim();
    if (!AuthSession.isLoggedIn) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Please log in to save searches')));
      return;
    }
    if (text.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Type something to search first')));
      return;
    }
    try {
      await SavedSearchService().create(query: text, categoryId: _categoryId, city: _location.currentCity);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Search saved. You will be alerted about new matches.')));
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))));
    }
  }

  String _formatPrice(num v) {
    final s = v.round().toString();
    if (s.length <= 3) return '₹$s';
    final last3 = s.substring(s.length - 3);
    var rest = s.substring(0, s.length - 3);
    final parts = <String>[];
    while (rest.length > 2) {
      parts.insert(0, rest.substring(rest.length - 2));
      rest = rest.substring(0, rest.length - 2);
    }
    if (rest.isNotEmpty) parts.insert(0, rest);
    return '₹${parts.join(',')},$last3';
  }

  Future<void> _openFilters() async {
    String? cat = _categoryId;
    RangeValues price = _priceRange;
    String condition = _condition;
    String sort = _sort;
    bool nearby = _nearby;
    double radius = _radiusKm;
    final minCtl = TextEditingController(text: price.start > 0 ? price.start.round().toString() : '');
    final maxCtl = TextEditingController(text: price.end < _maxPrice ? price.end.round().toString() : '');

    final applied = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) => Padding(
          padding: EdgeInsets.fromLTRB(20, 16, 20, MediaQuery.of(ctx).viewInsets.bottom + 20),
          child: SingleChildScrollView(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Center(
                  child: Container(width: 40, height: 4, decoration: BoxDecoration(color: Colors.grey.shade300, borderRadius: BorderRadius.circular(2))),
                ),
                const SizedBox(height: 16),
                Row(children: [
                  const Expanded(child: Text('Filters', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800))),
                  TextButton(
                    onPressed: () => setSheet(() {
                      cat = null;
                      price = const RangeValues(0, _maxPrice);
                      minCtl.clear();
                      maxCtl.clear();
                      condition = '';
                      sort = 'newest';
                      nearby = false;
                    }),
                    child: const Text('Clear all'),
                  ),
                ]),
                const SizedBox(height: 8),
                const Text('Category', style: TextStyle(fontWeight: FontWeight.bold)),
                const SizedBox(height: 8),
                Wrap(spacing: 8, runSpacing: 8, children: [
                  ChoiceChip(label: const Text('All'), selected: cat == null, onSelected: (_) => setSheet(() => cat = null)),
                  ..._categories.map((c) => ChoiceChip(
                        label: Text((c['name'] ?? '').toString()),
                        selected: cat == c['id'],
                        selectedColor: AppColors.appGreen.withValues(alpha: 0.15),
                        onSelected: (_) => setSheet(() => cat = c['id']?.toString()),
                      )),
                ]),
                const SizedBox(height: 20),
                const Text('Price range (₹)', style: TextStyle(fontWeight: FontWeight.bold)),
                const SizedBox(height: 8),
                Row(children: [
                  Expanded(
                    child: TextField(
                      controller: minCtl,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(labelText: 'Min', border: OutlineInputBorder(), isDense: true),
                    ),
                  ),
                  const Padding(padding: EdgeInsets.symmetric(horizontal: 8), child: Text('–')),
                  Expanded(
                    child: TextField(
                      controller: maxCtl,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(labelText: 'Max', border: OutlineInputBorder(), isDense: true),
                    ),
                  ),
                ]),
                const SizedBox(height: 20),
                const Text('Condition', style: TextStyle(fontWeight: FontWeight.bold)),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: _conditions.entries
                      .map((e) => ChoiceChip(
                            label: Text(e.value),
                            selected: condition == e.key,
                            onSelected: (_) => setSheet(() => condition = e.key),
                          ))
                      .toList(),
                ),
                const SizedBox(height: 20),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Near me', style: TextStyle(fontWeight: FontWeight.bold)),
                  subtitle: Text(nearby ? 'Within ${radius.round()} km of ${_location.currentCity}' : 'Show listings anywhere'),
                  value: nearby,
                  activeTrackColor: AppColors.appGreen,
                  onChanged: (v) async {
                    if (v && !await _ensureLocation()) return;
                    setSheet(() => nearby = v);
                  },
                ),
                if (nearby)
                  Slider(
                    value: radius,
                    min: 1,
                    max: 100,
                    divisions: 99,
                    label: '${radius.round()} km',
                    activeColor: AppColors.appGreen,
                    onChanged: (v) => setSheet(() => radius = v),
                  ),
                const SizedBox(height: 12),
                const Text('Sort by', style: TextStyle(fontWeight: FontWeight.bold)),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: _sorts.entries
                      .where((e) => e.key != 'distance' || nearby)
                      .map((e) => ChoiceChip(
                            label: Text(e.value),
                            selected: sort == e.key,
                            onSelected: (_) => setSheet(() => sort = e.key),
                          ))
                      .toList(),
                ),
                const SizedBox(height: 20),
                SizedBox(
                  width: double.infinity,
                  height: 50,
                  child: ElevatedButton(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.appGreen,
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                    ),
                    onPressed: () {
                      final min = double.tryParse(minCtl.text.trim()) ?? 0;
                      final max = double.tryParse(maxCtl.text.trim()) ?? _maxPrice;
                      if (min < 0 || max < 0 || min > max) {
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(content: Text('Min price must be less than max price')),
                        );
                        return;
                      }
                      price = RangeValues(min, max.clamp(0, _maxPrice).toDouble());
                      Navigator.pop(ctx, true);
                    },
                    child: const Text('Apply filters', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 15)),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );

    if (applied == true) {
      setState(() {
        _categoryId = cat;
        _priceRange = price;
        _condition = condition;
        _sort = (sort == 'distance' && !nearby) ? 'newest' : sort;
        _nearby = nearby;
        _radiusKm = radius;
      });
      _search();
    }
  }

  @override
  Widget build(BuildContext context) {
    final catName = _categoryId == null
        ? null
        : _categories.firstWhere((c) => c['id'] == _categoryId, orElse: () => const {})['name']?.toString();
    final activeChips = <Widget>[
      if (catName != null)
        InputChip(label: Text(catName), onDeleted: () { setState(() => _categoryId = null); _search(); }),
      if (_priceFiltered)
        InputChip(
          label: Text('${_formatPrice(_priceRange.start)} – ${_priceRange.end >= _maxPrice ? 'Any' : _formatPrice(_priceRange.end)}'),
          onDeleted: () { setState(() => _priceRange = const RangeValues(0, _maxPrice)); _search(); },
        ),
      if (_condition.isNotEmpty)
        InputChip(label: Text(_conditions[_condition]!), onDeleted: () { setState(() => _condition = ''); _search(); }),
    ];

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        backgroundColor: Colors.white,
        elevation: 0,
        iconTheme: const IconThemeData(color: AppColors.appDark),
        titleSpacing: 0,
        title: TextField(
          controller: _searchController,
          autofocus: widget.initialQuery.isEmpty && !widget.openFilters,
          textInputAction: TextInputAction.search,
          onChanged: _onQueryChanged,
          onSubmitted: (_) => _search(),
          decoration: const InputDecoration(hintText: 'Search mobiles, cars, furniture…', border: InputBorder.none),
        ),
        actions: [
          IconButton(tooltip: 'Save search', icon: const Icon(Icons.bookmark_add_outlined), onPressed: _saveSearch),
          IconButton(tooltip: 'Filters', icon: const Icon(Icons.tune), onPressed: _openFilters),
        ],
      ),
      body: Column(
        children: [
          Container(
            color: Colors.white,
            padding: const EdgeInsets.fromLTRB(12, 0, 12, 8),
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(children: [
                FilterChip(
                  avatar: _detecting
                      ? const SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2))
                      : Icon(Icons.near_me, size: 16, color: _nearby ? Colors.white : AppColors.appGreen),
                  label: Text(_nearby ? 'Near me · ${_radiusKm.round()} km' : 'Near me'),
                  selected: _nearby,
                  showCheckmark: false,
                  selectedColor: AppColors.appGreen,
                  labelStyle: TextStyle(color: _nearby ? Colors.white : AppColors.appDark, fontWeight: FontWeight.w600),
                  onSelected: _detecting ? null : (_) => _toggleNearby(),
                ),
                const SizedBox(width: 8),
                ...activeChips.expand((w) => [w, const SizedBox(width: 8)]),
              ]),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
            child: Row(children: [
              Expanded(
                child: Text(_loading ? 'Searching…' : '$_total result${_total == 1 ? '' : 's'}',
                    style: const TextStyle(fontWeight: FontWeight.w600, color: Color(0xFF64748B))),
              ),
              Text(_sorts[_sort]!, style: const TextStyle(fontSize: 12, color: Color(0xFF64748B))),
            ]),
          ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: _search,
              child: _loading && _results.isEmpty
                  ? const Center(child: CircularProgressIndicator())
                  : _error != null
                      ? ListView(children: [const SizedBox(height: 120), Center(child: Text(_error!))])
                      : _results.isEmpty
                          ? ListView(children: const [
                              SizedBox(height: 120),
                              Icon(Icons.search_off, size: 48, color: Colors.grey),
                              SizedBox(height: 12),
                              Center(child: Text('No listings match your search.')),
                            ])
                          : GridView.builder(
                              padding: const EdgeInsets.all(12),
                              gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                                crossAxisCount: 2,
                                mainAxisSpacing: 12,
                                crossAxisSpacing: 12,
                                childAspectRatio: 0.72,
                              ),
                              itemCount: _results.length,
                              itemBuilder: (_, i) => _ResultCard(
                                item: _results[i],
                                priceText: _formatPrice((_results[i]['price'] as num?) ?? 0),
                              ),
                            ),
            ),
          ),
        ],
      ),
    );
  }
}

class _ResultCard extends StatelessWidget {
  const _ResultCard({required this.item, required this.priceText});
  final Map<String, dynamic> item;
  final String priceText;

  @override
  Widget build(BuildContext context) {
    final images = item['images'] is List ? item['images'] as List : const [];
    String imageUrl = '';
    if (images.isNotEmpty && images.first is Map) {
      final first = images.first as Map;
      imageUrl = (first['thumbnailUrl'] ?? first['originalUrl'] ?? '').toString();
    }
    final location = item['location'] is Map ? item['location'] as Map : const {};
    final distance = item['distance'];
    final place = (location['area'] ?? location['city'] ?? '').toString();

    return GestureDetector(
      onTap: () => Navigator.push(
        context,
        MaterialPageRoute(builder: (_) => ProductDetailScreen(product: {'id': item['id']?.toString() ?? ''})),
      ),
      child: Container(
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: const Color(0xFFE2E8F0)),
        ),
        clipBehavior: Clip.antiAlias,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: imageUrl.isEmpty
                  ? Container(
                      color: const Color(0xFFF1F5F9),
                      child: const Center(child: Icon(Icons.image_outlined, color: Colors.grey, size: 36)),
                    )
                  : Image.network(
                      imageUrl,
                      width: double.infinity,
                      fit: BoxFit.cover,
                      errorBuilder: (_, __, ___) => Container(
                        color: const Color(0xFFF1F5F9),
                        child: const Center(child: Icon(Icons.broken_image_outlined, color: Colors.grey)),
                      ),
                    ),
            ),
            Padding(
              padding: const EdgeInsets.all(10),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(priceText, style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.appGreen, fontSize: 15)),
                  const SizedBox(height: 2),
                  Text((item['title'] ?? '').toString(),
                      maxLines: 2, overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13)),
                  const SizedBox(height: 4),
                  Row(children: [
                    const Icon(Icons.location_on_outlined, size: 12, color: Color(0xFF94A3B8)),
                    const SizedBox(width: 2),
                    Expanded(
                      child: Text(
                        distance is num ? '$place · ${distance.toStringAsFixed(1)} km' : place,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 11, color: Color(0xFF94A3B8)),
                      ),
                    ),
                  ]),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
