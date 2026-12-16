import 'package:flutter/material.dart';
import '../theme/app_colors.dart';
import '../services/product_service.dart';
import 'sell/sell_flow_screen.dart';
import 'product_detail_screen.dart';

class MyAdsScreen extends StatefulWidget {
  const MyAdsScreen({super.key});

  @override
  State<MyAdsScreen> createState() => _MyAdsScreenState();
}

class _MyAdsScreenState extends State<MyAdsScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabController;
  final TextEditingController _searchController = TextEditingController();
  final ProductService _productService = ProductService();

  String _searchQuery = '';
  List<Map<String, dynamic>> _myAds = [];
  bool _isLoading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 5, vsync: this);
    _tabController.addListener(() {
      if (mounted) setState(() {});
    });
    _fetchMyAds();
  }

  @override
  void dispose() {
    _tabController.dispose();
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _fetchMyAds() async {
    setState(() {
      _isLoading = true;
      _error = null;
    });

    try {
      final rawList = await _productService.getMyListings();
      final mappedList = rawList.map<Map<String, dynamic>>((item) {
        final category = item['category'] is Map ? item['category']['name'] : 'General';
        final statusRaw = (item['status'] ?? 'ACTIVE').toString().toUpperCase();
        // PENDING / UNDER_REVIEW share a tab; REJECTED, PAUSED, EXPIRED and
        // ARCHIVED keep their own status instead of showing as Active.
        final statusMapped = switch (statusRaw) {
          'APPROVED' => 'ACTIVE',
          'UNDER_REVIEW' => 'PENDING',
          _ => statusRaw,
        };

        final locMap = item['location'] is Map ? item['location'] : {};
        final city = locMap['city'] ?? locMap['area'] ?? '';
        final state = locMap['state'] ?? locMap['country'] ?? '';
        final locationStr = [city, state].where((s) => s.toString().isNotEmpty).join(', ');

        List<dynamic> images = item['images'] is List ? item['images'] : [];
        // Real image objects are {originalUrl, thumbnailUrl}, not plain
        // URL strings - `.toString()` on the raw map previously rendered
        // the literal "{originalUrl: ..., thumbnailUrl: ...}" text as a
        // broken image URL.
        String imageUrl = 'assets/images/loopo.png';
        if (images.isNotEmpty && images.first is Map) {
          final first = images.first as Map;
          imageUrl = (first['thumbnailUrl'] ?? first['originalUrl'] ?? imageUrl).toString();
        }

        return {
          'id': item['id']?.toString() ?? '',
          'title': item['title'] ?? 'Untitled Listing',
          'price': item['price'] is num ? (item['price'] as num).toDouble() : 0.0,
          'category': category,
          'status': statusMapped,
          'date': 'Recent',
          'views': item['viewCount'] ?? item['views'] ?? 0,
          'favorites': item['favoriteCount'] ?? item['favorites'] ?? 0,
          'chats': item['chatCount'] ?? 0,
          'imageUrl': imageUrl,
          'accent': const Color(0xFF7C3AED),
          'icon': Icons.shopping_bag_rounded,
          'location': locationStr.isNotEmpty ? locationStr : 'Location details',
          'raw': item,
        };
      }).toList();

      if (mounted) {
        setState(() {
          _myAds = mappedList;
          _isLoading = false;
        });
      }
    } catch (e) {
      // Previously fell back to 2 hardcoded fake listings on any error -
      // indistinguishable from a real successful load. Show the real
      // failure instead (a Retry button already exists in _buildAdsList).
      if (mounted) {
        setState(() {
          _myAds = [];
          _error = 'Could not load your listings. Please try again.';
          _isLoading = false;
        });
      }
    }
  }

  bool _inTab(Map<String, dynamic> ad, String tab) => tab == 'INACTIVE'
      ? !const ['ACTIVE', 'PENDING', 'SOLD'].contains(ad['status'])
      : ad['status'] == tab;

  int _countByStatus(String status) {
    if (status == 'ALL') return _myAds.length;
    return _myAds.where((ad) => _inTab(ad, status)).length;
  }

  List<Map<String, dynamic>> _getFilteredAds(String statusFilter) {
    List<Map<String, dynamic>> list = _myAds;
    if (statusFilter != 'ALL') {
      list = list.where((ad) => _inTab(ad, statusFilter)).toList();
    }
    if (_searchQuery.isNotEmpty) {
      list = list
          .where((ad) => ad['title']
              .toString()
              .toLowerCase()
              .contains(_searchQuery.toLowerCase()))
          .toList();
    }
    return list;
  }

  Future<void> _deleteAd(String id) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
        title: const Text('Delete Listing?', style: TextStyle(fontFamily: 'Poppins', fontWeight: FontWeight.bold)),
        content: const Text('Are you sure you want to delete this listing? This action cannot be undone.', style: TextStyle(fontFamily: 'Poppins')),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancel', style: TextStyle(fontFamily: 'Poppins', color: Colors.grey)),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(context, true),
            style: ElevatedButton.styleFrom(
              backgroundColor: Colors.red,
              foregroundColor: Colors.white,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
            ),
            child: const Text('Delete', style: TextStyle(fontFamily: 'Poppins', fontWeight: FontWeight.bold)),
          ),
        ],
      ),
    );

    if (confirmed == true) {
      setState(() => _isLoading = true);
      try {
        await _productService.deleteListing(id);
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Listing deleted successfully'), backgroundColor: Colors.green),
          );
        }
      } catch (e) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text('Failed to delete: ${e.toString()}'), backgroundColor: Colors.red),
          );
        }
      } finally {
        _fetchMyAds();
      }
    }
  }

  Future<void> _submitForReview(String id) async {
    setState(() => _isLoading = true);
    try {
      await _productService.publishListing(id);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Submitted for review'), backgroundColor: Colors.green),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.toString().replaceFirst('Exception: ', '')), backgroundColor: Colors.red),
        );
      }
    } finally {
      _fetchMyAds();
    }
  }

  Future<void> _editAd(Map<String, dynamic> ad) async {
    final raw = ad['raw'] as Map;
    final updates = await showDialog<Map<String, dynamic>>(
      context: context,
      builder: (_) => _EditAdDialog(
        title: (raw['title'] ?? '').toString(),
        price: (raw['price'] ?? '').toString(),
        description: (raw['description'] ?? '').toString(),
      ),
    );
    if (updates == null || !mounted) return;
    setState(() => _isLoading = true);
    try {
      await _productService.updateListing(ad['id'], updates);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Listing updated'), backgroundColor: Colors.green),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.toString().replaceFirst('Exception: ', '')), backgroundColor: Colors.red),
        );
      }
    } finally {
      _fetchMyAds();
    }
  }

  Future<void> _markAsSold(String id) async {
    setState(() => _isLoading = true);
    try {
      await _productService.markAsSold(id);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Marked as Sold'), backgroundColor: Colors.green),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Failed to update status: ${e.toString()}'), backgroundColor: Colors.red),
        );
      }
    } finally {
      _fetchMyAds();
    }
  }

  @override
  Widget build(BuildContext context) {
    final activeCount = _countByStatus('ACTIVE');
    final totalViews = _myAds.fold<int>(0, (sum, ad) => sum + (ad['views'] as int? ?? 0));
    final totalChats = _myAds.fold<int>(0, (sum, ad) => sum + (ad['chats'] as int? ?? 0));

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        backgroundColor: Colors.white,
        elevation: 0,
        scrolledUnderElevation: 1,
        leading: IconButton(
          onPressed: () {
            if (Navigator.canPop(context)) {
              Navigator.pop(context);
            }
          },
          icon: Container(
            width: 36,
            height: 36,
            decoration: BoxDecoration(
              color: const Color(0xFFF1F5F9),
              borderRadius: BorderRadius.circular(10),
            ),
            child: const Icon(
              Icons.arrow_back_ios_new_rounded,
              color: AppColors.appDark,
              size: 18,
            ),
          ),
        ),
        title: const Text(
          'My Ads',
          style: TextStyle(
            color: AppColors.appDark,
            fontFamily: 'Poppins',
            fontWeight: FontWeight.w800,
            fontSize: 20,
          ),
        ),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: ElevatedButton.icon(
              onPressed: () {
                Navigator.of(context).push(
                  MaterialPageRoute(builder: (_) => const SellFlowScreen()),
                );
              },
              icon: const Icon(Icons.add_rounded, size: 18),
              label: const Text(
                'Post Ad',
                style: TextStyle(
                  fontFamily: 'Poppins',
                  fontWeight: FontWeight.w700,
                  fontSize: 13,
                ),
              ),
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.appGreen,
                foregroundColor: Colors.white,
                elevation: 0,
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
              ),
            ),
          ),
        ],
      ),
      body: Column(
        children: [
          // ── Stat Summary Cards ──────────────────────────────────────────────
          Container(
            color: Colors.white,
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
            child: Column(
              children: [
                Row(
                  children: [
                    Expanded(
                      child: _StatCard(
                        icon: Icons.inventory_2_rounded,
                        iconColor: AppColors.appGreen,
                        label: 'Active Ads',
                        value: '$activeCount',
                        bgColor: const Color(0xFFECFDF5),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: _StatCard(
                        icon: Icons.visibility_rounded,
                        iconColor: AppColors.appBlue,
                        label: 'Total Views',
                        value: '$totalViews',
                        bgColor: const Color(0xFFEFF6FF),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: _StatCard(
                        icon: Icons.chat_bubble_rounded,
                        iconColor: const Color(0xFFF59E0B),
                        label: 'Inquiries',
                        value: '$totalChats',
                        bgColor: const Color(0xFFFFFBEB),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 14),

                // ── Search Field ──────────────────────────────────────────────
                Container(
                  height: 44,
                  decoration: BoxDecoration(
                    color: const Color(0xFFF1F5F9),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: TextField(
                    controller: _searchController,
                    onChanged: (val) => setState(() => _searchQuery = val),
                    style: const TextStyle(fontFamily: 'Poppins', fontSize: 13),
                    decoration: InputDecoration(
                      hintText: 'Search my listings...',
                      hintStyle: TextStyle(
                        fontFamily: 'Poppins',
                        fontSize: 13,
                        color: Colors.grey.shade400,
                      ),
                      prefixIcon: Icon(Icons.search_rounded,
                          size: 20, color: Colors.grey.shade500),
                      suffixIcon: _searchQuery.isNotEmpty
                          ? IconButton(
                              icon: const Icon(Icons.clear_rounded, size: 18),
                              onPressed: () {
                                _searchController.clear();
                                setState(() => _searchQuery = '');
                              },
                            )
                          : null,
                      border: InputBorder.none,
                      contentPadding: const EdgeInsets.symmetric(vertical: 12),
                    ),
                  ),
                ),
              ],
            ),
          ),

          // ── Filter Tabs ───────────────────────────────────────────────────
          Container(
            color: Colors.white,
            child: TabBar(
              controller: _tabController,
              isScrollable: true,
              labelColor: AppColors.appGreen,
              unselectedLabelColor: Colors.grey.shade600,
              indicatorColor: AppColors.appGreen,
              indicatorWeight: 3,
              labelStyle: const TextStyle(
                fontFamily: 'Poppins',
                fontWeight: FontWeight.w700,
                fontSize: 13,
              ),
              unselectedLabelStyle: const TextStyle(
                fontFamily: 'Poppins',
                fontWeight: FontWeight.w500,
                fontSize: 13,
              ),
              tabs: [
                Tab(text: 'All (${_countByStatus('ALL')})'),
                Tab(text: 'Active (${_countByStatus('ACTIVE')})'),
                Tab(text: 'Pending (${_countByStatus('PENDING')})'),
                Tab(text: 'Sold (${_countByStatus('SOLD')})'),
                Tab(text: 'Inactive (${_countByStatus('INACTIVE')})'),
              ],
            ),
          ),

          const Divider(height: 1, color: Color(0xFFE2E8F0)),

          // ── Tab Views (Ad Lists) ──────────────────────────────────────────
          Expanded(
            child: TabBarView(
              controller: _tabController,
              children: [
                _buildAdsList('ALL'),
                _buildAdsList('ACTIVE'),
                _buildAdsList('PENDING'),
                _buildAdsList('SOLD'),
                _buildAdsList('INACTIVE'),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildAdsList(String statusFilter) {
    if (_isLoading) {
      return const Center(
        child: CircularProgressIndicator(color: AppColors.appGreen),
      );
    }

    if (_error != null) {
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Text(
              _error!,
              style: const TextStyle(fontFamily: 'Poppins', color: Colors.redAccent),
            ),
            const SizedBox(height: 12),
            ElevatedButton(
              onPressed: _fetchMyAds,
              child: const Text('Retry', style: TextStyle(fontFamily: 'Poppins')),
            ),
          ],
        ),
      );
    }

    final ads = _getFilteredAds(statusFilter);

    if (ads.isEmpty) {
      return Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(32),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Container(
                width: 80,
                height: 80,
                decoration: BoxDecoration(
                  color: AppColors.appGreen.withValues(alpha: 0.1),
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.sell_outlined,
                  size: 40,
                  color: AppColors.appGreen,
                ),
              ),
              const SizedBox(height: 16),
              Text(
                _searchQuery.isNotEmpty
                    ? 'No listings match "$_searchQuery"'
                    : statusFilter == 'ALL'
                        ? 'You haven\'t posted any ads yet'
                        : 'No $statusFilter listings found',
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontFamily: 'Poppins',
                  fontSize: 16,
                  fontWeight: FontWeight.w700,
                  color: AppColors.appDark,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                'Sell items you no longer need and reach thousands of buyers nearby.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontFamily: 'Poppins',
                  fontSize: 13,
                  color: Colors.grey.shade500,
                ),
              ),
              const SizedBox(height: 24),
              ElevatedButton.icon(
                onPressed: () {
                  Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => const SellFlowScreen()),
                  );
                },
                icon: const Icon(Icons.add_rounded),
                label: const Text(
                  'Post an Ad Now',
                  style: TextStyle(
                    fontFamily: 'Poppins',
                    fontWeight: FontWeight.w700,
                  ),
                ),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.appGreen,
                  foregroundColor: Colors.white,
                  padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 12),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                  ),
                ),
              ),
            ],
          ),
        ),
      );
    }

    return ListView.builder(
      padding: const EdgeInsets.all(16),
      itemCount: ads.length,
      itemBuilder: (context, index) {
        final ad = ads[index];
        return _AdItemCard(
          ad: ad,
          onMarkAsSold: () => _markAsSold(ad['id']),
          onDelete: () => _deleteAd(ad['id']),
          onEdit: () => _editAd(ad),
          onSubmit: () => _submitForReview(ad['id']),
        );
      },
    );
  }
}

