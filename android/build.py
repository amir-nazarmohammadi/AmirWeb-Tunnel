"""Build with Python 3, Java 21 and Android build-tools 37. No signing material belongs in this tree."""
import base64, hashlib, os, platform, secrets, shutil, subprocess, zipfile, re
from pathlib import Path
from verify_native import ABIS,verify
src=Path(__file__).resolve().parent
cache=Path(os.environ['AW_CACHE']).resolve()
out=Path(os.environ['AW_OUTPUT']).resolve()
out.mkdir(exist_ok=True,parents=True)
work=cache/'android-build'
bt=Path(os.environ['BUILD_TOOLS']).resolve()
java=Path(os.environ['JAVA_HOME'])/'bin'
is_win=os.name=='nt'
def run(*a,**kwargs):
 subprocess.run([str(x) for x in a],check=True,**kwargs)
def fetch(name,sha,url):
 dest=cache/name
 if not dest.is_file():
  run('curl.exe' if is_win else 'curl','-fSL','--retry','3','-o',dest,url)
 if hashlib.sha256(dest.read_bytes()).hexdigest().lower()!=sha.lower():raise ValueError('Check download '+name)
 return dest
sdk=fetch('android.jar','4566663C3876E022B4FA4CED8C8697C4AB1688267F090114FD92D027B32E619B','https://raw.githubusercontent.com/Sable/android-platforms/master/android-35/android.jar')
ecj=fetch('ecj.jar','05CC22A24E7982970F63A405FC6C820BC80B806F27F3C5A6236FC475F8F7152B','https://repo.maven.apache.org/maven2/org/eclipse/jdt/ecj/3.40.0/ecj-3.40.0.jar')
ov=fetch('core.apk','883b90c4640c94ed3fc1fb6e078341d85276fb66cecb277cb8cd4c3ba4426efb','https://github.com/schwabe/ics-openvpn/releases/download/v0.7.69/ics-openvpn-0.7.69.apk')
wg=fetch('wg.aar','2B9C16DB026496123E4DB695D26D03D1958A201096C7C4C89B21077DC70F3119','https://repo.maven.apache.org/maven2/com/wireguard/android/tunnel/1.0.20260102/tunnel-1.0.20260102.aar')
collection=fetch('collection.jar','632A0E5407461DE774409352940E292A291037724207A787820C77DAF7D33B72','https://maven.aliyun.com/repository/google/androidx/collection/collection/1.1.0/collection-1.1.0.jar')
secret=os.environ['AW_READER']
assert re.fullmatch('[a-zA-Z0-9_-]{43}',secret)
if work.exists():shutil.rmtree(work)
work.mkdir();os.chdir(work)
for n in ('gen','classes','dex'):Path(n).mkdir()
Path('gen/ReaderKey.java').write_text('package studio.amirweb.tunnel; final class ReaderKey {static final String VALUE="'+secret+'";}')
with zipfile.ZipFile(wg) as z:z.extract('classes.jar')
run(bt/'aapt2','compile','--dir',src/'res','-o','res.zip')
run(bt/'aapt2','link','--manifest',src/'AndroidManifest.xml','-I',sdk,'--java','gen','-A',src.parent/'ui','-o','base.apk','res.zip')
run(java/'java','-jar',ecj,'-1.8','-bootclasspath',os.pathsep.join(map(str,[sdk,bt/'core-lambda-stubs.jar'])),'-proc:none','-encoding','UTF-8','-nowarn','-d','classes','-classpath',os.pathsep.join(map(str,['classes.jar',collection])),*Path('gen').rglob('*.java'),*(src/'src').glob('*.java'))
with zipfile.ZipFile('app.jar','w') as z:
 for f in Path('classes').rglob('*.class'):z.write(f,f.relative_to('classes'))
run(java/'java','-cp',bt/'lib/d8.jar','com.android.tools.r8.D8','--release','--min-api','26','--lib',sdk,'--output','dex','app.jar','classes.jar',collection)
keystore=Path(os.environ['AW_KEYSTORE']).resolve()
if not keystore.exists():
 run(java/'keytool','-genkeypair','-alias','amirweb','-keystore',keystore,'-storetype','PKCS12','-storepass:env','AW_STOREPASS','-keyalg','RSA','-keysize','3072','-validity','10000','-dname','CN=AmirWeb Tunnel')
sign=[java/'java','-jar',bt/'lib/apksigner.jar']
requested=os.environ.get('AW_ABI') or ('arm64-v8a' if os.environ.get('AW_ARM64')=='1' else 'universal')
variants=['universal',*ABIS] if requested=='all' else [requested]
for variant in variants:
 if variant not in (*ABIS,'universal'):raise ValueError('Unknown AW_ABI')
 targets=list(ABIS) if variant=='universal' else [variant]
 shutil.copyfile('base.apk','variant.apk')
 with zipfile.ZipFile('variant.apk','a',zipfile.ZIP_DEFLATED) as z,zipfile.ZipFile(ov) as o,zipfile.ZipFile(wg) as w:
  z.write('dex/classes.dex','classes.dex')
  for arch in targets:
   z.write(cache/'engines'/arch,'lib/'+arch+'/libamircore.so')
   z.write(cache/'engines'/(arch+'.ovpnstart'),'lib/'+arch+'/libovpnstart.so')
   z.writestr('lib/'+arch+'/libovpncompat.so',o.read('assets/pie_openvpn.'+arch))
   for lib in ['libopenvpn.so','libovpnexec.so']:
    name='lib/'+arch+'/'+lib;z.writestr(name,o.read(name))
   z.writestr('lib/'+arch+'/libwg-go.so',w.read('jni/'+arch+'/libwg-go.so'))
  for f in (src.parent/'licenses').glob('*.txt'):z.write(f,'assets/licenses/'+f.name)
 verify('variant.apk',targets)
 run(bt/'zipalign','-f','-P','16','4','variant.apk','aligned.apk')
 apk=out/('AmirWeb-Tunnel-1.3.2-'+variant+'.apk')
 run(*sign,'sign','--ks',keystore,'--ks-pass','env:AW_STOREPASS','--ks-key-alias','amirweb','--v4-signing-enabled','false','--out',apk,'aligned.apk')
 run(*sign,'verify','--verbose',apk)
 verify(apk,targets)
 run(bt/'zipalign','-c','-P','16','4',apk)
 print(apk,hashlib.sha256(apk.read_bytes()).hexdigest())
