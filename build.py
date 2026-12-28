"""Stage the platform resource layout and run its build script."""
from pathlib import Path
import tempfile,shutil,sys,subprocess
root=Path(__file__).resolve().parent
layout={'.gitignore': '.gitignore',
        'LICENSE': 'LICENSE',
        'README.md': 'README.md',
        'TESTING.md': 'TESTING.md',
        'AndroidManifest.xml': 'android/AndroidManifest.xml',
        'build_android.py': 'android/build.py',
        'apache.txt': 'licenses/apache.txt',
        'go.txt': 'licenses/go.txt',
        'ics-openvpn.txt': 'licenses/ics-openvpn.txt',
        'Lucide.txt': 'licenses/Lucide.txt',
        'pako.txt': 'licenses/pako.txt',
        'Vazirmatn.txt': 'licenses/Vazirmatn.txt',
        'app.js': 'ui/app.js',
        'codec.js': 'ui/codec.js',
        'flight.webp': 'ui/flight.webp',
        'icons.js': 'ui/icons.js',
        'index.html': 'ui/index.html',
        'mark.svg': 'ui/mark.svg',
        'pako.min.js': 'ui/pako.min.js',
        'publisher.js': 'ui/publisher.js',
        'style.css': 'ui/style.css',
        'vazir.woff2': 'ui/vazir.woff2',
        'AmirWeb.ico': 'windows/AmirWeb.ico',
        'build_windows.py': 'windows/build.py',
        'Client.cs': 'windows/Client.cs',
        'Components.txt': 'windows/Components.txt',
        'Connection.cs': 'windows/Connection.cs',
        'connection.manifest': 'windows/connection.manifest',
        'Installer.iss': 'windows/Installer.iss',
        'Session.cs': 'windows/Session.cs',
        'Engine.java': 'android/src/Engine.java',
        'Main.java': 'android/src/Main.java',
        'status.xml': 'android/res/drawable/status.xml',
        'mipmap-hdpi.png': 'android/res/mipmap-hdpi/ic.png',
        'mipmap-mdpi.png': 'android/res/mipmap-mdpi/ic.png',
        'mipmap-xhdpi.png': 'android/res/mipmap-xhdpi/ic.png',
        'mipmap-xxhdpi.png': 'android/res/mipmap-xxhdpi/ic.png',
        'mipmap-xxxhdpi.png': 'android/res/mipmap-xxxhdpi/ic.png',
        'styles.xml': 'android/res/values/styles.xml'}
if len(sys.argv)!=2 or sys.argv[1] not in ('android','windows'):
 raise SystemExit('Usage: python build.py android|windows')
with tempfile.TemporaryDirectory() as work:
 for source,name in layout.items():
  if name=='.gitignore':continue
  output=Path(work)/name
  output.parent.mkdir(exist_ok=True,parents=True)
  shutil.copyfile(root/source,output)
 subprocess.run([sys.executable,str(Path(work)/sys.argv[1]/'build.py')],check=True)
