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
