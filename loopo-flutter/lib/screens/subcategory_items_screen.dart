import 'package:flutter/material.dart';
import '../services/category_service.dart';
import '../theme/app_colors.dart';
import 'product_detail_screen.dart';

class SubcategoryItemsScreen extends StatefulWidget {
  final String categoryName;
  final String categoryId;
  final List<dynamic> subcategories;
  final String initialSubcategoryId;

  const SubcategoryItemsScreen({
    super.key,
    required this.categoryName,
    this.categoryId = '',
    this.subcategories = const [],
    this.initialSubcategoryId = '',
  });

  @override
  State<SubcategoryItemsScreen> createState() => _SubcategoryItemsScreenState();
}

class _SubcategoryItemsScreenState extends State<SubcategoryItemsScreen> {
  int _selectedSubcategoryIndex = 0; // 0 means 'All'

  List<Map<String, String>> _subCategoryList = [
    {'name': 'All', 'id': 'all'},
  ];

  final CategoryService _categoryService = CategoryService();
  List<dynamic> _apiProducts = [];
  bool _isLoadingApiProducts = true;

  @override
  void initState() {
    super.initState();
    _setSubcategories(widget.subcategories);
    _fetchApiData();
  }

  void _setSubcategories(List<dynamic> subcategories) {
    _subCategoryList = [
      {'name': 'All', 'id': 'all'},
      ...subcategories.map(
        (sub) => {
          'name': (sub['name'] ?? sub['label'] ?? '').toString(),
          'id': (sub['id'] ?? '').toString(),
        },
      ),
    ];
    final initial = _subCategoryList.indexWhere(
      (s) => s['id'] == widget.initialSubcategoryId,
    );
    if (initial > 0) _selectedSubcategoryIndex = initial;
  }

  Future<void> _fetchApiData() async {
    if (widget.subcategories.isEmpty) {
      final apiSubcats = await _categoryService.getSubcategories(
        widget.categoryId.isNotEmpty ? widget.categoryId : widget.categoryName,
      );
      if (!mounted) return;
      if (apiSubcats.isNotEmpty) {
        setState(() => _setSubcategories(apiSubcats));
      }
    }
    await _fetchProducts();
  }

  Future<void> _fetchProducts() async {
    final index = _selectedSubcategoryIndex;
    setState(() => _isLoadingApiProducts = true);
    final products = await _categoryService.searchProducts(
      categoryId: widget.categoryId.isNotEmpty ? widget.categoryId : null,
      subcategoryId: index > 0 ? _subCategoryList[index]['id'] : null,
      // Only fall back to text search when no category id is available.
      query: widget.categoryId.isEmpty ? widget.categoryName : null,
    );
    // Ignore a response for a tab the user has already left.
    if (!mounted || index != _selectedSubcategoryIndex) return;
    setState(() {
      _apiProducts = products;
      _isLoadingApiProducts = false;
    });
  }

  List<Map<String, dynamic>> _filteredProducts() {
    return _apiProducts.whereType<Map>().map((p) {
      final location = p['location'] is Map ? p['location'] as Map : {};
      final images = p['images'] is List ? p['images'] as List : [];
      final first = images.isNotEmpty && images.first is Map
          ? images.first as Map
          : {};
      final condition = (p['condition'] ?? '')
          .toString()
          .split('_')
          .map((w) => w.isEmpty ? w : '${w[0]}${w.substring(1).toLowerCase()}')
          .join(' ');
      return <String, dynamic>{
        'id': p['id']?.toString() ?? '',
        'title': (p['title'] ?? 'Untitled Listing').toString(),
        'price': '₹${p['price'] ?? 0}',
        'location': (location['city'] ?? '').toString(),
        'condition': condition,
        'imageUrl': (first['thumbnailUrl'] ?? first['originalUrl'] ?? '')
            .toString(),
      };
    }).toList();
  }

