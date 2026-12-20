// Storage rules against local Firestore and Storage emulators. Run after security.cjs.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { createRequire } = require('node:module');
const { test } = require('node:test');
const { initializeApp, deleteApp } = require('firebase/app');
const {
  connectStorageEmulator,
  deleteObject,
  getBytes,
  getDownloadURL,
  getStorage,
  ref,
  uploadBytes,
} = require('firebase/storage');

const projectId = 'demo-sigh';
const bucket = 'demo-sigh.appspot.com';
const host = process.env.FIREBASE_STORAGE_EMULATOR_HOST;
assert.match(process.env.FIRESTORE_EMULATOR_HOST ?? '', /^127\.0\.0\.1:\d+$/);
assert.match(host ?? '', /^127\.0\.0\.1:\d+$/);
process.env.GCLOUD_PROJECT = projectId;
const backend = createRequire(require.resolve('../functions/package.json'));
const adminApp = backend('firebase-admin/app');
const admin =
  adminApp.getApps().find(app => app.name === 'seed') ??
  adminApp.initializeApp({ projectId }, 'seed');
const db = backend('firebase-admin/firestore').getFirestore(admin);

const pdf = { contentType: 'application/pdf' };
const png = { contentType: 'image/png' };
const small = new Uint8Array([1, 2, 3]);
const allowed = promise => assert.doesNotReject(promise);
const denied = promise =>
  assert.rejects(promise, error => error.code === 'storage/unauthorized');

// storage.rules is the interim set (no Firestore lookups). storage.full.rules
// is deployed once the Storage service agent can read Firestore.
for (const [file, full] of [
  ['storage.full.rules', true],
  ['storage.rules', false],
])
test(`Storage rules: ${file}`, async t => {
  const loaded = await fetch(`http://${host}/internal/setRules`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      rules: { files: [{ name: file, content: readFileSync(file, 'utf8') }] },
    }),
  });
  assert.ok(loaded.ok, await loaded.text());
  // Without Firestore lookups, organization folders only require a login.
  const scoped = full ? denied : allowed;
  const users = {
    su: ['USER', 'sa', 'Ativo'],
    sp: ['USER', 'sa', 'Pendente'],
    sca: ['ADMINCLUBE', 'sa', 'Ativo'],
    scb: ['ADMINCLUBE', 'sb', 'Ativo'],
    sfa: ['ADMINFEDERACAO', 'sf', 'Ativo'],
    sfb: ['ADMINFEDERACAO', 'sg', 'Ativo'],
    sroot: ['ADMIN', 'central', 'Ativo'],
    soff: ['ADMIN', 'central', 'Inativo'],
  };
  await Promise.all(
    Object.entries(users).map(([uid, [role, relatedId, status]]) =>
      db.doc(`users/${uid}`).set({ role, relatedId, status }),
    ),
  );
  const clients = [];
  const as = uid => {
    const app = initializeApp(
      { projectId, apiKey: 'demo', storageBucket: bucket },
      `storage-${file}-${uid ?? 'anonymous'}`,
    );
    const storage = getStorage(app);
    connectStorageEmulator(
      storage,
      '127.0.0.1',
      Number(host.split(':')[1]),
      uid ? { mockUserToken: { sub: uid } } : {},
    );
    clients.push(app);
    return path => ref(storage, path);
  };
  t.after(async () => {
    await Promise.all(clients.map(app => deleteApp(app)));
  });
  const [su, sp, sca, scb, sfa, sfb, sroot, soff, anon] = [
    'su',
    'sp',
    'sca',
    'scb',
    'sfa',
    'sfb',
    'sroot',
    'soff',
    undefined,
  ].map(as);

  await t.test('athletes write only their own documents', async () => {
    await allowed(uploadBytes(su('athletes/su/documents/noc'), small, pdf));
    await allowed(uploadBytes(sp('athletes/sp/documents/noc'), small, pdf));
    await denied(uploadBytes(su('athletes/sp/documents/noc'), small, pdf));
    await denied(uploadBytes(sca('athletes/su/documents/noc'), small, pdf));
    await denied(uploadBytes(su('athletes/su/documents/other'), small, pdf));
    await denied(uploadBytes(anon('athletes/su/documents/noc'), small, pdf));
    await allowed(
      uploadBytes(su('athletes/su/transfers/t1/cbhgPaymentVoucher'), small, pdf),
    );
    // A pending athlete cannot request a transfer.
    await scoped(
      uploadBytes(sp('athletes/sp/transfers/t1/cbhgPaymentVoucher'), small, pdf),
    );
  });

  await t.test('type and size limits', async () => {
    const path = su('athletes/su/documents/personalDocument');
    await denied(uploadBytes(path, small, { contentType: 'text/html' }));
    await denied(uploadBytes(path, new Uint8Array(5 * 1024 * 1024), pdf));
    await allowed(uploadBytes(path, new Uint8Array(1024), png));
    await denied(uploadBytes(su('usersAvatar/su'), small, pdf));
    await allowed(uploadBytes(su('usersAvatar/su'), small, png));
    await denied(uploadBytes(su('usersAvatar/sp'), small, png));
  });

  await t.test('private files are never read or deleted by clients', async () => {
    for (const client of [su, sca, sfa, sroot]) {
      await denied(getBytes(client('athletes/su/documents/noc')));
      await denied(getDownloadURL(client('athletes/su/documents/noc')));
    }
    await denied(deleteObject(su('athletes/su/documents/noc')));
    await denied(deleteObject(sroot('athletes/su/documents/noc')));
  });

  await t.test('organizations write only their own files', async () => {
    await allowed(uploadBytes(sca('teams/sa/private/teamDocument'), small, pdf));
    await allowed(uploadBytes(sroot('teams/sa/private/teamDocument'), small, pdf));
    await scoped(uploadBytes(scb('teams/sa/private/teamDocument'), small, pdf));
    await scoped(uploadBytes(sfa('teams/sa/private/teamDocument'), small, pdf));
    await scoped(uploadBytes(soff('teams/sa/private/teamDocument'), small, pdf));
    await denied(uploadBytes(sca('teams/sa/private/other'), small, pdf));
    await denied(uploadBytes(sroot('teams/sa/old-file.pdf'), small, pdf));

    await allowed(uploadBytes(sca('teams/sa/logo'), small, png));
    await denied(uploadBytes(sca('teams/sa/logo'), small, pdf));
    await allowed(getDownloadURL(su('teams/sa/logo')));
    await denied(getDownloadURL(anon('teams/sa/logo')));

    await allowed(
      uploadBytes(sfa('federations/sf/private/federationDocument'), small, pdf),
    );
    await scoped(
      uploadBytes(sfb('federations/sf/private/federationDocument'), small, pdf),
    );
    await scoped(
      uploadBytes(sca('federations/sf/private/federationDocument'), small, pdf),
    );

    await allowed(uploadBytes(sca('technicalComittee/sa/m1'), small, pdf));
    await scoped(uploadBytes(scb('technicalComittee/sa/m1'), small, pdf));
    await allowed(uploadBytes(sroot('technicalOfficers/o1'), small, pdf));
    await scoped(uploadBytes(sca('technicalOfficers/o1'), small, pdf));
  });
});
