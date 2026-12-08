import 'package:flutter/material.dart';
import '../theme/app_colors.dart';
import '../services/auth_session.dart';
import '../services/support_service.dart';
import 'login_screen.dart';

const _statusLabels = {
  'OPEN': 'Open',
  'IN_PROGRESS': 'In progress',
  'WAITING_FOR_USER': 'Awaiting your reply',
  'RESOLVED': 'Resolved',
  'CLOSED': 'Closed',
};

const _categories = ['General', 'Account', 'Listing', 'Payment', 'Verification', 'Safety', 'Other'];

String _fmt(String? iso) {
  if (iso == null) return '';
  final d = DateTime.tryParse(iso)?.toLocal();
  if (d == null) return '';
  const m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  final hh = d.hour.toString().padLeft(2, '0');
  final mm = d.minute.toString().padLeft(2, '0');
  return '${d.day} ${m[d.month - 1]}, $hh:$mm';
}

/// The user's support tickets. Help & Support's contact buttons used to only
/// show "coming soon"; this screen opens real tickets that reach the admin
/// portal and shows the team's replies.
class SupportTicketsScreen extends StatefulWidget {
  const SupportTicketsScreen({super.key});

  @override
  State<SupportTicketsScreen> createState() => _SupportTicketsScreenState();
}

class _SupportTicketsScreenState extends State<SupportTicketsScreen> {
  final _service = SupportService();
  List<Map<String, dynamic>> _tickets = [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    if (!AuthSession.isLoggedIn) {
      setState(() => _loading = false);
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final t = await _service.getMyTickets();
      if (!mounted) return;
      setState(() => _tickets = t);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _newTicket() async {
    final created = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (_) => _NewTicketSheet(service: _service),
    );
    if (created == true) {
      _load();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Ticket created. Our team will reply here.')),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        backgroundColor: Colors.white,
        elevation: 0,
        title: const Text('Contact Support',
            style: TextStyle(color: AppColors.appDark, fontWeight: FontWeight.w800, fontSize: 18)),
        iconTheme: const IconThemeData(color: AppColors.appDark),
      ),
      floatingActionButton: AuthSession.isLoggedIn
          ? FloatingActionButton.extended(
              onPressed: _newTicket,
              backgroundColor: AppColors.appGreen,
              icon: const Icon(Icons.add, color: Colors.white),
              label: const Text('New ticket', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
            )
          : null,
      body: !AuthSession.isLoggedIn
          ? Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(mainAxisSize: MainAxisSize.min, children: [
                  const Text('Please log in to contact support.', textAlign: TextAlign.center),
                  const SizedBox(height: 12),
                  ElevatedButton(
                    style: ElevatedButton.styleFrom(backgroundColor: AppColors.appGreen),
                    onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const LoginScreen()))
                        .then((_) => _load()),
                    child: const Text('Log in', style: TextStyle(color: Colors.white)),
                  ),
                ]),
              ),
            )
          : RefreshIndicator(
              onRefresh: _load,
              child: _loading
                  ? const Center(child: CircularProgressIndicator())
                  : _error != null
                      ? ListView(children: [
                          Padding(
                            padding: const EdgeInsets.all(24),
                            child: Column(children: [
                              Text(_error!, textAlign: TextAlign.center),
                              TextButton(onPressed: _load, child: const Text('Retry')),
                            ]),
                          ),
                        ])
                      : _tickets.isEmpty
                          ? ListView(children: const [
                              SizedBox(height: 120),
                              Icon(Icons.support_agent, size: 48, color: Colors.grey),
                              SizedBox(height: 12),
                              Center(child: Text("You haven't opened any tickets yet.")),
                            ])
                          : ListView.separated(
                              padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
                              itemCount: _tickets.length,
                              separatorBuilder: (_, __) => const SizedBox(height: 10),
                              itemBuilder: (_, i) {
                                final t = _tickets[i];
                                return Material(
                                  color: Colors.white,
                                  borderRadius: BorderRadius.circular(14),
                                  child: ListTile(
                                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                                    title: Text((t['subject'] ?? '').toString(),
                                        maxLines: 1, overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(fontWeight: FontWeight.bold)),
                                    subtitle: Text('${t['ticketNumber']} · ${_fmt(t['lastReplyAt']?.toString())}'),
                                    trailing: _StatusChip(status: (t['status'] ?? '').toString()),
                                    onTap: () => Navigator.push(
                                      context,
                                      MaterialPageRoute(builder: (_) => SupportTicketDetailScreen(ticketId: t['id'].toString())),
                                    ).then((_) => _load()),
                                  ),
                                );
                              },
                            ),
            ),
    );
  }
}

class _StatusChip extends StatelessWidget {
  const _StatusChip({required this.status});
  final String status;

  @override
  Widget build(BuildContext context) {
    final done = status == 'RESOLVED' || status == 'CLOSED';
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: done ? const Color(0xFFDCFCE7) : const Color(0xFFEFF6FF),
        borderRadius: BorderRadius.circular(20),
      ),
      child: Text(_statusLabels[status] ?? status,
          style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: done ? const Color(0xFF166534) : const Color(0xFF1D4ED8))),
    );
  }
}

class _NewTicketSheet extends StatefulWidget {
  const _NewTicketSheet({required this.service});
  final SupportService service;

  @override
  State<_NewTicketSheet> createState() => _NewTicketSheetState();
}

class _NewTicketSheetState extends State<_NewTicketSheet> {
  final _formKey = GlobalKey<FormState>();
  final _subject = TextEditingController();
  final _message = TextEditingController();
  String _category = 'General';
  bool _saving = false;
  String? _error;

