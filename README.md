# Weekly Check-in

A private weekly self-assessment app for your phone. It tracks mood (PHQ-9, GAD-7), pleasure, hormone and energy signs, and thinking and typing tasks, and it charts them against the events you log.

- Works offline once installed. No accounts, no analytics, no network requests.
- Your answers are stored **only on your phone**. Only the app's code goes on GitHub.

## What's in this folder

| Path | What it is |
|---|---|
| `index.html`, `css/`, `js/` | The app |
| `sw.js` | Lets the app work offline |
| `manifest.webmanifest`, `icons/` | Name and icon for the home screen |
| `tests/` | Unit tests. Open `tests/` in the browser after deploying to run them |

---

## 1. Put it on GitHub Pages

Upload the **contents of this `checkin` folder**, not the folder itself, so `index.html` ends up at the top level of the repository.

1. Sign in at <https://github.com> (or create a free account at <https://github.com/signup>).
2. Top right, tap **+** → **New repository**.
   - Name: `checkin` (any name works; it becomes part of the address).
   - Choose **Public**. Free GitHub Pages needs a public repository. That's fine: only the app's code is uploaded, never your data.
   - Tap **Create repository**.
3. On the new repository page, click **uploading an existing file**. If you don't see it: **Add file** → **Upload files**.
4. On your PC, open this `checkin` folder in File Explorer. Select **everything inside it** (Ctrl + A): `css`, `icons`, `js`, `tests`, `index.html`, `manifest.webmanifest`, `sw.js`, `README.md`. Drag it all onto the GitHub upload area. Use Edge or Chrome, which keep the folders when you drag.
5. Wait until every file is listed, then click **Commit changes**.
6. Check the file list: you should see the folders `css`, `icons`, `js`, `tests` and `index.html` at the top level.
7. Go to **Settings** → **Pages** (left menu).
   - Under **Build and deployment**, set **Source** to **Deploy from a branch**.
   - Set **Branch** to `main` with folder `/ (root)`, then click **Save**.
8. Wait 1–2 minutes and refresh the Pages settings page. It will show **"Your site is live at https://YOUR-USERNAME.github.io/checkin/"**.
9. Open that address on your PC to check it loads. Optional: open `https://YOUR-USERNAME.github.io/checkin/tests/`. It should say "97 passed, 0 failed".

### Updating the app later

1. Upload the changed files to the repository the same way (same names replace the old ones).
2. In `sw.js`, change `const VERSION = 'v1';` to `'v2'` (then `'v3'`, and so on). Otherwise phones keep the old cached copy.
3. On the phone, open the app, close it fully, and open it again. The new version loads on the second open.

Updating never touches your data.

---

## 2. Install it on your iPhone

1. On the iPhone, open **Safari**. It must be Safari: other browsers on iPhone can't add web apps properly.
2. Type the address: `https://YOUR-USERNAME.github.io/checkin/`
3. Tap the **Share** button (square with an arrow pointing up). On newer iOS it may be under the **⋯** button.
4. Scroll down and tap **Add to Home Screen**.
5. Check the name "Check-in" and make sure **Open as Web App** is on (if shown). Tap **Add**.
6. Open the app **from the new home-screen icon**, not from Safari.
   - Important: the home-screen app keeps its **own** storage, separate from Safari. Always use the icon.
7. Test offline: turn on **Airplane Mode**, close the app (swipe it away), and open it again from the icon. It should open normally. Turn Airplane Mode off again.

### First-time setup inside the app

1. **Events** tab: the seed events are already there. Tap each **Topiramate** entry and set the real start and end dates. Tap **Bupropion started** and add its date. Uncheck "Approximate" when a date is exact.
2. **More** → **Calendar reminder**: pick a day and time, tap **Get calendar file (.ics)**, then **Add to Calendar** (or **Add All**). This creates a weekly repeating reminder.
3. **More** → **Word-finding input**: choose "Say aloud + tap +1" or "Type words".
4. Optional: **More** → **Load demo data** to preview the charts. **Remove demo data** deletes only the demo items.
5. Turn off silent mode during the word-finding tasks if you want to hear the end sound.

### Backups (please do these)

Your data exists only inside this app on this phone. Deleting the app, clearing website data, or losing the phone loses it.

- **More** → **Full backup (JSON)** → save to Files or iCloud Drive, or email it to yourself. The home screen shows how long since the last backup and reminds you after 30 days.
- To restore (for example on a new phone): install the app, then **More** → **Restore from backup…** and pick the file.
- **Export sessions (CSV)** and **Export events (CSV)** open in Excel, Numbers or Google Sheets.
- **Doctor summary** shows the last 12 weeks of charts, a score table and the event log. Tap **Print / Save as PDF**. On iPhone, the print screen's share button saves a PDF.

---

## Notes

- **PHQ-9 / GAD-7** appear when it's been 13+ days since you last completed them. You can answer them anyway or skip them at the start of that section.
- **Letter fluency** rotates F → A → S automatically. You can tap a different letter before starting.
- **Typing results** are stored with the keyboard type (phone or hardware) and charted separately.
- The **typing classifier** is automatic, but every error can be re-labelled by tapping it. Both the automatic and your final label are saved.
- The **pleasure check**, **hormone/energy checklist** and **typing measures** are custom and not validated. They're for comparing you with yourself over time.
