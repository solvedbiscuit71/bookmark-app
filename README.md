# Bookmarks

A small, self-hosted bookmark library for saving and organizing links in your browser. It is designed as a calm, keyboard-friendly place to keep frequently used pages and collections of links, without an account or application server.

## Features

- Save bookmarks with a URL, optional title, and up to 12 comma-separated tags.
- Edit bookmarks, delete them with a short-lived undo action, and track how often they are opened.
- Browse the nine most-opened bookmarks; use search to find any saved bookmark by title, tag, or domain.
- Create named link groups and open a group’s links together in separate tabs.
- Search history keeps the 30 most recent Google queries and websites opened with the `/` and `?` shortcuts in the search results.
- Import and export bookmarks as CSV.
- Use the search dialog with the keyboard: press **⌘F** on macOS or **Ctrl+F** elsewhere to open it; use arrow keys and Enter to navigate. Prefix a query with `/` to open a website directly, or `?` to search Google.
- Responsive layout, accessible labels and dialog semantics, and visible keyboard focus styles.

## Open the app

This is a standalone static app intended to be opened directly from the filesystem—no server, build step, package installation, or backend is required. Open `index.html` in a modern browser; the page and its scripts load from a `file:///` URL.

The app uses browser features including IndexedDB and `crypto.randomUUID()`. Browser support for IndexedDB on `file:///` pages varies, and storage may be isolated per file or unavailable depending on the browser. Keep the project files together, use the same browser and file path, and export CSV backups regularly. If local storage is unavailable, the app will show an error.

## Data and privacy

Bookmarks, groups, and the 30 most recent website and Google-search history entries are stored locally in the browser’s IndexedDB database (`bookmark-library`), in separate `bookmarks`, `groups`, and `history` object stores. There is no account, remote database, or built-in sync. Data is local to the browser profile and origin, so clearing browser site data or changing profiles/origins may make it unavailable. Export CSV periodically if you want a portable bookmark backup.

The app does make external requests for the DM Sans and DM Mono fonts from Google Fonts. When you choose to search Google, the entered query is sent to Google. Opening a saved link navigates to that destination, which can receive the usual request information from your browser.

## CSV format

The exporter writes `bookmarks.csv` with these columns:

| Column | Description |
| --- | --- |
| `url` | Required bookmark address (`http`, `https`, or `file` URL) |
| `title` | Display title; defaults to the domain when empty |
| `tags` | Tags separated by `|` in exported files (the importer also accepts commas and semicolons) |
| `favicon` | Accepted as an import column; currently not used for display |
| `createdAt` | Creation timestamp in milliseconds; optional on import |

CSV fields are quoted and escaped. Imports require a header row with a `url` column; invalid rows cause the import to fail with the row number. Imported bookmarks are added as new entries rather than merged with existing ones.

## Project structure

- `index.html` — page structure, forms, dialogs, and accessible landmarks.
- `app.js` — UI rendering and interactions, validation, search, CSV handling, and bookmark/group behavior.
- `storage.js` — IndexedDB setup and persistence operations exposed through `window.BookmarkStore`.
- `styles.css` — responsive layout, Gruvbox-inspired dark theme, and component styling.
- `favicon.svg` — local application mark.

The app is a dependency-free client-side application: `index.html` loads `storage.js` and `app.js` directly, while the UI layer delegates persistence to the small storage wrapper.