  @override
  void dispose() {
    _subject.dispose();
    _message.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await widget.service.createTicket(
        subject: _subject.text.trim(),
        message: _message.text.trim(),
        category: _category,
      );
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 20, 20, MediaQuery.of(context).viewInsets.bottom + 20),
      child: Form(
        key: _formKey,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text('New support ticket', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
            const SizedBox(height: 16),
            if (_error != null)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Text(_error!, style: const TextStyle(color: Colors.red)),
              ),
            DropdownButtonFormField<String>(
              initialValue: _category,
              decoration: const InputDecoration(labelText: 'Category', border: OutlineInputBorder()),
              items: _categories.map((c) => DropdownMenuItem(value: c, child: Text(c))).toList(),
              onChanged: (v) => setState(() => _category = v ?? 'General'),
            ),
            const SizedBox(height: 12),
            TextFormField(
              controller: _subject,
              maxLength: 200,
              decoration: const InputDecoration(labelText: 'Subject', border: OutlineInputBorder()),
              validator: (v) => (v ?? '').trim().length < 3 ? 'At least 3 characters' : null,
            ),
            const SizedBox(height: 4),
            TextFormField(
              controller: _message,
              maxLines: 5,
              maxLength: 5000,
              decoration: const InputDecoration(labelText: 'Describe your issue', border: OutlineInputBorder()),
              validator: (v) => (v ?? '').trim().length < 5 ? 'Please add a bit more detail' : null,
            ),
            const SizedBox(height: 12),
            SizedBox(
              height: 48,
              child: ElevatedButton(
                style: ElevatedButton.styleFrom(backgroundColor: AppColors.appGreen),
                onPressed: _saving ? null : _submit,
                child: _saving
                    ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2))
                    : const Text('Submit ticket', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class SupportTicketDetailScreen extends StatefulWidget {
  const SupportTicketDetailScreen({super.key, required this.ticketId});
  final String ticketId;

  @override
  State<SupportTicketDetailScreen> createState() => _SupportTicketDetailScreenState();
}

class _SupportTicketDetailScreenState extends State<SupportTicketDetailScreen> {
  final _service = SupportService();
  final _reply = TextEditingController();
  Map<String, dynamic>? _ticket;
  bool _loading = true;
  bool _sending = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _reply.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final t = await _service.getTicket(widget.ticketId);
      if (mounted) setState(() => _ticket = t);
    } catch (e) {
      if (mounted) setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _send() async {
    final text = _reply.text.trim();
    if (text.isEmpty) return;
    setState(() => _sending = true);
    try {
      await _service.reply(widget.ticketId, text);
      _reply.clear();
      await _load();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))));
      }
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = _ticket;
    final messages = (t?['messages'] as List?)?.cast<Map<String, dynamic>>() ?? [];
    final closed = t?['status'] == 'CLOSED';
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        backgroundColor: Colors.white,
        elevation: 0,
        iconTheme: const IconThemeData(color: AppColors.appDark),
        title: Text(t?['ticketNumber']?.toString() ?? 'Ticket',
            style: const TextStyle(color: AppColors.appDark, fontWeight: FontWeight.w800, fontSize: 18)),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : t == null
              ? Center(child: Text(_error ?? 'Ticket not found'))
              : Column(
                  children: [
                    Container(
                      width: double.infinity,
                      color: Colors.white,
                      padding: const EdgeInsets.all(16),
                      child: Row(children: [
                        Expanded(
                          child: Text((t['subject'] ?? '').toString(),
                              style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15)),
                        ),
                        _StatusChip(status: (t['status'] ?? '').toString()),
                      ]),
                    ),
                    Expanded(
                      child: ListView.builder(
                        padding: const EdgeInsets.all(16),
                        itemCount: messages.length,
                        itemBuilder: (_, i) {
                          final m = messages[i];
                          final mine = m['senderType'] == 'USER';
                          return Align(
                            alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
                            child: Container(
                              margin: const EdgeInsets.only(bottom: 10),
                              padding: const EdgeInsets.all(12),
                              constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * 0.8),
                              decoration: BoxDecoration(
                                color: mine ? const Color(0xFFDCFCE7) : Colors.white,
                                borderRadius: BorderRadius.circular(14),
                                border: mine ? null : Border.all(color: const Color(0xFFE2E8F0)),
                              ),
                              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                Text(mine ? 'You' : '${m['senderName']} (Support)',
                                    style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 12)),
                                const SizedBox(height: 4),
                                Text((m['message'] ?? '').toString()),
                                const SizedBox(height: 4),
                                Text(_fmt(m['createdAt']?.toString()),
                                    style: const TextStyle(fontSize: 10, color: Colors.grey)),
                              ]),
                            ),
                          );
                        },
                      ),
                    ),
                    SafeArea(
                      top: false,
                      child: closed
                          ? const Padding(
                              padding: EdgeInsets.all(16),
                              child: Text('This ticket is closed. Open a new ticket if you still need help.'),
                            )
                          : Padding(
                              padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
                              child: Row(children: [
                                Expanded(
                                  child: TextField(
                                    controller: _reply,
                                    minLines: 1,
                                    maxLines: 4,
                                    decoration: InputDecoration(
                                      hintText: 'Write a reply…',
                                      filled: true,
                                      fillColor: Colors.white,
                                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(14)),
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 8),
                                IconButton.filled(
                                  style: IconButton.styleFrom(backgroundColor: AppColors.appGreen),
                                  onPressed: _sending ? null : _send,
                                  icon: _sending
                                      ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                                      : const Icon(Icons.send, color: Colors.white),
                                ),
                              ]),
                            ),
                    ),
                  ],
                ),
    );
  }
}
