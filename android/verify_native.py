"""Fail packaging if the APK contains the wrong ABI, loader or native dependency."""
import struct
import zipfile

ABIS = {'arm64-v8a': (2,183), 'armeabi-v7a': (1,40), 'x86_64': (2,62), 'x86': (1,3)}
EXECUTABLES = {'libovpnexec.so','libovpncompat.so','libamircore.so','libovpnstart.so'}
LIBRARIES = EXECUTABLES | {'libwg-go.so','libopenvpn.so'}
SYSTEM = {'libc.so','libm.so','libdl.so','liblog.so','libandroid.so'}

def inspect(data, abi, lib):
    def require(ok, message):
        if not ok:
            raise ValueError(f'{abi}/{lib} {message}')
    bits,cpu=ABIS[abi]
    wide=bits==2
    require(data[:6]==b'\x7fELF'+bytes([bits,1]),'ELF class')
    require(struct.unpack_from('<HH',data,16)==(3,cpu),'requires Android PIE or shared object for this CPU')
    def read(a,b,offset):return struct.unpack_from('<'+(b if wide else a),data,offset)
    phoff=read('I','Q',28 if not wide else 32)[0]
    size,count=read('HH','HH',54 if wide else 42)
    loads=[]
    interp=None
    dyn=None
    for i in range(count):
        fields=read('8I','II6Q',phoff+size*i)
        kind=fields[0]
        if wide:off,va,length=fields[2],fields[3],fields[5]
        else:off,va,length=fields[1],fields[2],fields[4]
        if kind==1:
            loads.append((va,off,length))
            if wide:require(fields[-1]>=16384 and (va-off)%16384==0,'16K alignment')
        if kind==2:dyn=(off,length)
        if kind==3:interp=data[off:off+length].rstrip(b'\0')
    require(loads and dyn,'missing load or dynamic table')
    expected=(b'/system/bin/linker64' if wide else b'/system/bin/linker') if lib in EXECUTABLES else None
    require(interp==expected,'unexpected interpreter')
    needed=[]
    strtab=None
    for pos in range(dyn[0],sum(dyn),16 if wide else 8):
        tag,val=read('II','QQ',pos)
        if tag==0:break
        if tag==1:needed.append(val)
        if tag==5:strtab=val
    base=next(off+strtab-va for va,off,n in loads if va<=strtab<va+n)
    deps={data[base+i:data.index(b'\0',base+i)].decode('ascii') for i in needed}
    require(deps<=LIBRARIES|SYSTEM,'missing dependencies '+str(deps-LIBRARIES-SYSTEM))
    if lib in ('libovpnexec.so','libovpncompat.so'):
        require('libopenvpn.so' in deps,'missing OpenVPN dependency')
    if lib=='libwg-go.so':
        for name in ('wgGetSocketV4','wgGetSocketV6','wgTurnOn','wgTurnOff','wgGetConfig','wgVersion'):
            require(('Java_com_wireguard_android_backend_GoBackend_'+name+'\0').encode() in data,'missing JNI '+name)
    return ','.join(sorted(deps))

def verify(apk,targets):
    with zipfile.ZipFile(apk) as z:
        names=[n for n in z.namelist() if n.startswith('lib/')]
        if sorted(names)!=sorted(f'lib/{abi}/{lib}' for abi in targets for lib in LIBRARIES):
            raise ValueError('incomplete, duplicate or unrecognized ABI entries')
        for n in sorted(names):
            _,abi,lib=n.split('/')
            print(n,inspect(z.read(n),abi,lib))
if __name__=='__main__':
    import sys
    verify(sys.argv[1],sys.argv[2:] or ABIS)
