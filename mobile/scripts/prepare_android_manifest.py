from pathlib import Path

manifest = Path("android/app/src/main/AndroidManifest.xml")
text = manifest.read_text(encoding="utf-8")
marker = "<application"
if marker not in text:
    raise SystemExit("AndroidManifest.xml has no application element")

permission = '<uses-permission android:name="android.permission.INTERNET" />'
if permission not in text:
    text = text.replace(marker, permission + "\n    " + marker, 1)

if "android:usesCleartextTraffic=" not in text:
    text = text.replace(
        marker,
        '<application android:usesCleartextTraffic="true"',
        1,
    )

manifest.write_text(text, encoding="utf-8")
print("Android manifest prepared: INTERNET permission and LAN HTTP enabled.")
