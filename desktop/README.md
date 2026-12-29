# Building Manager: Desktop

The Windows version of [Building Manager](../README.md), built with Electron, React and TypeScript. It is a port of the mobile app with the same database structure and accounting logic.

## Requirements

- Node.js 18 or newer for development
- Windows 7 64-bit or newer to run the app (Electron is pinned to 22.3.27, the last release supporting Windows 7 and 8)

## Commands

| Command | Description |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run start` | Run in development mode |
| `npm run dev` | Preview the interface in a browser |
| `npm run typecheck` | Type check |
| `npm run build` | Build the Windows installer into `release/` |

## How it works

- **Database:** SQLite through `sql.js`, saved to disk after every write, at `%APPDATA%\building-finance-desktop\building-finance.sqlite`.
- **PDF export:** uses Electron's built-in printing.
- **Google Sheet sync:** requests go through Electron's main process to avoid CORS restrictions.

## Differences from mobile

- Backup reminders are checked when the app opens, not while it is closed.
- Haptics and pull-to-refresh are not available.
- The developer test screens are not included.

## Known limitations

- The installer is not code signed, so Windows may show an "unknown publisher" warning.
- No custom installer icon is configured yet.
- Accounting logic is duplicated from the mobile app, so changes must be applied to both.
