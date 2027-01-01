# AmirWeb Tunnel

### دانلود نسخهٔ ۱.۳.۲

فقط یک فایل متناسب با دستگاهتان را نصب کنید. اگر معماری دستگاه را نمی‌دانید، **Universal** را بگیرید. برای ارتقا، نسخهٔ قبلی را نگه دارید و فایل جدید را روی همان نصب کنید.

| دستگاه | دانلود |
|---|---|
| اندروید یونیورسال، انتخاب پیشنهادی | [universal.apk](https://github.com/amir-nazarmohammadi/AmirWeb-Tunnel/releases/download/v1.3.2/AmirWeb-Tunnel-1.3.2-universal.apk) |
| اندروید ARM شصت‌وچهار بیتی | [arm64-v8a.apk](https://github.com/amir-nazarmohammadi/AmirWeb-Tunnel/releases/download/v1.3.2/AmirWeb-Tunnel-1.3.2-arm64-v8a.apk) |
| اندروید ARM سی‌ودوبیتی | [armeabi-v7a.apk](https://github.com/amir-nazarmohammadi/AmirWeb-Tunnel/releases/download/v1.3.2/AmirWeb-Tunnel-1.3.2-armeabi-v7a.apk) |
| اندروید x86 شصت‌وچهار بیتی | [x86_64.apk](https://github.com/amir-nazarmohammadi/AmirWeb-Tunnel/releases/download/v1.3.2/AmirWeb-Tunnel-1.3.2-x86_64.apk) |
| اندروید x86 سی‌ودوبیتی | [x86.apk](https://github.com/amir-nazarmohammadi/AmirWeb-Tunnel/releases/download/v1.3.2/AmirWeb-Tunnel-1.3.2-x86.apk) |
| نصب کامل ویندوز ۱۰ و ۱۱، معماری x64 | [Windows-x64-Full.exe](https://github.com/amir-nazarmohammadi/AmirWeb-Tunnel/releases/download/v1.3.2/AmirWeb-Tunnel-1.3.2-Windows-x64-Full.exe) |

[فهرست SHA-256 فایل‌ها](https://github.com/amir-nazarmohammadi/AmirWeb-Tunnel/releases/download/v1.3.2/SHA256SUMS.txt) · [صفحهٔ ریلیز](https://github.com/amir-nazarmohammadi/AmirWeb-Tunnel/releases/tag/v1.3.2)

اندروید ۸ به بالا پشتیبانی می‌شود. در ویندوز برنامه را ببندید و نصب‌کنندهٔ Full را اجرا کنید. بسته‌های رسمی OpenVPN و WireGuard داخل نصب‌کننده هستند. نصب درایورها به تأیید مدیر ویندوز و دریافت پیش‌نیازهای ناقص WebView2 و ‎.NET Framework 4.8 به اینترنت نیاز دارد. فایل نصب اصلی ویندوز امضای دیجیتال ناشر ندارد.

### امکانات این نسخه

- فایل‌های امضاشدهٔ `.am` و `.amb` یا لینک `amir://v1/` را با دکمهٔ افزودن وارد کنید. فایل‌های قبلی قابل استفاده‌اند.
- بخش «سرورها» امکان انتخاب پینگ واقعی HTTPS و پینگ TCP را می‌دهد. زمان موفق سبز و نتیجهٔ ناموفق ‎−۱ قرمز است. یک سرور فقط UDP ممکن است در آزمون TCP پاسخ ندهد.
- اتصال خودکار در ابتدا خاموش است. پس از فعال‌سازی، برنامه سرورها را با پینگ واقعی می‌سنجد و در صورت قطع، گزینهٔ بعدی را امتحان می‌کند. قطع دستی، اتصال خودکار را متوقف می‌کند.
- حذف همهٔ کانفیگ‌ها با تأیید کاربر از تنظیمات و سرورها ممکن است. دکمهٔ دریافت کانفیگ هنگام خطای سرور، کانال درج‌شده در بسته یا کانال پیش‌فرض را باز می‌کند.
- در اندروید خطای شروع OpenVPN در دستگاه‌های دارای مسیر موقت نامعتبر اصلاح شده است. تونل برنامه‌ها در اندروید سه حالت «همه»، «فقط برنامه‌های انتخابی» و «همه به‌جز برنامه‌های انتخابی» دارد. ویندوز از مسیریابی سیستم و تنظیمات پروفایل استفاده می‌کند.
- در ویندوز پینگ واقعی OpenVPN با اجازهٔ مدیر، رابط آزاد و یک مسیر موقت مخصوص مقصد آزمون کار می‌کند. آزمون‌های OpenVPN به‌ترتیب انجام می‌شوند. مسدودبودن مقصد سنجش یا محدودیت مسیرهای پروفایل می‌تواند باعث ‎−۱ شود.

### About

A Persian, right-to-left VPN client for Android and Windows. The client imports signed `.am`, `.amb` and `amir://v1/` packages. An external publisher signs the names, connection messages and VPN settings together.

## Features

- Android VPN service with embedded OpenVPN and WireGuard engines, a foreground notification, and independent inclusion and exclusion lists for launchable apps. Universal and individual builds for arm64-v8a, armeabi-v7a, x86_64 and x86
- Windows 10/11 x64 desktop client with a Full installer that provisions the official VPN engines and a connection helper that requests elevation
- OpenVPN, WireGuard, AmneziaWG, VLESS, VMess, Trojan and Shadowsocks profiles on both platforms. See the [test plan](TESTING.md) for limitations.
- Optional support page with one-click address copying for six networks. No payment is needed to use the app. The Telegram shortcut remains in Settings.
- Local file picker, incoming files, password-protected imports, signed text links, favorites, search, bulk latency checks, individual and bulk deletion
- Falcon and cheetah designs, light and dark modes, color themes, live traffic counters and a connection banner
- Android Keystore and Windows DPAPI for local storage. No analytics, cloud sync or subscription server

## Use

On Android, open a package from a file manager or share it to the app. File associations depend on the originating app and MIME type. The + menu also accepts files and pasted links. Use a current Android System WebView. Android 8 (API 26) is the minimum SDK.

On Windows 10/11 x64, close the app and run the [Full installer](https://github.com/amir-nazarmohammadi/AmirWeb-Tunnel/releases/download/v1.3.2/AmirWeb-Tunnel-1.3.2-Windows-x64-Full.exe). It also upgrades the basic installation in place. The outer EXE is unsigned. Compare its SHA-256 with the [published checksum](https://github.com/amir-nazarmohammadi/AmirWeb-Tunnel/releases/download/v1.3.2/SHA256SUMS.txt). The unmodified, vendor-signed OpenVPN and WireGuard packages are bundled. Setup checks the default Program Files paths and installs missing engines using Windows Installer. Approve the Windows administrator prompts for the drivers. Setup includes the Microsoft web installers for .NET Framework 4.8 and WebView2. Internet access is needed for either missing runtime. Restart Windows if requested.

The client installs for your account with a Start menu entry and an optional desktop shortcut. Uninstalling via Windows Settings retains local profiles and shared components. The older Setup EXE and the portable ZIP require the runtimes and the appropriate engine to be installed already. For portable use, extract the ZIP and run AmirWeb Tunnel.exe. The optional file and URL handlers can be registered in Settings. Existing defaults can still take priority. Windows uses the routes defined by the VPN profile and server. Per-app selection is Android only.

OpenVPN for Android uses a full-device default route for each address family it receives, scoped to selected apps when configured. If no DNS server is provided, Android OpenVPN uses Cloudflare DNS inside the tunnel. WireGuard respects the supplied AllowedIPs and DNS. On Android, latency checks time an HTTPS response via the selected configuration (Cloudflare, with Google as a fallback). OpenVPN probes use a separate user-space IP stack. WireGuard peers with restricted AllowedIPs may exclude both test destinations. An unavailable measurement does not prove a server is offline. Automatic selection is opt-in per session. It tries reachable profiles in ascending latency order and stops on manual disconnect or permission revocation. On Windows, the Go core probes proxy and WireGuard profiles without installing a system tunnel. Windows OpenVPN checks use the official engine, request administrator consent, ignore configured and pushed routes and DNS for the test, and add a temporary IPv4 host route for the HTTPS check at www.gstatic.com. The app verifies the outgoing adapter. Probes run serially for OpenVPN and may fail if no adapter is available. The separate TCP mode tests only a port and cannot establish whether a VPN login works. The configured server and test destination can observe the network requests.

## Building the Windows installer

For the Full installer alongside the portable ZIP, set `AW_ISCC` to the absolute path of [Inno Setup 7](https://jrsoftware.org/inno-setup/downloads) ISCC.exe. Put the four original vendor packages listed in [windows/Components.txt](windows/Components.txt) in `AW_CACHE/prereqs` or set `AW_PREREQS` to their directory. The file names and SHA-256 values must match. Vendor bootstrapper downloads may change. Verify the vendor signatures before updating both the Windows build script and Installer.iss. The Windows build writes the installer and its checksum to `AW_OUTPUT/Windows-Full`. Without `AW_ISCC` it builds only the portable client.

## Build from source

Use a fresh cache and output directory outside this repository. On Windows set these environment variables before invoking Python 3.10+.

| Variable | Purpose |
| --- | --- |
| AW_CACHE | Absolute directory for build inputs and scratch files. The android-build subdirectory is recreated. |
| AW_OUTPUT | Directory for packaged applications |
| AW_READER | 32 deployment-specific random bytes encoded as unpadded base64url. Use a fresh value for an independent build. |
| JAVA_HOME | Java 21 root with java and keytool |
| BUILD_TOOLS | Path to Android SDK build-tools 37 with aapt2, apksigner, D8 and zipalign |
| ANDROID_NDK_HOME | Extracted Android NDK r30 root for all four Android PIE targets |
| AW_KEYSTORE | Absolute path to a private Android PKCS12 keystore with alias amirweb. A new one is created if absent. |
| AW_STOREPASS | Password of the private keystore |
| AW_ABI | Android output selection. Use `all` for five APKs, `universal` (default), or one ABI name from the table above. |

From the repository root with Go 1.26+ run `python core/build.py --android` followed by `python android/build.py` for Android. For Windows run `python core/build.py --windows` followed by `python windows/build.py`. The latter needs Windows x64, .NET Framework 4.8 and its C# compiler. Dependencies are downloaded into the cache and checked against pinned SHA-256 digests. The build scripts do not need a publisher signing key. An independent distribution needs a matching publisher verification key in ui/publisher.js and matching reader material. Unrelated reader values cannot import this publisher's packages.

## Security and verification

The client checks the ECDSA P-256 publisher signature before requesting a password or decoding an envelope. The authenticated payload uses AES-256-GCM. Password-protected envelopes combine a PBKDF2-SHA256 factor (600,000 iterations) with the deployment reader material using HKDF-SHA256. Passwords are checked on import. The local profile remains available to that device until deleted. Offline clients must access the clear settings during use, so the reader material is not a durable secrecy boundary against a device owner. Someone can forward an intact package. Changing its signed contents invalidates it.

Profiles are limited to self-contained client configurations. External scripts and file references are unsupported. Windows WireGuard uses a transient tunnel service and a restricted temporary configuration accessible to administrators and SYSTEM during the session. A crash or forced shutdown may leave the service or file behind. OpenVPN uses standard input. See [test plan](TESTING.md) for deployment checks.

## Components and source

The client source is distributed under GPL-2.0-or-later with the linking exceptions described in [the OpenVPN for Android notice](licenses/ics-openvpn.txt) for OpenSSL and Apache-2.0 libraries. Third-party components retain their own licenses. The private publishing tool, credentials, signing files and VPN profiles are outside this repository.

- [OpenVPN for Android v0.7.69](https://github.com/schwabe/ics-openvpn/tree/v0.7.69) provides the unmodified OpenVPN executable and shared library. Corresponding sources and build scripts are in that release tree and its submodules.
- [WireGuard Android tunnel 1.0.20260102](https://repo.maven.apache.org/maven2/com/wireguard/android/tunnel/1.0.20260102/) and [wireguard-go](https://git.zx2c4.com/wireguard-go/), with AndroidX collection 1.1.0.
- [Mihomo](https://github.com/MetaCubeX/mihomo) and its Go dependencies are pinned in [core/go.mod](core/go.mod) and [core/go.sum](core/go.sum). See [the core license](licenses/mihomo.txt).
- The interface uses Vazirmatn, Lucide icons and pako 2.1.0. See the licenses directory. Windows packages include Microsoft WebView2 notices.
