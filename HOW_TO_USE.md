# Using Vibecheck

Vibecheck is a private notebook for short reminders about people in your life. Sign in with either of the two accounts authorized by the notebook, add a person, and type notes directly on that person's card.

## Everyday use

- **Add person** creates a card. Type a name and choose **Add picture** to select a photo; it is resized and stored as a JPEG in Firestore.
- Type a note in the notes area. **Enter** starts the next note; **Shift+Enter** adds a line break. **Backspace** on an empty note removes it.
- **Search a name** filters the cards. **Read** switches to read-only mode; choose **Edit** to make changes again.
- **Delete person** asks for confirmation and removes the person and their notes.
- The sync label shows **Synced**, **Waiting to sync**, or **Offline**. Offline edits are queued on this device and sync after connectivity returns.
- **Export** downloads a JSON backup. **Import** validates the selected backup before asking to restore it. Matching IDs are overwritten; records not in the backup are kept. Import does not delete other records.
- Sign out when finished, especially on a shared device.

## Install and offline use

Open the site once while online, then use the browser's **Install app** or **Add to Home Screen** action. Vibecheck caches its app files for offline opening; sign-in and syncing still require internet access. Firestore's persistent local cache keeps notebook data available offline on supported browsers.

## Access

Only `duttarupam027@gmail.com` and `falcongaming803@gmail.com` can use the shared notebook. Firestore security rules enforce this on the database; the sign-in screen also rejects other accounts.

## Folders, order and view
- Publish firestore.rules in Firebase before using folders.
- Pick a folder, then "+ Folder" to nest one inside it. Choose each person's folder on their card.
- Arrows (or dragging the dots on a computer) reorder people.
- "Reposition": drag the photo, then "Save position".
- Sizes and hidden photos sync across devices.
