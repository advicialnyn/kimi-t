# Nyx Study Vault

A fast, modern, static study-notes website. Store questions & answers (definitions,
short questions, long answers) in a file-manager-style folder tree, synced to a JSON
file in YOUR GitHub repo. Runs entirely on GitHub Pages — no server, no build step.

## Files
| File | What it is |
|---|---|
| `index.html` | Public viewer (the website visitors see) |
| `nyn.html` | Your admin panel at `/nyn` — add / edit / delete everything |
| `store.js` | Shared data layer + GitHub sync + storage usage meter |
| `viewer.js` / `admin.js` | Page logic |
| `style.css` | Styling |

## Setup (5 minutes)

1. **Create a repo for the site** (e.g. `my-vault`) — public or private — and enable
   **GitHub Pages** (Settings → Pages → deploy from `main` / root).
2. Upload all these files to that repo.
3. **Create a second private repo** for the data, e.g. `my-vault-data` (it can be the
   same repo too — your choice).
4. Create a **classic Personal Access Token**: GitHub → Settings → Developer settings →
   Personal access tokens → Tokens (classic) → generate with the **`repo`** scope.
   - Fine-grained tokens also work — give them **Contents: read/write** on the data repo.
   - ⚠️ The token is stored **only in your browser's localStorage**. It is never written
     into the repo, the code, or `data.json`. (That is why there is no token in the code.)
5. Open `https://<you>.github.io/<repo>/nyn.html` → click **⚙ GitHub storage** → enter
   owner/repo/path/branch/token → Save. The first save creates `data.json` in the repo.
6. Done. Every save in `/nyn` auto-commits to your repo within a second.

## Features

**Viewer (`index.html`)**
- Tabs on top: Home · Entirely · 1st / 2nd / 3rd / 4th Year
- File-manager browsing: `practical / experiment-1 / definitions / short questions …`
  — unlimited nesting, folders shown first, questions A→Z, **full answers always shown**
- Inside any folder: **"All in <folder>"** chip aggregates the whole subtree;
  separate **"This folder"** chip shows only that level
- **Entirely** tab: every stored Q&A in the vault, alphabetical
- **Trending box** on home (set from `/nyn` with the ★ button) — big, animated, tappable
- Per folder: **Copy** (all Q&A as text), **Download PDF**, **Share** (copies a deep link)
- Every card shows **added date/time** and **edited date/time**

**Admin (`/nyn`)**
- One box for question, one rich-text box for the answer
- Toolbar: **bold, italic, underline, text size, align left/center/right/justify**
- **Super questions**: insert images inline — they stay exactly where you place them
- **"Show less to viewers"** checkbox: visitors see a preview + "See more"
  (default unchecked → everyone sees the full answer)
- **Bulk add**: paste many Q&A at once, separated like
  ```
  // question one
  the answer
  // question two
  the answer
  ```
  (with live preview of what was detected)
- Folders: create, rename, color, label, delete, move questions between folders
- Storage usage meter (% of your repo) in the footer; sync status badge in the header

## Notes
- Data merges by revision number — last saved copy wins, so only edit from one place at a time.
- Images are embedded as base64 inside `data.json`; keep them small (the usage meter helps).
- Everything works offline-first: if GitHub settings aren't filled in, data lives in the
  browser; fill in settings later to sync it all up.
