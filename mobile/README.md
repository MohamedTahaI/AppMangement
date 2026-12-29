# Building Manager: Mobile

The Android version of [Building Manager](../README.md), built with Expo, React Native and TypeScript.

## Run

```bash
npm install
npx expo start
```

## Scripts

| Command | Description |
| --- | --- |
| `npm start` | Start the Expo development server |
| `npm run android` | Start and open on Android |
| `npm run lint` | Run ESLint |
| `npx tsc --noEmit` | Type check |

## Build an APK

```bash
npx eas-cli build -p android --profile preview
```

## Source layout

| Folder | Contents |
| --- | --- |
| `src/app/` | Screens (Expo Router) |
| `src/components/` | UI components and navigation |
| `src/db/` | SQLite schema and data access |
| `src/services/` | Billing, reports, sync, backup, reminders, PIN |
| `docs/` | Design, testing and Google Apps Script documentation |

## Online sheet

The Apps Script code is in [`docs/apps-script/Code.gs`](docs/apps-script/Code.gs), with a [setup guide](docs/apps-script/SETUP.md) in Arabic.
