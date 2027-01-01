/* Start the packaged OpenVPN 2 engine by its absolute path even when a
 * device linker does not search the app directory for DT_NEEDED libraries. */
#include <dlfcn.h>
#include <stdio.h>
#include <string.h>
#include <limits.h>

int main(int argc, char **argv) {
    char path[PATH_MAX];
    const char *slash = strrchr(argv[0], '/');
    if (!slash || (size_t)(slash-argv[0])+sizeof("/libopenvpn.so")>sizeof(path))
        return 125;
    snprintf(path, sizeof(path), "%.*s/libopenvpn.so", (int)(slash-argv[0]), argv[0]);
    void *lib = dlopen(path, RTLD_NOW | RTLD_LOCAL);
    if (!lib) { fputs("cannot link executable\n",stderr); return 126; }
    int (*entry)(int, char **, char **) = dlsym(lib, "main");
    if (!entry) { fputs("cannot locate symbol\n",stderr); return 127; }
    extern char **environ;
    return entry(argc,argv,environ);
}
