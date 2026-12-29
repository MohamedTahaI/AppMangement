<div align="center">

<img src="mobile/assets/images/building-icon.png" width="120" alt="Building Manager icon">

# Building Manager

**Transparent finance management for residential buildings, on Android and Windows.**

![React Native](https://img.shields.io/badge/React_Native-0.88-61DAFB?logo=react&logoColor=black)
![Expo](https://img.shields.io/badge/Expo-SDK_58-000020?logo=expo&logoColor=white)
![Electron](https://img.shields.io/badge/Electron-22-47848F?logo=electron&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-offline_first-003B57?logo=sqlite&logoColor=white)
![Google Sheets](https://img.shields.io/badge/Google_Sheets-live_sync-34A853?logo=googlesheets&logoColor=white)

[The story](#the-story) · [Features](#features) · [How it works](#how-it-works) · [Getting started](#getting-started) · [Structure](#project-structure)

</div>

## The story

This project started with a real problem in our own building. Many people were afraid to take responsibility for the accounts and for collecting the building's money, and nobody had time for the job.

So I built an app that makes collecting and tracking that money simple, encourages everyone to pay, and lets every resident see and check everything from their phone. The person handling the money no longer carries the burden alone, and nothing is hidden.

## Features

| Area | What you can do |
| --- | --- |
| **Dashboard** | See the balance, this month's collection and expenses, and recent activity |
| **Monthly dues** | Record full or partial payments for each apartment |
| **Special collections** | Collect one-off amounts, such as a major repair, and track expenses against them |
| **Overdue** | See which apartments still owe money, and how much |
| **Expenses** | Record expenses by category, including fixed monthly costs |
| **Adjustments** | Correct the balance with a recorded reason |
| **Statements** | Review each apartment's account, monthly statements and the transaction history |
| **Reports** | Export a month, a year or a custom period to PDF or Excel |
| **Online sheet** | Share a read-only Google Sheet with all residents |
| **Data safety** | Optional PIN lock, backup, restore and backup reminders |

> The app interface is in Arabic (right-to-left), the language of its users.

## How it works

```mermaid
flowchart LR
    M["Building manager"] --> A["Mobile or desktop app"]
    A --> D[("Local SQLite database")]
    A -- "sync" --> S["Google Apps Script"]
    S --> G["Google Sheet"]
    G -- "view only" --> R["Residents' phones"]
```

- **Offline first:** all data is stored on the manager's device. Internet is needed only for syncing.
- **Full transparency:** residents open the Google Sheet with view-only access to follow payments, overdue amounts, expenses and the balance.

To connect a sheet, follow the [setup guide](mobile/docs/apps-script/SETUP.md) (in Arabic).

## Tech stack

| | Mobile | Desktop |
| --- | --- | --- |
| **Framework** | React Native, Expo Router | Electron, React, Vite |
| **Language** | TypeScript | TypeScript |
| **Database** | `expo-sqlite` | `sql.js` (SQLite on WebAssembly) |
| **PDF** | `expo-print` | Electron printing |
| **Excel** | `xlsx-js-style` | `xlsx-js-style` |

## Getting started

You need Node.js and npm.

```bash
git clone https://github.com/MohamedTahaI/AppMangement.git
cd AppMangement
```

**Mobile**

```bash
cd mobile
npm install
npx expo start
```

**Desktop** (from the repository root)

```bash
cd desktop
npm install
npm run start
```

### Build installers

| Target | Folder | Command |
| --- | --- | --- |
| Android APK | `mobile/` | `npx eas-cli build -p android --profile preview` (needs an Expo account) |
| Windows installer | `desktop/` | `npm run build` (output in `release/`) |

## Project structure

```text
AppMangement/
├── mobile/                  # Android app (Expo)
│   ├── src/
│   │   ├── app/             # Screens (file-based routing)
│   │   ├── components/      # UI and navigation
│   │   ├── db/              # Schema and data access
│   │   ├── services/        # Billing, reports, sync, backup, PIN
│   │   └── theme/
│   └── docs/                # Design, testing and Apps Script docs
└── desktop/                 # Windows app (Electron)
    ├── electron/            # Main and preload processes
    └── src/
        ├── pages/           # Screens
        ├── components/      # UI and app shell
        ├── db/              # Schema and data access
        └── services/        # Billing, reports, sync, backup, PIN
```

More detail: [mobile](mobile/README.md) · [desktop](desktop/README.md)

## Author

**Mohamed Taha** · [@MohamedTahaI](https://github.com/MohamedTahaI)