// ── Stat Card Component ──────────────────────────────────────────────────────

class _StatCard extends StatelessWidget {
  final IconData icon;
  final Color iconColor;
  final String label;
  final String value;
  final Color bgColor;

  const _StatCard({
    required this.icon,
    required this.iconColor,
    required this.label,
    required this.value,
    required this.bgColor,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
      decoration: BoxDecoration(
        color: bgColor,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: iconColor.withValues(alpha: 0.2)),
      ),
      child: Row(
        children: [
          Icon(icon, size: 20, color: iconColor),
          const SizedBox(width: 8),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  value,
                  style: TextStyle(
                    fontFamily: 'Poppins',
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    color: iconColor,
                    height: 1.1,
                  ),
                ),
                Text(
                  label,
                  style: TextStyle(
                    fontFamily: 'Poppins',
                    fontSize: 10,
                    fontWeight: FontWeight.w600,
                    color: Colors.grey.shade600,
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

// ── Ad Item Card Component ───────────────────────────────────────────────────

class _AdItemCard extends StatelessWidget {
  final Map<String, dynamic> ad;
  final VoidCallback onMarkAsSold;
  final VoidCallback onDelete;
  final VoidCallback onEdit;
  final VoidCallback onSubmit;

  const _AdItemCard({
    required this.ad,
    required this.onMarkAsSold,
    required this.onDelete,
    required this.onEdit,
    required this.onSubmit,
  });

  Color _getStatusColor(String status) {
    switch (status) {
      case 'ACTIVE':
        return AppColors.appGreen;
      case 'PENDING':
        return const Color(0xFFD97706);
      case 'SOLD':
        return Colors.blueGrey;
      case 'DRAFT':
      case 'PAUSED':
      case 'EXPIRED':
      case 'ARCHIVED':
        return Colors.grey;
      case 'REJECTED':
        return Colors.red;
      default:
        return AppColors.appGreen;
    }
  }

  String _getStatusLabel(String status) {
    switch (status) {
      case 'ACTIVE':
        return 'Active';
      case 'PENDING':
        return 'Under Review';
      case 'SOLD':
        return 'Sold';
      case 'DRAFT':
        return 'Draft';
      case 'REJECTED':
        return 'Rejected';
      case 'PAUSED':
        return 'Paused';
      case 'EXPIRED':
        return 'Expired';
      case 'ARCHIVED':
        return 'Archived';
      default:
        return status;
    }
  }

  @override
  Widget build(BuildContext context) {
    final status = ad['status'].toString();
    final statusColor = _getStatusColor(status);
    final statusLabel = _getStatusLabel(status);
    final priceStr = '₹${ad['price'].toInt().toString().replaceAllMapped(RegExp(r'(\d{1,3})(?=(\d{3})+(?!\d))'), (m) => '${m[1]},')}';
    final accent = ad['accent'] as Color? ?? AppColors.appGreen;
    final icon = ad['icon'] as IconData? ?? Icons.shopping_bag_rounded;

    return InkWell(
      onTap: () {
        Navigator.of(context).push(
          MaterialPageRoute(
            builder: (_) => ProductDetailScreen(
              product: {
                'id': ad['id'],
                'title': ad['title'],
                'price': priceStr,
                'location': ad['location'] ?? 'Location details',
                'category': ad['category'] ?? 'General',
                'rating': '4.8',
                'accent': accent,
                'status': status,
                'views': ad['views'],
                'favorites': ad['favorites'],
                'chats': ad['chats'],
                'imageUrl': ad['imageUrl'],
                'raw': ad['raw'] ?? ad,
              },
            ),
          ),
        );
      },
      borderRadius: BorderRadius.circular(16),
      child: Container(
        margin: const EdgeInsets.only(bottom: 14),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: const Color(0xFFE2E8F0)),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.03),
              blurRadius: 10,
              offset: const Offset(0, 3),
            ),
          ],
        ),
        child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(14),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Product Thumbnail Container
                Container(
                  width: 80,
                  height: 80,
                  decoration: BoxDecoration(
                    color: accent.withValues(alpha: 0.1),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: accent.withValues(alpha: 0.2)),
                  ),
                  child: Center(
                    child: Icon(icon, size: 36, color: accent),
                  ),
                ),
                const SizedBox(width: 12),

                // Details Column
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // Status Badge & Category
                      Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                            decoration: BoxDecoration(
                              color: statusColor.withValues(alpha: 0.12),
                              borderRadius: BorderRadius.circular(6),
                            ),
                            child: Text(
                              statusLabel,
                              style: TextStyle(
                                fontFamily: 'Poppins',
                                fontSize: 10,
                                fontWeight: FontWeight.w700,
                                color: statusColor,
                              ),
                            ),
                          ),
                          const SizedBox(width: 6),
                          Expanded(
                            child: Text(
                              '• ${ad['category']}',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontFamily: 'Poppins',
                                fontSize: 11,
                                color: Colors.grey.shade500,
                                fontWeight: FontWeight.w500,
                              ),
                            ),
                          ),
                          // More Options Menu
                          PopupMenuButton<String>(
                            onSelected: (val) {
                              if (val == 'edit') onEdit();
                              if (val == 'sold') onMarkAsSold();
                              if (val == 'delete') onDelete();
                            },
                            itemBuilder: (ctx) => [
                              const PopupMenuItem(
                                value: 'edit',
                                child: Row(
                                  children: [
                                    Icon(Icons.edit_outlined, size: 18),
                                    SizedBox(width: 8),
                                    Text('Edit Listing', style: TextStyle(fontFamily: 'Poppins', fontSize: 13)),
                                  ],
                                ),
                              ),
                              if (status == 'ACTIVE')
                                const PopupMenuItem(
                                  value: 'sold',
                                  child: Row(
                                    children: [
                                      Icon(Icons.check_circle_outline_rounded, size: 18, color: AppColors.appGreen),
                                      SizedBox(width: 8),
                                      Text('Mark as Sold', style: TextStyle(fontFamily: 'Poppins', fontSize: 13)),
                                    ],
                                  ),
                                ),
                              const PopupMenuItem(
                                value: 'delete',
                                child: Row(
                                  children: [
                                    Icon(Icons.delete_outline_rounded, size: 18, color: Colors.red),
                                    SizedBox(width: 8),
                                    Text('Delete', style: TextStyle(fontFamily: 'Poppins', fontSize: 13, color: Colors.red)),
                                  ],
                                ),
                              ),
                            ],
                            icon: Icon(Icons.more_vert_rounded, size: 18, color: Colors.grey.shade400),
                            padding: EdgeInsets.zero,
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),

