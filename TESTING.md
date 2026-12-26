# Release checks

1. Build on a clean machine with an isolated cache. Verify APK signatures and ZIP alignment. Check the launcher, content intents, and the four native architectures.
2. On a test handset, verify a known publisher file, a multi-item bundle and a pasted link. A modified package and an unrelated publisher must fail. A wrong password must leave the vault unchanged.
3. On Android, test VIEW and SEND from a file manager and Telegram. If the sender does not offer a handler, save the file and use +. Deny VPN consent once and ensure the UI resets.
4. Use authorized test accounts. Confirm a known working OpenVPN TCP, OpenVPN UDP and WireGuard session. Compare egress IP and DNS with the provider's expected values. Test IPv4 and IPv6 when available. Verify the app selection with two independent browsers. Confirm the banner appears after connection, the notification disconnects and changing network or revoking consent returns an accurate status.
5. On Windows, test both engines using official installations and a standard user account. Exercise UAC cancellation, disconnect, exit and restart. Check that the temporary WireGuard service and its restricted file are removed after disconnect.
6. Confirm the device vault persists after restart and that deleting a single item or all items updates the next launch. Exercise long names, Persian, emoji, empty lists and large sets. Test both successful and unanswered latency checks.

A UI status event test alone does not establish that the VPN transports traffic. Run the device checks before a production rollout.