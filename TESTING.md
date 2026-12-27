# Release checks

1. Build on a clean machine with an isolated cache. Verify APK signatures and ZIP alignment. Check the launcher, content intents, and the four native architectures.
2. On a test handset, verify a known publisher file, a multi-item bundle and a pasted link. A modified package and an unrelated publisher must fail. A wrong password must leave the vault unchanged.
3. On Android, test VIEW and SEND from a file manager and Telegram. If the sender does not offer a handler, save the file and use +. Deny VPN consent once and ensure the UI resets.
4. Use authorized test accounts. Confirm a known working OpenVPN TCP, OpenVPN UDP and WireGuard session. Compare egress IP and DNS with the provider's expected values. Test IPv4 and IPv6 when available. Verify the app selection with two independent browsers. Confirm the banner appears after connection, the notification disconnects and changing network or revoking consent returns an accurate status.
5. On Windows, test both engines using official installations and a standard user account. Exercise UAC cancellation, disconnect, exit and restart. Check that the temporary WireGuard service and its restricted file are removed after disconnect.
6. Confirm the device vault persists after restart and that deleting a single item or all items updates the next launch. Exercise long names, Persian, emoji, empty lists and large sets. Test both successful and unanswered latency checks.

7. Upgrade from 1.1 without resetting the app. Check that the old app selection is still in include mode. For each VPN engine test all apps, only a chosen browser, and all except a different browser. Reconnect after each change. Confirm the lists remain independent after a restart. Confirm cancelling a draft leaves the active selection unchanged.
8. Open Support on Android and Windows. Confirm the six copy buttons each copy exactly the displayed address, including case and punctuation. Test long addresses at 320 pixels. Clipboard failures should leave the text selectable. No transfer or external web request is needed.
9. Confirm the signed universal APK contains all three native libraries for each advertised ABI. Check 16 KB ELF segment alignment on both 64-bit architectures. Verify that downloads match the checksums in the release.

10. Compile the installer and check its Persian display, icon scaling, prerequisite hints and finish options. Use an isolated Windows account to test shortcuts and uninstallation. For a file-only smoke test, compile with the Inno Setup preprocessor variable `TestRoot` pointing to an empty temporary directory. This uses a distinct test ID and skips OS integration. Verify installed payload bytes, reinstall, then uninstall and verify that unrelated files are preserved.

A UI status event test alone does not establish that the VPN transports traffic. Run the device checks before a production rollout.