                      // Title
                      Text(
                        ad['title'].toString(),
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontFamily: 'Poppins',
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          color: AppColors.appDark,
                          height: 1.3,
                        ),
                      ),
                      const SizedBox(height: 6),

                      // Price
                      Text(
                        priceStr,
                        style: const TextStyle(
                          fontFamily: 'Poppins',
                          fontSize: 15,
                          fontWeight: FontWeight.w800,
                          color: AppColors.appGreen,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),

          const Divider(height: 1, color: Color(0xFFF1F5F9)),

          // Stats Bar & Quick Action Row
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
            child: Row(
              children: [
                // Views
                Icon(Icons.visibility_outlined, size: 14, color: Colors.grey.shade500),
                const SizedBox(width: 4),
                Text(
                  '${ad['views']}',
                  style: TextStyle(
                    fontFamily: 'Poppins',
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    color: Colors.grey.shade600,
                  ),
                ),
                const SizedBox(width: 12),

                // Favorites
                Icon(Icons.favorite_border_rounded, size: 14, color: Colors.grey.shade500),
                const SizedBox(width: 4),
                Text(
                  '${ad['favorites']}',
                  style: TextStyle(
                    fontFamily: 'Poppins',
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    color: Colors.grey.shade600,
                  ),
                ),
                const SizedBox(width: 12),

                // Chats
                Icon(Icons.chat_bubble_outline_rounded, size: 14, color: Colors.grey.shade500),
                const SizedBox(width: 4),
                Text(
                  '${ad['chats']}',
                  style: TextStyle(
                    fontFamily: 'Poppins',
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    color: Colors.grey.shade600,
                  ),
                ),

                const Spacer(),

                // Quick Action Buttons
                // NOTE: the real backend's boost-purchase endpoint
                // (POST /boost/purchase) has no way to associate a purchase
                // with a specific listing at all yet (PurchaseBoostDto has
                // no productId field) - there is no real "boost this ad"
                // capability to wire this button to yet. Shows an honest
                // "coming soon" instead of a fake instant-success message.
                if (status == 'ACTIVE')
                  ElevatedButton(
                    onPressed: () {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(
                          content: Text('Boosting is coming soon.', style: TextStyle(fontFamily: 'Poppins')),
                          backgroundColor: AppColors.appBlue,
                          behavior: SnackBarBehavior.floating,
                        ),
                      );
                    },
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFFEFF6FF),
                      foregroundColor: AppColors.appBlue,
                      elevation: 0,
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                      minimumSize: Size.zero,
                      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(8),
                      ),
                    ),
                    child: const Row(
                      children: [
                        Icon(Icons.bolt_rounded, size: 14),
                        SizedBox(width: 3),
                        Text(
                          'Boost',
                          style: TextStyle(
                            fontFamily: 'Poppins',
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ],
                    ),
                  ),

                if (status == 'DRAFT')
                  ElevatedButton(
                    onPressed: onSubmit,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.appGreen,
                      foregroundColor: Colors.white,
                      elevation: 0,
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                      minimumSize: Size.zero,
                      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(8),
                      ),
                    ),
                    child: const Text(
                      'Submit for Review',
                      style: TextStyle(
                        fontFamily: 'Poppins',
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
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

// ── Edit Listing Dialog ──────────────────────────────────────────────────────

class _EditAdDialog extends StatefulWidget {
  final String title;
  final String price;
  final String description;

  const _EditAdDialog({
    required this.title,
    required this.price,
    required this.description,
  });

  @override
  State<_EditAdDialog> createState() => _EditAdDialogState();
}

class _EditAdDialogState extends State<_EditAdDialog> {
  final _formKey = GlobalKey<FormState>();
  late final _title = TextEditingController(text: widget.title);
  late final _price = TextEditingController(text: widget.price);
  late final _description = TextEditingController(text: widget.description);

  @override
  void dispose() {
    _title.dispose();
    _price.dispose();
    _description.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Edit Listing'),
      content: Form(
        key: _formKey,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextFormField(
                controller: _title,
                maxLength: 100,
                decoration: const InputDecoration(labelText: 'Title'),
                validator: (v) => (v ?? '').trim().length < 3
                    ? 'At least 3 characters'
                    : null,
              ),
              TextFormField(
                controller: _price,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(labelText: 'Price (₹)'),
                validator: (v) {
                  final price = double.tryParse((v ?? '').trim());
                  return price == null || price < 0
                      ? 'Enter a valid price'
                      : null;
                },
              ),
              TextFormField(
                controller: _description,
                maxLines: 4,
                maxLength: 2000,
                decoration: const InputDecoration(labelText: 'Description'),
                validator: (v) => (v ?? '').trim().length < 10
                    ? 'At least 10 characters'
                    : null,
              ),
            ],
          ),
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Cancel'),
        ),
        TextButton(
          onPressed: () {
            if (!_formKey.currentState!.validate()) return;
            Navigator.pop(context, <String, dynamic>{
              'title': _title.text.trim(),
              'price': double.parse(_price.text.trim()),
              'description': _description.text.trim(),
            });
          },
          child: const Text('Save'),
        ),
      ],
    );
  }
}