  @override
  Widget build(BuildContext context) {
    final items = _filteredProducts();

    return Scaffold(
      backgroundColor: const Color(0xFFF5F7FA),
      appBar: AppBar(
        backgroundColor: Colors.white,
        elevation: 0,
        leading: IconButton(
          icon: const Icon(
            Icons.arrow_back_ios_new,
            color: AppColors.appDark,
            size: 18,
          ),
          onPressed: () => Navigator.pop(context),
        ),
        title: Text(
          widget.categoryName,
          style: const TextStyle(
            color: AppColors.appDark,
            fontWeight: FontWeight.bold,
            fontSize: 18,
          ),
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.search_rounded, color: AppColors.appDark),
            onPressed: () {},
          ),
          IconButton(
            icon: const Icon(Icons.tune_rounded, color: AppColors.appDark),
            onPressed: () {},
          ),
        ],
      ),
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // ── Horizontal Subcategory Tab Selector Bar ───────────────────────
          Container(
            color: Colors.white,
            padding: const EdgeInsets.symmetric(vertical: 12),
            child: SizedBox(
              height: 38,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 16),
                separatorBuilder: (_, _) => const SizedBox(width: 8),
                itemCount: _subCategoryList.length,
                itemBuilder: (context, index) {
                  final sub = _subCategoryList[index];
                  final isSelected = index == _selectedSubcategoryIndex;

                  return GestureDetector(
                    onTap: () {
                      setState(() {
                        _selectedSubcategoryIndex = index;
                      });
                      _fetchProducts();
                    },
                    child: AnimatedContainer(
                      duration: const Duration(milliseconds: 200),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 16,
                        vertical: 8,
                      ),
                      decoration: BoxDecoration(
                        color: isSelected
                            ? AppColors.appGreen
                            : const Color(0xFFF1F5F9),
                        borderRadius: BorderRadius.circular(20),
                        boxShadow: isSelected
                            ? [
                                BoxShadow(
                                  color: AppColors.appGreen.withValues(
                                    alpha: 0.3,
                                  ),
                                  blurRadius: 8,
                                  offset: const Offset(0, 3),
                                ),
                              ]
                            : [],
                      ),
                      child: Text(
                        sub['name']!,
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: isSelected
                              ? FontWeight.bold
                              : FontWeight.w600,
                          color: isSelected ? Colors.white : AppColors.appDark,
                        ),
                      ),
                    ),
                  );
                },
              ),
            ),
          ),

          const SizedBox(height: 12),

          // Subcategory item count header
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  '${_subCategoryList[_selectedSubcategoryIndex]['name']} Items',
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.bold,
                    color: AppColors.appDark,
                  ),
                ),
                Text(
                  '${items.length} listings found',
                  style: const TextStyle(fontSize: 12, color: Colors.black45),
                ),
              ],
            ),
          ),

          const SizedBox(height: 12),

          // ── Items Grid ────────────────────────────────────────────────────
          Expanded(
            child: _isLoadingApiProducts
                ? const Center(
                    child: CircularProgressIndicator(color: AppColors.appGreen),
                  )
                : items.isEmpty
                ? _buildEmptySubcategoryState()
                : GridView.builder(
                    padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
                    physics: const BouncingScrollPhysics(),
                    gridDelegate:
                        const SliverGridDelegateWithFixedCrossAxisCount(
                          crossAxisCount: 2,
                          childAspectRatio: 0.72,
                          crossAxisSpacing: 12,
                          mainAxisSpacing: 12,
                        ),
                    itemCount: items.length,
                    itemBuilder: (context, index) {
                      final item = items[index];
                      return _buildProductCard(item);
                    },
                  ),
          ),
        ],
      ),
    );
  }

  Widget _buildEmptySubcategoryState() {
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              color: Colors.white,
              shape: BoxShape.circle,
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.04),
                  blurRadius: 16,
                ),
              ],
            ),
            child: const Icon(
              Icons.search_off_rounded,
              size: 48,
              color: Colors.black38,
            ),
          ),
          const SizedBox(height: 16),
          Text(
            'No items in ${_subCategoryList[_selectedSubcategoryIndex]['name']}',
            style: const TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.bold,
              color: AppColors.appDark,
            ),
          ),
          const SizedBox(height: 6),
          const Text(
            'Check back soon or explore other subcategories.',
            style: TextStyle(fontSize: 12, color: Colors.black45),
          ),
        ],
      ),
    );
  }

  Widget _buildProductCard(Map<String, dynamic> item) {
    final title = item['title'].toString();
    final price = item['price'].toString();
    final location = item['location'].toString();
    final accent = (item['accent'] as Color?) ?? const Color(0xFF5C6BC0);

    return GestureDetector(
      onTap: () {
        Navigator.push(
          context,
          MaterialPageRoute(builder: (_) => ProductDetailScreen(product: item)),
        );
      },
      child: Container(
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(20),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.05),
              blurRadius: 12,
              offset: const Offset(0, 4),
            ),
          ],
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Image card header
            Expanded(
              child: Container(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    colors: [
                      accent.withValues(alpha: 0.15),
                      accent.withValues(alpha: 0.05),
                    ],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                  borderRadius: const BorderRadius.vertical(
                    top: Radius.circular(20),
                  ),
                ),
                child: Stack(
                  children: [
                    Center(
                      child: Icon(
                        Icons.shopping_bag_outlined,
                        size: 42,
                        color: accent,
                      ),
                    ),
                    if ((item['imageUrl'] ?? '').toString().isNotEmpty)
                      Positioned.fill(
                        child: ClipRRect(
                          borderRadius: const BorderRadius.vertical(
                            top: Radius.circular(20),
                          ),
                          child: Image.network(
                            item['imageUrl'].toString(),
                            fit: BoxFit.cover,
                            errorBuilder: (_, _, _) => const SizedBox.shrink(),
                          ),
                        ),
                      ),
                    Positioned(
                      top: 8,
                      right: 8,
                      child: Container(
                        padding: const EdgeInsets.all(5),
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.9),
                          shape: BoxShape.circle,
                        ),
                        child: const Icon(
                          Icons.favorite_border,
                          size: 14,
                          color: Colors.black38,
                        ),
                      ),
                    ),
                    Positioned(
                      top: 8,
                      left: 8,
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 6,
                          vertical: 2,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.appGreen,
                          borderRadius: BorderRadius.circular(6),
                        ),
                        child: Text(
                          item['condition'] ?? 'Verified',
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 9,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            // Details
            Padding(
              padding: const EdgeInsets.all(10),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    price,
                    style: const TextStyle(
                      fontWeight: FontWeight.bold,
                      fontSize: 14,
                      color: AppColors.appGreen,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    title,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: AppColors.appDark,
                      height: 1.2,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Row(
                    children: [
                      const Icon(
                        Icons.location_on_outlined,
                        size: 10,
                        color: Colors.black38,
                      ),
                      const SizedBox(width: 2),
                      Expanded(
                        child: Text(
                          location,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 10,
                            color: Colors.black38,
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
