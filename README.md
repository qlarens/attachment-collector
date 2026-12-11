<div align="center">

<img src=".github/banner.png" width="100%" alt="Attachment Collector — finds every attachment on a page and downloads them one by one or as a single ZIP">

[![Version](https://img.shields.io/badge/version-1.3.0-7c5cff?style=flat-square)](../../releases/latest)
[![Chrome 106+](https://img.shields.io/badge/Chrome-106%2B-4285F4?style=flat-square&logo=googlechrome&logoColor=white)](#installation)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-34A853?style=flat-square)](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3)
[![Dependencies: 0](https://img.shields.io/badge/dependencies-0-success?style=flat-square)](package.json)
[![License: CC BY-NC-ND 4.0](https://img.shields.io/badge/license-CC_BY--NC--ND_4.0-2563EB?style=flat-square)](LICENSE.txt)

</div>

## Features

- 🔍 Scrolls the page by itself and collects links to files
- 🎯 Keyword filters: include, exclude, search within results
- 📦 Download files one by one or as a single ZIP
- 🗂 Original formats kept: `.package`, `.ts4script`, `.zip`, `.rar`, `.pdf`, images and more
- 🔐 Patreon attachments available to your account
- 🔁 Progress, error list and retry for failed downloads
- 🌐 English and Russian interface

## Installation

1. Download `Attachment-Collector-1.3.0.zip` from [Releases](../../releases/latest) and unpack it into a permanent folder.
2. Open `chrome://extensions/` and turn on **Developer mode**.
3. Click **Load unpacked** and select the folder that contains `manifest.json`.

> [!NOTE]
> Keep the folder after installing: Chrome loads the extension from it. To update, replace its contents and click ⟳ on the extension card.

## Usage

The interface is in English by default. To switch to Russian, pick **Русский** in the language menu next to ⚙ in the popup, or in settings under **Appearance**.

1. Open a page with attachments. Sign in if the files are private.
2. Click the extension icon, then **▶ Start**. Allow access to the site.
3. Click **⬇ Download available as ZIP** or **Download separately**.
4. Keep the source page and the download tab open until the download finishes.

| Field | When | Example |
| --- | --- | --- |
| Include words | before scanning | `hair, clothes` — at least one word |
| Exclude words | before scanning | `preview, old` — skip the file |
| Search found files | after scanning | `hair .package` — all words at once |

Separate files go to `Downloads/Attachment Collector`. Scroll delay, number of rounds, file extensions, ZIP name, language and accent color are in settings (⚙).

<details>
<summary><b>FAQ</b></summary>

- **The list is empty.** Clear the filters, increase the scroll delay, turn off same-domain-only search.
- **A Patreon attachment says “No access”.** Sign in to an account that can see the post, reload the page and scan again.
- **Why access to `patreonusercontent.com`?** Patreon stores the files themselves on this server.
- **Some files did not download.** Click **Retry failed** on the download tab. If the session expired, sign in again and rescan.
- **Large ZIP.** The archive must be smaller than 4 GB. Download big collections in parts.

</details>

## Development

Node.js 22+, no dependencies.

```sh
npm test               # unit tests
npm run test:browser   # browser checks at http://127.0.0.1:8765/tests/browser.html
npm run pack           # build into dist/: ZIP, file list, SHA-256
```

```
background.js   service worker: settings, download redirects
content.js      page scanner
ui/             popup, settings, download tab
shared/         downloading, file names, permissions, ZIP, translations
tests/          node:test and browser test bench
```

## License

[CC BY-NC-ND 4.0](LICENSE.txt) © Clarence Everhart (qlarens)
