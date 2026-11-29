import 'package:flutter/material.dart';

void main() => runApp(const CouncilRoomMobile());

class CouncilRoomMobile extends StatelessWidget {
  const CouncilRoomMobile({super.key});

  @override
  Widget build(BuildContext context) => MaterialApp(
        title: 'Council Room',
        theme: ThemeData(colorScheme: ColorScheme.fromSeed(seedColor: Colors.indigo),
          useMaterial3: true),
        home: const MobileHome(),
      );
}

class MobileHome extends StatefulWidget {
  const MobileHome({super.key});
  @override
  State<MobileHome> createState() => _MobileHomeState();
}

class _MobileHomeState extends State<MobileHome> {
  final host = TextEditingController();
  final message = TextEditingController();
  final entries = <String>[];
  bool connected = false;

  @override
  void dispose() {
    host.dispose();
    message.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Council Room')),
    body: SafeArea(child: Column(children: [
      Padding(padding: const EdgeInsets.all(12), child: Row(children: [
        Expanded(child: TextField(controller: host,
          decoration: const InputDecoration(labelText: 'Windows host address',
            hintText: 'https://192.168.1.10:PORT'))),
        const SizedBox(width: 8),
        FilledButton(onPressed: () => setState(() {
          connected = false;
          entries.add('Connection service is not implemented yet.');
        }), child: const Text('Connect')),
      ])),
      Text(connected ? 'Connected' : 'Not connected'),
      const Divider(),
      Expanded(child: ListView.builder(itemCount: entries.length,
        itemBuilder: (_, i) => ListTile(title: Text(entries[i])))),
      Padding(padding: const EdgeInsets.all(12), child: Row(children: [
        Expanded(child: TextField(controller: message,
          decoration: const InputDecoration(hintText: 'Message your agents'))),
        IconButton(icon: const Icon(Icons.send), onPressed: () {
          final text = message.text.trim();
          if (text.isEmpty) return;
          setState(() => entries.add('You: $text'));
          message.clear();
        }),
      ])),
    ])),
  );
}
