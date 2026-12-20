// Removes the download tokens of private files, so that old links stop working.
// Logos and avatars keep their tokens. Prints counts only, never names or links.
//
// Run in Google Cloud Shell for project sigh-f656a:
//   npm i firebase-admin && node revokeFileTokens.cjs           (dry run)
//   node revokeFileTokens.cjs --apply                           (revoke)
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getStorage } = require('firebase-admin/storage');

initializeApp({
  projectId: 'sigh-f656a',
  storageBucket: 'sigh-f656a.appspot.com',
});
const apply = process.argv.includes('--apply');
const bucket = getStorage().bucket();
const db = getFirestore();
const PRIVATE = [
  'athletes/',
  'teams/',
  'federations/',
  'technicalComittee/',
  'technicalOfficers/',
];

function toPath(value) {
  if (typeof value !== 'string' || !value) return null;
  if (!value.startsWith('https://')) return value;
  const prefix = `/v0/b/${bucket.name}/o/`;
  const path = decodeURIComponent(new URL(value).pathname);
  return path.startsWith(prefix) ? path.slice(prefix.length) : null;
}

async function main() {
  const keep = new Set();
  for (const [collection, field] of [
    ['teams', 'logo'],
    ['federations', 'logo'],
    ['users', 'photoUrl'],
  ]) {
    const rows = await db.collection(collection).select(field).get();
    for (const row of rows.docs) {
      const path = toPath(row.get(field));
      if (path) keep.add(path);
    }
  }

  const counts = {};
  for (const prefix of PRIVATE) {
    const count = { files: 0, kept: 0, withoutToken: 0, revoked: 0 };
    const [files] = await bucket.getFiles({ prefix });
    for (const file of files) {
      count.files++;
      if (keep.has(file.name) || file.name.endsWith('/logo')) {
        count.kept++;
        continue;
      }
      if (!file.metadata.metadata?.firebaseStorageDownloadTokens) {
        count.withoutToken++;
        continue;
      }
      if (apply)
        await file.setMetadata({
          metadata: { firebaseStorageDownloadTokens: null },
        });
      count.revoked++;
    }
    counts[prefix] = count;
  }
  console.log(apply ? 'APPLIED' : 'DRY RUN (nothing changed)');
  console.table(counts);
}

main().catch(error => {
  console.error(error.message);
  process.exit(1);
});
