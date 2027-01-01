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
shutil.copyfile(cache/'engines'/'AmirWeb.Core.exe',out/'AmirWeb.Core.exe')
shutil.copyfile(src/'Cheetah.ico',out/'Cheetah.ico')
csc=Path(os.environ['WINDIR'])/'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
def build(name,*args):
 subprocess.run([csc,'/nologo','/codepage:65001','/target:winexe','/optimize+','/platform:x64','/win32icon:'+str(src/'AmirWeb.ico'),'/out:'+name+'.exe',*args],check=True,cwd=out)
build('AmirWeb.Connection','/win32manifest:'+str(src/'connection.manifest'),src/'Connection.cs',src/'TunnelTest.cs')
with tempfile.TemporaryDirectory() as temp:
 key=Path(temp)/'reader'
 secret=os.environ['AW_READER']
 assert re.fullmatch('[a-zA-Z0-9_-]{43}',secret)
 key.write_text(secret)
 resources=['/resource:'+str(f)+',ui.'+f.name for f in (src.parent/'ui').iterdir() if f.is_file()]
 build('AmirWeb Tunnel',*refs,'/r:System.Web.Extensions.dll','/r:System.Security.dll','/r:Microsoft.CSharp.dll',*resources,'/resource:'+str(key)+',release.reader',src/'Client.cs',src/'Session.cs',src/'TunnelTest.cs',src/'Probes.cs')
shutil.make_archive(str(out),'zip',out.parent,out.name)
print(out)
compiler=os.environ.get('AW_ISCC')
if compiler:
 installer=out.parent/'Windows-Full'
 prereqs=Path(os.environ.get('AW_PREREQS',cache/'prereqs')).resolve()
 expected={'OpenVPN-2.7.10-I001-amd64.msi': '77B20C83628280422CA04D8979FF61E5871592283231B258EEC63AFD1E8F3BC3',
           'wireguard-amd64-1.1.1.msi': '7BFED60AD61B785C914B38B61555A975488E1D3EC472DBFB2FCDF498FCA75242',
           'MicrosoftEdgeWebview2Setup.exe': '63E5BF691A7EF836950A28AB98DCA63A0572BDADABE15A69588E61CF7F1812A1',
           'ndp48-web.exe': '0BBA3094588C4BFEC301939985222A20B340BF03431563DEC8B2B4478B06FFFA'}
 for name,digest in expected.items():
  path=prereqs/name
  if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest().upper()!=digest:
   raise SystemExit('Missing or changed prerequisite: '+name+'. See Components.txt. Check the vendor signature before updating the hash pins.')
 installer.mkdir(exist_ok=True)
 subprocess.run([compiler,'/Q','/DPayload='+str(out),'/DPrereqs='+str(prereqs),'/O'+str(installer),src/'Installer.iss'],check=True)
 setup=installer/'AmirWeb-Tunnel-1.3.2-Windows-x64-Full.exe'
 digest=hashlib.sha256(setup.read_bytes()).hexdigest()
 (installer/(setup.name+'.sha256')).write_bytes((digest+'  '+setup.name+'\n').encode('ascii'))
 print(setup,digest)
