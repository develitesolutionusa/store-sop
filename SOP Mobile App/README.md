# Store SOP — Mobile App (Expo / React Native)

Independent iOS and Android companion app connected to the **same live Supabase backend** as `SOP Web`.

## Quick start

```bash
cd "SOP Mobile App"
npm install
npx expo start
```

Scan the QR code with Expo Go, or press `i` (iOS Simulator) / `a` (Android Emulator).

## Environment variables

Create a `.env` file in `SOP Mobile App` if you want to override the shared Supabase project configuration:

```env
EXPO_PUBLIC_SUPABASE_URL="https://eiapipqeiihoqcwwtwcc.supabase.co"
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY="sb_publishable_imlGr2-SgrjmgFALohzHYw_zNPxoNnB"
```

## Roles supported
- **Employee**: Live shift checklists, camera/gallery completion photos, note entry, undo window, personal work history, account code change.
- **Admin**: Live dashboard, daily report browser, staff directory (add employee, reset sign-in code, deactivate/reactivate), checklists & tasks management, store timing rules & announcements.
- **Super admin**: Multi-company management, pause/resume subscriptions, one-time admin code reset, platform activity log.

## Over-the-Air (EAS Update) setup & usage

This app is configured with `expo-updates` and EAS Update channels (`development`, `preview`, `production`) using `runtimeVersion.policy: "fingerprint"`.

### One-time setup (on your computer)
```bash
cd "SOP Mobile App"
npm install
npx eas-cli update:configure
npm run lint
npm run build:apk
```
Install that new APK on your Android devices once. (`eas update:configure` writes your real Expo `projectId` and `updates.url` into `app.json`.)

### Push future UI / code updates (no APK reinstall needed)
```bash
# For preview APK builds
npm run update:preview -- --message "Describe your change"

# For Play Store production builds
npm run update:production -- --message "Describe your change"
```
Users receive the update automatically the next time they open the app (or via **Account → App updates → Check for updates**). Only run `npm run build:apk` again if you install/upgrade a native Expo package or change `app.json` native config/permissions.

