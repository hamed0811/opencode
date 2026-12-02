import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;

void main()=>runApp(const CouncilRoomMobile());
const cast=<Map<String,String>>[
 {'id':'robot','name':'ربات','glyph':'🤖'},{'id':'human','name':'انسان','glyph':'🧑‍🚀'},
 {'id':'cat','name':'گربه','glyph':'🐱'},{'id':'fox','name':'روباه','glyph':'🦊'},
 {'id':'owl','name':'جغد','glyph':'🦉'},{'id':'alien','name':'فضایی','glyph':'👽'},
 {'id':'orb','name':'گوی هوشمند','glyph':'🔮'},{'id':'dragon','name':'اژدها','glyph':'🐉'}
];
const agents=<String,String>{'architect':'معمار','builder':'مجری','critic':'منتقد','orchestrator':'هماهنگ‌کننده'};
const defaults=<String,String>{'architect':'owl','builder':'robot','critic':'fox','orchestrator':'orb'};
class CouncilRoomMobile extends StatelessWidget{
 const CouncilRoomMobile({super.key});
 @override Widget build(BuildContext context)=>MaterialApp(title:'Council Room',debugShowCheckedModeBanner:false,
  theme:ThemeData(useMaterial3:true,colorScheme:ColorScheme.fromSeed(seedColor:const Color(0xff16a99b),brightness:Brightness.dark),scaffoldBackgroundColor:const Color(0xff081321)),
  home:const MobileHome());
}
class MobileHome extends StatefulWidget{const MobileHome({super.key});@override State<MobileHome> createState()=>_MobileHomeState();}
class _MobileHomeState extends State<MobileHome> with SingleTickerProviderStateMixin{
 static const storage=FlutterSecureStorage();
 final host=TextEditingController(),code=TextEditingController(),message=TextEditingController();
 Timer? poller;late TabController tabs;
 String token='',deviceId='',projectId='default',status='آماده اتصال',selectedRun='';
 bool connected=false,busy=false;
 List projects=[],runs=[],events=[];
 Map<String,String> profile={...defaults};
 @override void initState(){super.initState();tabs=TabController(length:3,vsync:this);restore();}
 @override void dispose(){poller?.cancel();tabs.dispose();host.dispose();code.dispose();message.dispose();super.dispose();}
 Future<void> restore()async{final h=await storage.read(key:'host')??'',t=await storage.read(key:'token')??'',device=await storage.read(key:'deviceId')??'',savedProfile=await storage.read(key:'profile');if(savedProfile!=null){try{profile={...profile,...(jsonDecode(savedProfile) as Map).map((k,v)=>MapEntry(k.toString(),v.toString()))};}catch(_){}}if(h.isNotEmpty&&t.isNotEmpty){host.text=h;token=t;deviceId=device;await connectExisting();}if(mounted)setState((){});}
 Uri uri(String path,[Map<String,String>? query])=>Uri.parse(host.text.trim().replaceAll(RegExp(r'/+$'),'')+path).replace(queryParameters:query);
 Map<String,String> get headers=>{'content-type':'application/json','authorization':'Bearer $token'};
 Future<Map<String,dynamic>> get(String path,[Map<String,String>? query])async{final r=await http.get(uri(path,query),headers:headers).timeout(const Duration(seconds:12));final d=jsonDecode(r.body) as Map<String,dynamic>;if(r.statusCode<200||r.statusCode>=300)throw Exception(d['error']??'خطای ارتباط');return d;}
 Future<Map<String,dynamic>> post(String path,Map<String,dynamic> body)async{final r=await http.post(uri(path),headers:headers,body:jsonEncode(body)).timeout(const Duration(seconds:15));final d=jsonDecode(r.body) as Map<String,dynamic>;if(r.statusCode<200||r.statusCode>=300)throw Exception(d['error']??'خطای ارتباط');return d;}
 Future<void> connect()async{if(busy)return;setState(()=>busy=true);try{
  final base=host.text.trim().replaceAll(RegExp(r'/+$'),'');final parsed=Uri.parse(base);
  if(!parsed.hasScheme||!parsed.hasAuthority||!['http','https'].contains(parsed.scheme))throw Exception('آدرس باید با http یا https شروع شود.');
  final health=await http.get(uri('/v1/health')).timeout(const Duration(seconds:8));if(health.statusCode!=200)throw Exception('سرویس ویندوز در دسترس نیست.');
  if(token.isEmpty){if(code.text.trim().length!=6)throw Exception('کد شش‌رقمی را وارد کنید.');final r=await http.post(uri('/v1/pair'),headers:{'content-type':'application/json'},body:jsonEncode({'code':code.text.trim(),'deviceName':'Council Room Mobile'})).timeout(const Duration(seconds:10));final d=jsonDecode(r.body) as Map<String,dynamic>;if(r.statusCode!=200)throw Exception(d['error']??'کد اتصال نامعتبر است.');token=d['token'] as String;deviceId=d['deviceId'] as String;await storage.write(key:'token',value:token);await storage.write(key:'deviceId',value:deviceId);await storage.write(key:'host',value:base);}
  await loadAll();poller?.cancel();poller=Timer.periodic(const Duration(seconds:3),(_)=>refresh());if(mounted)setState(()=>status='متصل به ویندوز');
 }catch(e){if(mounted)setState(()=>status='خطا: $e');}finally{if(mounted)setState(()=>busy=false);}}
 Future<void> connectExisting()async{try{await http.get(uri('/v1/health')).timeout(const Duration(seconds:5));await loadAll();connected=true;poller=Timer.periodic(const Duration(seconds:3),(_)=>refresh());if(mounted)setState(()=>status='متصل به ویندوز');}catch(_){connected=false;if(mounted)setState(()=>status='اتصال ذخیره‌شده در دسترس نیست');}}
 Future<void> loadAll()async{final p=await get('/v1/projects');projects=(p['projects'] as List?) ?? [];if(projects.isNotEmpty&&!projects.any((x)=>x['id']==projectId))projectId=projects.first['id'].toString();final c=await get('/v1/characters');final cp=c['profile'] as Map? ?? {};profile={...defaults,...cp.map((k,v)=>MapEntry(k.toString(),v.toString()))};await refresh();}
 Future<void> refresh()async{if(token.isEmpty)return;try{final p=await get('/v1/projects');final r=await get('/v1/runs',{'projectId':projectId});final e=await get('/v1/events',{'projectId':projectId,'runId':selectedRun});final c=await get('/v1/characters');final cp=c['profile'] as Map? ?? {};final nextProfile=<String,String>{...defaults,...cp.map((k,v)=>MapEntry(k.toString(),v.toString()))};if(!mounted)return;setState((){projects=p['projects'] as List? ?? [];runs=r['runs'] as List? ?? [];events=e['events'] as List? ?? [];profile=nextProfile;connected=true;});}catch(e){if(mounted)setState(()=>status='ارتباط ناپایدار: $e');}}
 Future<void> resumeRun(String id)async{try{await post('/v1/runs/$id/resume',{'projectId':projectId});if(mounted)setState(()=>status='ادامه کار ارسال شد');await refresh();}catch(e){if(mounted)setState(()=>status='ادامه کار ناموفق بود: $e');}}
 Future<void> sendTask()async{final text=message.text.trim();if(text.isEmpty||busy)return;setState(()=>busy=true);try{await post('/v1/messages',{'projectId':projectId,'text':text});message.clear();if(mounted)setState(()=>status='درخواست ارسال شد');await refresh();}catch(e){if(mounted)setState(()=>status='ارسال ناموفق: $e');}finally{if(mounted)setState(()=>busy=false);}}
 Future<void> changeCharacter(String agent,String id)async{setState(()=>profile={...profile,agent:id});await storage.write(key:'profile',value:jsonEncode(profile));if(!connected)return;try{await http.put(uri('/v1/profile'),headers:headers,body:jsonEncode({'characters':{agent:id}}));}catch(e){if(mounted)ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text('همگام‌سازی شخصیت ناموفق بود: $e')));}}
 Future<void> disconnect()async{poller?.cancel();poller=null;if(token.isNotEmpty&&deviceId.isNotEmpty){try{await http.delete(uri('/v1/devices/$deviceId'),headers:headers).timeout(const Duration(seconds:5));}catch(_){}}token='';deviceId='';connected=false;await storage.delete(key:'token');await storage.delete(key:'deviceId');await storage.delete(key:'host');if(mounted)setState(()=>status='اتصال قطع شد');}
 String glyph(String? id)=>cast.firstWhere((x)=>x['id']==id,orElse:()=>cast.first)['glyph']!;
 String time(dynamic v){try{return DateTime.fromMillisecondsSinceEpoch((v as num).toInt()).toLocal().toString().substring(11,16);}catch(_){return '';}}
 Widget connection()=>Card(child:Padding(padding:const EdgeInsets.all(14),child:Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
  Row(children:[Icon(connected?Icons.cloud_done:Icons.cloud_off,color:connected?Colors.tealAccent:Colors.orangeAccent),const SizedBox(width:8),Expanded(child:Text(status)),if(connected)TextButton(onPressed:disconnect,child:const Text('قطع اتصال'))else if(token.isNotEmpty)TextButton(onPressed:disconnect,child:const Text('پاک کردن اتصال'))]),
  TextField(controller:host,keyboardType:TextInputType.url,decoration:const InputDecoration(labelText:'آدرس ویندوز',hintText:'http://192.168.1.20:PORT')),
  if(token.isEmpty)TextField(controller:code,keyboardType:TextInputType.number,maxLength:6,decoration:const InputDecoration(labelText:'کد یک‌بارمصرف شش‌رقمی')),
  FilledButton(onPressed:busy?null:connect,child:Text(busy?'در حال اتصال…':'اتصال به ویندوز')),
  const Text('هر دو دستگاه باید روی یک شبکه خصوصی و مورد اعتماد باشند.',style:TextStyle(fontSize:11,color:Colors.white60))
 ])));
 Widget chat()=>Column(children:[connection(),if(connected)...[
  Row(children:[Expanded(child:DropdownButtonFormField<String>(value:projectId,decoration:const InputDecoration(labelText:'پروژه'),items:projects.map((x)=>DropdownMenuItem(value:x['id'].toString(),child:Text(x['name'].toString(),overflow:TextOverflow.ellipsis))).toList(),onChanged:(v){if(v!=null)setState(()=>projectId=v);refresh();})),IconButton(onPressed:refresh,icon:const Icon(Icons.refresh))]),
  Expanded(child:ListView.builder(itemCount:runs.length,itemBuilder:(context,i){final run=runs[i];return Card(child:ListTile(leading:const Icon(Icons.task_alt),title:Text(run['task']?.toString()??'کار',maxLines:2,overflow:TextOverflow.ellipsis),subtitle:Text('${run['status']} • ${run['model']??''}'),trailing:run['status']=='paused'?IconButton(icon:const Icon(Icons.play_arrow),onPressed:()=>resumeRun(run['id'].toString())):const Icon(Icons.chevron_right),onTap:(){setState(()=>selectedRun=run['id'].toString());refresh();tabs.animateTo(1);}));})),
  Row(children:[Expanded(child:TextField(controller:message,minLines:1,maxLines:4,decoration:const InputDecoration(hintText:'یک کار برای ایجنت‌ها بنویسید…',border:OutlineInputBorder()))),IconButton.filled(onPressed:busy?null:sendTask,icon:const Icon(Icons.send))])
 ]else const Expanded(child:Center(child:Text('ابتدا به برنامه ویندوز متصل شوید.')))]);
 Widget activity()=>connected?RefreshIndicator(onRefresh:refresh,child:ListView(children:[
  Padding(padding:const EdgeInsets.all(12),child:Text('رویدادهای کار',style:Theme.of(context).textTheme.titleMedium)),
  ...events.reversed.map((e){final p=e['payload'] as Map? ?? {};final id=(p['agentId']??p['from']??'').toString();return Card(child:ListTile(leading:CircleAvatar(child:Text(glyph(profile[id]))),title:Text(e['type']?.toString()??'رویداد'),subtitle:Text((p['text']??p['task']??p['error']??p['stage']??'').toString(),maxLines:4,overflow:TextOverflow.ellipsis),trailing:Text(time(e['timestamp']))));}),
  if(events.isEmpty)const Padding(padding:EdgeInsets.all(30),child:Text('هنوز رویدادی ثبت نشده است.'))
 ])):connection();
 Widget characterTab()=>ListView(children:[
  const Padding(padding:EdgeInsets.all(12),child:Text('ظاهر هر ایجنت را جداگانه انتخاب کنید.')),
  ...agents.entries.map((entry)=>Card(child:Padding(padding:const EdgeInsets.all(12),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
   Row(children:[CircleAvatar(radius:22,child:Text(glyph(profile[entry.key]),style:const TextStyle(fontSize:24))),const SizedBox(width:10),Text(entry.value,style:const TextStyle(fontWeight:FontWeight.bold))]),
   const SizedBox(height:8),
   Wrap(
    spacing:6,
    runSpacing:6,
    children:cast.map((x)=>ChoiceChip(
     label:Text('${x['glyph']} ${x['name']}'),
     selected:profile[entry.key]==x['id'],
     onSelected:(_)=>changeCharacter(entry.key,x['id']!),
    )).toList(),
   )
  ])))),
 ]);
 @override Widget build(BuildContext context)=>Scaffold(
  appBar:AppBar(title:const Text('Council Room'),actions:[IconButton(onPressed:refresh,icon:const Icon(Icons.sync))],bottom:TabBar(controller:tabs,tabs:const[Tab(icon:Icon(Icons.chat_bubble_outline),text:'گفت‌وگو'),Tab(icon:Icon(Icons.timeline),text:'فعالیت'),Tab(icon:Icon(Icons.face_retouching_natural),text:'شخصیت‌ها')])),
  body:SafeArea(child:TabBarView(controller:tabs,children:[Padding(padding:const EdgeInsets.all(12),child:chat()),activity(),characterTab()]))
 );
}
