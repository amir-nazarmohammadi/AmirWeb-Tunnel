from pathlib import Path
import os,hashlib,subprocess,shutil,zipfile,tempfile,re
src=Path(__file__).resolve().parent
cache=Path(os.environ['AW_CACHE']).resolve()
out=Path(os.environ['AW_OUTPUT']).resolve()/'AmirWeb-Windows-x64'
out.mkdir(parents=True,exist_ok=True)
package=cache/'webview.zip'
if not package.exists():
 subprocess.run(['curl.exe','-fsSL','--retry','3','-o',package,'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.2903.40/microsoft.web.webview2.1.0.2903.40.nupkg'],check=True)
if hashlib.sha256(package.read_bytes()).hexdigest().upper()!='EF128016DD1E51C59178C827ED5B8AA3322C57AFA8675D930F8109505542AD74':raise ValueError('Check WebView2 download')
refs=[]
with zipfile.ZipFile(package) as z:
 for dll in ['Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll']:
  (out/dll).write_bytes(z.read('lib/net462/'+dll))
  refs.append('/r:'+dll)
 (out/'WebView2Loader.dll').write_bytes(z.read('runtimes/win-x64/native/WebView2Loader.dll'))
 (out/'WebView2-License.txt').write_bytes(z.read('LICENSE.txt'))
 (out/'WebView2-Notice.txt').write_bytes(z.read('NOTICE.txt'))
shutil.copytree(src.parent/'licenses',out/'licenses',dirs_exist_ok=True)
shutil.copyfile(src.parent/'LICENSE',out/'LICENSE.txt')
csc=Path(os.environ['WINDIR'])/'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
def build(name,*args):
 subprocess.run([csc,'/nologo','/codepage:65001','/target:winexe','/optimize+','/platform:x64','/win32icon:'+str(src/'AmirWeb.ico'),'/out:'+name+'.exe',*args],check=True,cwd=out)
build('AmirWeb.Connection','/win32manifest:'+str(src/'connection.manifest'),src/'Connection.cs')
with tempfile.TemporaryDirectory() as temp:
 key=Path(temp)/'reader'
 secret=os.environ['AW_READER']
 assert re.fullmatch('[a-zA-Z0-9_-]{43}',secret)
 key.write_text(secret)
 resources=['/resource:'+str(f)+',ui.'+f.name for f in (src.parent/'ui').iterdir() if f.is_file()]
 build('AmirWeb Tunnel',*refs,'/r:System.Web.Extensions.dll','/r:System.Security.dll',*resources,'/resource:'+str(key)+',release.reader',src/'Client.cs',src/'Session.cs')
shutil.make_archive(str(out),'zip',out.parent,out.name)
print(out)
compiler=os.environ.get('AW_ISCC')
if compiler:
 installer=out.parent/'Windows-Setup'
 installer.mkdir(exist_ok=True)
 subprocess.run([compiler,'/Q','/DPayload='+str(out),'/O'+str(installer),src/'Installer.iss'],check=True)
 setup=installer/'AmirWeb-Tunnel-1.2.0-Windows-x64-Setup.exe'
 digest=hashlib.sha256(setup.read_bytes()).hexdigest()
 (installer/(setup.name+'.sha256')).write_bytes((digest+'  '+setup.name+'\n').encode('ascii'))
 print(setup,digest)
