import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:qr_flutter/qr_flutter.dart';
import 'package:shared_preferences/shared_preferences.dart';

const String apiBaseUrl = String.fromEnvironment(
  'API_URL',
  defaultValue: 'https://car-parking-xvky.onrender.com/api',
);

void main() {
  runApp(const ParkingSpotApp());
}

class ParkingSpotApp extends StatelessWidget {
  const ParkingSpotApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Parking Spot',
      theme: ThemeData(
        colorSchemeSeed: const Color(0xFF2563EB),
        useMaterial3: true,
      ),
      home: const MainShell(),
    );
  }
}

class MainShell extends StatefulWidget {
  const MainShell({super.key});

  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell> {
  int _tabIndex = 0;
  String? _token;
  Map<String, dynamic>? _user;

  @override
  void initState() {
    super.initState();
    _loadAuth();
  }

  Future<void> _loadAuth() async {
    final prefs = await SharedPreferences.getInstance();
    final t = prefs.getString('ps_token');
    final u = prefs.getString('ps_user');
    if (t != null && u != null) {
      setState(() {
        _token = t;
        _user = jsonDecode(u) as Map<String, dynamic>;
      });
    }
  }

  Future<void> _demoLogin(String mobile) async {
    final res = await http.post(
      Uri.parse('$apiBaseUrl/auth/verify-otp'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'mobile': mobile, 'otp': '123456'}),
    );
    if (res.statusCode >= 200 && res.statusCode < 300) {
      final data = jsonDecode(res.body) as Map<String, dynamic>;
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('ps_token', data['accessToken'] as String);
      await prefs.setString('ps_user', jsonEncode(data['user']));
      setState(() {
        _token = data['accessToken'] as String;
        _user = data['user'] as Map<String, dynamic>;
      });
    }
  }

  Future<void> _logout() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('ps_token');
    await prefs.remove('ps_user');
    setState(() {
      _token = null;
      _user = null;
    });
  }

  @override
  Widget build(BuildContext context) {
    final pages = [
      SearchTab(token: _token),
      BookingsTab(token: _token),
      AccountTab(user: _user, onDemoLogin: _demoLogin, onLogout: _logout),
    ];

    return Scaffold(
      appBar: AppBar(
        title: const Text('Parking Spot'),
        actions: [
          if (_user != null)
            Padding(
              padding: const EdgeInsets.only(right: 12),
              child: Chip(label: Text('${_user!['role']}')),
            ),
        ],
      ),
      body: pages[_tabIndex],
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tabIndex,
        onDestinationSelected: (idx) => setState(() => _tabIndex = idx),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.search), label: 'Find'),
          NavigationDestination(icon: Icon(Icons.qr_code_2), label: 'Passes'),
          NavigationDestination(icon: Icon(Icons.person), label: 'Account'),
        ],
      ),
    );
  }
}

class SearchTab extends StatefulWidget {
  final String? token;
  const SearchTab({super.key, required this.token});

  @override
  State<SearchTab> createState() => _SearchTabState();
}

class _SearchTabState extends State<SearchTab> {
  final _queryController = TextEditingController();
  List<dynamic> _spaces = [];
  bool _loading = false;

  @override
  void initState() {
    super.initState();
    _search();
  }

  Future<void> _search() async {
    setState(() => _loading = true);
    try {
      final q = Uri.encodeQueryComponent(_queryController.text.trim());
      final res = await http.get(Uri.parse('$apiBaseUrl/spaces/search?q=$q'));
      if (res.statusCode == 200) {
        setState(() => _spaces = jsonDecode(res.body) as List<dynamic>);
      }
    } finally {
      setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.all(12),
          child: Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _queryController,
                  decoration: const InputDecoration(
                    hintText: 'Search locality (e.g. Sector 62)',
                    border: OutlineInputBorder(),
                    isDense: true,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              FilledButton(
                onPressed: _loading ? null : _search,
                child: const Text('Search'),
              ),
            ],
          ),
        ),
        Expanded(
          child: _loading
              ? const Center(child: CircularProgressIndicator())
              : ListView.builder(
                  itemCount: _spaces.length,
                  itemBuilder: (ctx, i) {
                    final s = _spaces[i] as Map<String, dynamic>;
                    return Card(
                      margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                      child: ListTile(
                        title: Text('${s['title']}'),
                        subtitle: Text('${s['society_name']}, ${s['locality']} • ${s['parking_type']}'),
                        trailing: Text(
                          '₹${s['hourly_rate_inr']}/hr',
                          style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
                        ),
                      ),
                    );
                  },
                ),
        ),
      ],
    );
  }
}

class BookingsTab extends StatefulWidget {
  final String? token;
  const BookingsTab({super.key, required this.token});

  @override
  State<BookingsTab> createState() => _BookingsTabState();
}

class _BookingsTabState extends State<BookingsTab> {
  List<dynamic> _bookings = [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    if (widget.token == null) return;
    final res = await http.get(
      Uri.parse('$apiBaseUrl/bookings/my'),
      headers: {'Authorization': 'Bearer ${widget.token}'},
    );
    if (res.statusCode == 200) {
      setState(() => _bookings = jsonDecode(res.body) as List<dynamic>);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (widget.token == null) {
      return const Center(child: Text('Sign in from the Account tab to view your QR passes.'));
    }
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView.builder(
        itemCount: _bookings.length,
        itemBuilder: (ctx, i) {
          final b = _bookings[i] as Map<String, dynamic>;
          final qr = b['qr_token'] as String?;
          return Card(
            margin: const EdgeInsets.all(12),
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('${b['booking_code']} • ${b['status']}',
                      style: const TextStyle(fontWeight: FontWeight.bold)),
                  const SizedBox(height: 4),
                  Text('${b['space_title']} (${b['vehicle_registration']})'),
                  if (qr != null && b['status'] == 'CONFIRMED') ...[
                    const SizedBox(height: 12),
                    Center(child: QrImageView(data: qr, size: 130)),
                    Center(child: Text(qr, style: const TextStyle(fontFamily: 'monospace'))),
                  ],
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}

class AccountTab extends StatelessWidget {
  final Map<String, dynamic>? user;
  final Future<void> Function(String mobile) onDemoLogin;
  final Future<void> Function() onLogout;

  const AccountTab({
    super.key,
    required this.user,
    required this.onDemoLogin,
    required this.onLogout,
  });

  @override
  Widget build(BuildContext context) {
    if (user != null) {
      return Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('${user!['name']}', style: Theme.of(context).textTheme.headlineSmall),
            Text('${user!['mobile']} • ${user!['role']}'),
            const SizedBox(height: 20),
            OutlinedButton(onPressed: onLogout, child: const Text('Logout')),
          ],
        ),
      );
    }

    return Padding(
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text('Demo Sign In (Dev OTP: 123456)',
              style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
          const SizedBox(height: 12),
          FilledButton(
            onPressed: () => onDemoLogin('+919999900003'),
            child: const Text('Sign In as Customer'),
          ),
          const SizedBox(height: 8),
          OutlinedButton(
            onPressed: () => onDemoLogin('+919999900002'),
            child: const Text('Sign In as Space Owner'),
          ),
        ],
      ),
    );
  }
}
