# How Vibecheck works

Vibecheck is plain HTML, CSS, and JavaScript ES modules, served directly by Vercel. There is no build step or application framework. Firebase 11.6.1 modules load from Google's gstatic CDN.

## Modules and storage

- `auth.js` initializes the Firebase app, provides Google sign-in/out, and checks the two permitted email addresses for the UI.
- `data.js` uses Firestore with persistent local cache and multiple-tab coordination. It watches `people` and each person's `bullets` subcollection and writes compatible documents without migrating existing data.
- `ui.js` builds cards with DOM APIs and `.textContent`/form values; it does not insert user text as HTML. It owns direct editing, keyboard handling, filtering, and read-only mode.
- `backup.js` validates imported JSON IDs, fields, JPEG data URLs, and document sizes, and creates the JSON download. Restore writes/overwrites matching document IDs and deliberately does not remove records absent from the backup.
- `app.js` connects authentication, data listeners, UI actions, backups, and sync/error status.

Person documents keep the existing `name`, `photo`, and `created` fields at `people/{id}`. Notes remain `text` and `order` fields at `people/{id}/bullets/{id}`. Photos are compressed JPEG data URLs; no Cloud Storage is used.

## Security and deployment

`firestore.rules` allows reads and writes only for the two authorized email addresses, including the notes subcollection. Publish these rules to the existing `vibecheckforme` Firestore database in Firebase Console (Firestore Database → Rules). Client-side email checks alone are not a security boundary.

Vercel should serve the repository root as static files over HTTPS. The web manifest and service worker make the app installable and cache the app modules, icons, stylesheet, manifest, and Firebase SDK files. Bump the cache name in `sw.js` when changing the cached app file set.

- `extras.js`: folders (`folders/{id}`: name, parent), view settings (`settings/view`), and the person fields level, folder, pos, px, py.
