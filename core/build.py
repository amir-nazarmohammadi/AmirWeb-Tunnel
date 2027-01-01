"""Build the client-only cores before packaging. Use --android for APK-only builds."""
import os, subprocess, hashlib, sys, platform
from pathlib import Path

src=Path(__file__).resolve().parent
cache=Path(os.environ['AW_CACHE']).resolve()/'engines'
cache.mkdir(parents=True,exist_ok=True)
env=dict(os.environ,GOARM='7')
android={
    'arm64-v8a':('arm64','aarch64'),
    'armeabi-v7a':('arm','armv7a'),
    'x86_64':('amd64','x86_64'),
    'x86':('386','i686'),
}

def build(name, flags, **settings):
    output=cache/name
    subprocess.run(['go','build','-mod=readonly','-trimpath',*flags,'-o',output,'.'],
                   cwd=src,env=dict(env,**settings),check=True)
    print(name,hashlib.sha256(output.read_bytes()).hexdigest(),flush=True)

if '--android' not in sys.argv:
    build('AmirWeb.Core.exe',['-tags','with_gvisor','-ldflags','-s -w -buildid='],
          GOOS='windows',GOARCH='amd64',CGO_ENABLED='0')
if '--windows' not in sys.argv:
    host=platform.system().lower()+'-x86_64'
    clang=Path(os.environ['ANDROID_NDK_HOME'])/'toolchains/llvm/prebuilt'/host/'bin'/('clang.exe' if os.name=='nt' else 'clang')
    if not clang.is_file():raise FileNotFoundError(clang)
    # cmfa delegates per-app routing to VpnService.Builder. The root-mode
    # package monitor reads /data/system/packages.xml, inaccessible to apps.
    for name,(cpu,target) in android.items():
        triple=f'{target}-linux-android{"eabi" if cpu=="arm" else ""}26'
        cc=f'"{clang.as_posix()}" --target={triple}'
        subprocess.run([clang,'--target='+triple,'-fPIE','-pie','-Wall','-Werror','-Os','-s',
                        '-Wl,-z,max-page-size=16384','-o',cache/(name+'.ovpnstart'),
                        src.parent/'android/ovpnstart.c','-ldl'],check=True)
        build(name,['-tags','with_gvisor,cmfa,netgo,osusergo','-buildmode=pie','-ldflags',
                    '-s -w -buildid= -linkmode external -extldflags=-Wl,-z,max-page-size=16384'],
              GOOS='android',GOARCH=cpu,CGO_ENABLED='1',CC=cc)
