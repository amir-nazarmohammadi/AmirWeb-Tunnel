# AmirWeb Tunnel

### دانلود نسخهٔ ۱٫۲٫۰

[اندروید ۸ به بالا · APK یونیورسال](https://github.com/amir-nazarmohammadi/AmirWeb-Tunnel/releases/download/v1.2.0/AmirWeb-Tunnel-1.2.0-universal.apk) · [نصب کامل ویندوز ۱۰ و ۱۱ · Full EXE](https://github.com/amir-nazarmohammadi/AmirWeb-Tunnel/releases/download/v1.2.0/AmirWeb-Tunnel-1.2.0-Windows-x64-Full.exe) · [نسخهٔ بدون نصب · ZIP](https://github.com/amir-nazarmohammadi/AmirWeb-Tunnel/releases/download/v1.2.0/AmirWeb-Tunnel-1.2.0-Windows-x64.zip) · [راهنمای نصب و فایل‌های انتشار](https://github.com/amir-nazarmohammadi/AmirWeb-Tunnel/releases/latest)

هر دو نسخه رایگان‌اند. در ویندوز ۱۰ و ۱۱ با معماری x64، فایل **Full.exe** را اجرا کنید. اگر قبلاً نسخهٔ ساده را نصب کرده‌اید، برنامه را ببندید و همین فایل را روی نسخهٔ فعلی نصب کنید. کانفیگ‌های فعلی حفظ می‌شوند.

بسته‌های رسمی OpenVPN و WireGuard داخل فایل Full هستند. نصب‌کننده در صورت نیاز آن‌ها را نصب می‌کند. برای نصب درایورها، ویندوز ممکن است مجوز مدیر بخواهد. اگر WebView2 یا ‎.NET Framework 4.8 نصب نباشد، برای دریافت آن از مایکروسافت به اینترنت نیاز دارید. در صورت درخواست، قبل از اتصال ویندوز را دوباره راه‌اندازی کنید.

نسخهٔ قدیمی Setup.exe و نسخهٔ ZIP پیش‌نیازها را نصب نمی‌کنند. در اندروید هر دو موتور داخل یک فایل APK قرار دارند.

در تنظیمات اندروید، «تونل برنامه‌ها» را باز کنید و یکی از سه حالت «همه»، «فقط برنامه‌های انتخابی» یا «همه به‌جز برنامه‌های انتخابی» را انتخاب کنید. تغییرات پس از اتصال مجدد اعمال می‌شوند. اگر اندروید دسترسی به شبکه بدون VPN را مسدود کرده باشد، برنامه‌های خارج از تونل ممکن است اینترنت نداشته باشند.

### About

A Persian, right-to-left VPN client for Android and Windows. The client imports signed `.am`, `.amb` and `amir://v1/` packages. An external publisher signs the names, connection messages and VPN settings together.

## Features

- Android VPN service with embedded OpenVPN and WireGuard engines, a foreground notification, and independent inclusion and exclusion lists for launchable apps. A single APK includes arm64-v8a, armeabi-v7a, x86_64 and x86 libraries
- Windows 10/11 x64 desktop client with a Full installer that provisions the official VPN engines and a connection helper that requests elevation
- Optional support page with one-click address copying for six networks. No payment is needed to use the app. The Telegram shortcut remains in Settings.
- Local file picker, incoming files, password-protected imports, signed text links, favorites, search, bulk latency checks, individual and bulk deletion
- Black and gold falcon artwork with platinum, rose gold and bronze themes and three connection layouts, with a connection banner after OpenVPN reports CONNECTED or WireGuard reports a handshake
- Android Keystore and Windows DPAPI for local storage. No analytics, cloud sync or subscription server

## Use

On Android, open a package from a file manager or share it to the app. File associations depend on the originating app and MIME type. The + menu also accepts files and pasted links. Use a current Android System WebView. Android 8 (API 26) is the minimum SDK.

On Windows 10/11 x64, close the app and run the [Full installer](https://github.com/amir-nazarmohammadi/AmirWeb-Tunnel/releases/download/v1.2.0/AmirWeb-Tunnel-1.2.0-Windows-x64-Full.exe). It also upgrades the basic installation in place. The outer EXE is unsigned. Compare its SHA-256 with the [published checksum](https://github.com/amir-nazarmohammadi/AmirWeb-Tunnel/releases/download/v1.2.0/AmirWeb-Tunnel-1.2.0-Windows-x64-Full.exe.sha256). The unmodified, vendor-signed OpenVPN and WireGuard packages are bundled. Setup checks the default Program Files paths and installs missing engines using Windows Installer. Approve the Windows administrator prompts for the drivers. Setup includes the Microsoft web installers for .NET Framework 4.8 and WebView2. Internet access is needed for either missing runtime. Restart Windows if requested.

The client installs for your account with a Start menu entry and an optional desktop shortcut. Uninstalling via Windows Settings retains local profiles and shared components. The older Setup EXE and the portable ZIP require the runtimes and the appropriate engine to be installed already. For portable use, extract the ZIP and run AmirWeb Tunnel.exe. The optional file and URL handlers can be registered in Settings. Existing defaults can still take priority. Windows uses the routes defined by the VPN profile and server. Per-app selection is Android only.

OpenVPN for Android uses a full-device default route for each address family it receives, scoped to selected apps when configured. If no DNS server is provided, Android OpenVPN uses Cloudflare DNS inside the tunnel. WireGuard respects the supplied AllowedIPs and DNS. Idle peers may need traffic from an included app before the first handshake. Latency checks use a TCP connection or ICMP reachability and are separate from VPN authentication. An unavailable measurement is not a connection verdict.

## Building the Windows installer

For the Full installer alongside the portable ZIP, set `AW_ISCC` to the absolute path of [Inno Setup 7](https://jrsoftware.org/inno-setup/downloads) ISCC.exe. Put the four original vendor packages listed in `Components.txt` in `AW_CACHE/prereqs` or set `AW_PREREQS` to their directory. The file names and SHA-256 values must match. Vendor bootstrapper downloads may change. Verify the vendor signatures before updating both the Windows build script and Installer.iss. The Windows build writes the installer and its checksum to `AW_OUTPUT/Windows-Full`. Without `AW_ISCC` it builds only the portable client.

## Build from source

Use a fresh cache and output directory outside this repository. On Windows set these environment variables before invoking Python 3.10+.

| Variable | Purpose |
| --- | --- |
| AW_CACHE | Absolute directory for build inputs and scratch files. The android-build subdirectory is recreated. |
| AW_OUTPUT | Directory for packaged applications |
| AW_READER | 32 deployment-specific random bytes encoded as unpadded base64url. Use a fresh value for an independent build. |
| JAVA_HOME | Java 21 root with java and keytool |
| BUILD_TOOLS | Path to Android SDK build-tools 37 with aapt2, apksigner, D8 and zipalign |
| AW_KEYSTORE | Absolute path to a private Android PKCS12 keystore with alias amirweb. A new one is created if absent. |
| AW_STOREPASS | Password of the private keystore |

The repository keeps the source files side by side. Run `python build.py android` or `python build.py windows` from the checkout. The launcher stages a temporary directory with platform resources in the Android and Windows build layouts. In a structured source archive run `python android/build.py` or `python windows/build.py`. The latter needs Windows x64, .NET Framework 4.8 and its C# compiler. Dependencies are downloaded into the cache and checked against pinned SHA-256 digests. The build scripts do not need a publisher signing key. An independent distribution needs a matching publisher verification key in publisher.js and matching reader material. Unrelated reader values cannot import this publisher's packages.

## Security and verification

The client checks the ECDSA P-256 publisher signature before requesting a password or decoding an envelope. The authenticated payload uses AES-256-GCM. Password-protected envelopes combine a PBKDF2-SHA256 factor (600,000 iterations) with the deployment reader material using HKDF-SHA256. Passwords are checked on import. The local profile remains available to that device until deleted. Offline clients must access the clear settings during use, so the reader material is not a durable secrecy boundary against a device owner. Someone can forward an intact package. Changing its signed contents invalidates it.

Profiles are limited to self-contained client configurations. External scripts and file references are unsupported. Windows WireGuard uses a transient tunnel service and a restricted temporary configuration accessible to administrators and SYSTEM during the session. A crash or forced shutdown may leave the service or file behind. OpenVPN uses standard input. See [test plan](TESTING.md) for deployment checks.

## Components and source

The client source is distributed under GPL-2.0-or-later with the linking exceptions described in [the OpenVPN for Android notice](ics-openvpn.txt) for OpenSSL and Apache-2.0 libraries. Third-party components retain their own licenses. The private publishing tool, credentials, signing files and VPN profiles are outside this repository.

- [OpenVPN for Android v0.7.69](https://github.com/schwabe/ics-openvpn/tree/v0.7.69) provides the unmodified OpenVPN executable and shared library. Corresponding sources and build scripts are in that release tree and its submodules.
- [WireGuard Android tunnel 1.0.20260102](https://repo.maven.apache.org/maven2/com/wireguard/android/tunnel/1.0.20260102/) and [wireguard-go](https://git.zx2c4.com/wireguard-go/), with AndroidX collection 1.1.0.
- The interface uses Vazirmatn, Lucide icons and pako 2.1.0. See the included license texts. Windows packages include Microsoft WebView2 notices.
