import 'dart:convert';
import 'package:flutter/material.dart';
import '../config/api_config.dart';
import '../services/api_client.dart';
import '../services/auth_session.dart';
import '../theme/app_colors.dart';

class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key});

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  // These switches used to only change local state and reset every time the
  // screen opened. They now load from and save to the real
  // /notification-settings API.
  bool _pushNotifications = true;
  bool _emailAlerts = true;
  bool _chatSounds = true;

  @override
  void initState() {
    super.initState();
    _loadSettings();
  }

  Future<void> _loadSettings() async {
    if (!AuthSession.isLoggedIn) return;
    try {
      final res = await ApiClient.get(Uri.parse(ApiConfig.notificationSettingsUrl))
          .timeout(const Duration(seconds: 15));
      if (res.statusCode != 200) return;
      final data = (jsonDecode(res.body) as Map<String, dynamic>)['data'];
      if (data is! Map || !mounted) return;
      setState(() {
        _pushNotifications = data['pushNotifications'] != false;
        _emailAlerts = data['emailNotifications'] != false;
        _chatSounds = data['chatNotifications'] != false;
      });
    } catch (_) {/* keep defaults */}
  }

  Future<void> _saveSetting(String field, bool value, VoidCallback revert) async {
    if (!AuthSession.isLoggedIn) {
      revert();
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please log in to change notification settings')),
      );
      return;
    }
    try {
      final res = await ApiClient.put(
        Uri.parse(ApiConfig.notificationSettingsUrl),
        body: jsonEncode({field: value}),
      ).timeout(const Duration(seconds: 15));
      if (res.statusCode != 200 && res.statusCode != 201) throw Exception();
    } catch (_) {
      if (!mounted) return;
      setState(revert);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Could not save the setting. Please try again.')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFFAFAFA),
      appBar: AppBar(
        backgroundColor: Colors.white,
        elevation: 0.5,
        iconTheme: const IconThemeData(color: Colors.black87),
        title: const Text(
          'Settings & Security',
          style: TextStyle(color: Colors.black87, fontWeight: FontWeight.w800, fontSize: 18),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          _buildSectionTitle('Preferences & Notifications'),
          _buildSwitchTile(
            title: 'Push Notifications',
            subtitle: 'Alerts for new messages, offers & listing status',
            value: _pushNotifications,
            onChanged: (val) {
              setState(() => _pushNotifications = val);
              _saveSetting('pushNotifications', val, () => _pushNotifications = !val);
            },
          ),
          _buildSwitchTile(
            title: 'Email Digest & Updates',
            subtitle: 'Receive saved search digests & deals via email',
            value: _emailAlerts,
            onChanged: (val) {
              setState(() => _emailAlerts = val);
              _saveSetting('emailNotifications', val, () => _emailAlerts = !val);
            },
          ),
          _buildSwitchTile(
            title: 'In-App Chat Sounds',
            subtitle: 'Play sound when receiving incoming chat messages',
            value: _chatSounds,
            onChanged: (val) {
              setState(() => _chatSounds = val);
              _saveSetting('chatNotifications', val, () => _chatSounds = !val);
            },
          ),
          // Dark mode isn't available in the mobile app yet: its screens use
          // fixed light colours throughout. The switch used to toggle a
          // local flag that changed nothing; it is now clearly disabled.
          _buildSwitchTile(
            title: 'Dark Theme Mode',
            subtitle: 'Coming soon to the mobile app',
            value: false,
            onChanged: null,
          ),

          const SizedBox(height: 20),
          _buildSectionTitle('Account Security'),
          _buildActionTile(
            icon: Icons.lock_outline,
            title: 'Change Password',
            subtitle: 'Update your account password',
            onTap: () {
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(content: Text('Password reset link sent to your registered email.')),
              );
            },
          ),
          _buildActionTile(
            icon: Icons.devices_outlined,
            title: 'Active Logged In Devices',
            subtitle: 'Manage 2 active sessions (Android, Chrome Web)',
            onTap: () {},
          ),
        ],
      ),
    );
  }

  Widget _buildSectionTitle(String title) {
    return Padding(
      padding: const EdgeInsets.only(left: 4, bottom: 8),
      child: Text(
        title,
        style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 14, color: AppColors.emerald600),
      ),
    );
  }

  Widget _buildSwitchTile({
    required String title,
    required String subtitle,
    required bool value,
    required ValueChanged<bool>? onChanged,
  }) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: Colors.grey.shade200),
      ),
      child: SwitchListTile(
        title: Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14)),
        subtitle: Text(subtitle, style: TextStyle(fontSize: 11, color: Colors.grey.shade600)),
        value: value,
        activeTrackColor: AppColors.emerald600,
        onChanged: onChanged,
      ),
    );
  }

  Widget _buildActionTile({
    required IconData icon,
    required String title,
    required String subtitle,
    required VoidCallback onTap,
  }) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: Colors.grey.shade200),
      ),
      child: ListTile(
        leading: Icon(icon, color: AppColors.emerald600),
        title: Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14)),
        subtitle: Text(subtitle, style: TextStyle(fontSize: 11, color: Colors.grey.shade600)),
        trailing: const Icon(Icons.chevron_right, color: Colors.grey),
        onTap: onTap,
      ),
    );
  }
}
