# Livewallspace Native Lock Screen Integration (macOS 15+)

This project now includes host-side integration and extension-ready templates.

## Implemented in host app

- Settings toggle: `Use Native Lock Screen Integration (macOS 15+)`
- On wallpaper change, host app prepares lock-screen source media.
- Handoff metadata is written to shared defaults contract keys:
  - `NativeLockScreenIntegrationEnabled`
  - `LockScreenSourceVideoURL`
  - `LockScreenProcessedVideoURL`
- Shared contract is in `LivewallspaceSharedContract.swift`.

## Files to use in Xcode

Host app files:

- `Livewallspace.entitlements`
- `LivewallspaceSharedContract.swift`
- `LockScreenSystemIntegrationManager.swift`

Extension files:

- `Extensions/LivewallspaceLockScreenExtension/LivewallspaceLockScreenExtension.swift`
- `Extensions/LivewallspaceLockScreenExtension/LivewallspaceSharedContract.swift`
- `Extensions/LivewallspaceLockScreenExtension/Info.plist`
- `Extensions/LivewallspaceLockScreenExtension/LivewallspaceLockScreenExtension.entitlements`

## Xcode target wiring steps

1. Open the project/workspace in Xcode.
2. Add App Group capability to host app target:
   - group id: `group.com.livewallspace.shared`
   - use `Livewallspace.entitlements`.
3. Add a new wallpaper/lock-screen extension target supported by your macOS SDK.
4. Set extension Info.plist to `Extensions/LivewallspaceLockScreenExtension/Info.plist`.
5. Add extension App Group capability:
   - group id: `group.com.livewallspace.shared`
   - use `Extensions/LivewallspaceLockScreenExtension/LivewallspaceLockScreenExtension.entitlements`.
6. Add extension source files listed above to the extension target membership.
7. Ensure host app and extension use the same Team and signing style.
8. Build and run host app.

## Runtime flow

1. Enable native lock-screen integration in Livewallspace Settings.
2. Set a video as wallpaper in Livewallspace.
3. Host app writes processed video URL and flags to shared defaults.
4. Open System Settings > Wallpaper and select the Livewallspace extension block.
5. Lock screen should use Apple pipeline playback when supported by OS and extension point.
