import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

// Only expose read operations. Importing a Firestore writer breaks this test.
const modules = new Map([
  [
    'firebase/auth',
    `
    export async function signInWithEmailAndPassword(auth, email, password) {
      if (password !== 'test-only') throw new Error('Invalid credentials');
      auth.uid = email;
      return { user: { uid: email } };
    }
    export async function signOut(auth) { auth.uid = null; }
  `,
  ],
  [
    'firebase/firestore',
    `
    export function doc(db, collection, uid) {
      if (collection !== 'users') throw new Error('Unexpected collection');
      return db[uid];
    }
    export async function getDoc(profile) {
      return { exists: () => !!profile, data: () => profile };
    }
  `,
  ],
  [
    '../../app/FirebaseConfig',
    `
    export const auth = {};
    export const db = {
      'active@example.test': {status: 'Ativo'},
      'inactive@example.test': {status: 'Inativo'},
    };
  `,
  ],
  ['../../enums/Status', "export const Status = { INACTIVE: 'Inativo' };"],
]);

const hooks = registerHooks({
  resolve(specifier, context, next) {
    const source = modules.get(specifier);
    if (!source) return next(specifier, context);
    return {
      shortCircuit: true,
      url: `data:text/javascript,${encodeURIComponent(source)}`,
    };
  },
});

const { AuthController } = await import(
  '../src/dataAccess/controllers/auth.controller.ts'
);
const { auth } = await import('../../app/FirebaseConfig');
hooks.deregister();

test('login succeeds with read-only access to the user profile', async () => {
  const email = 'active@example.test';
  await new AuthController().authenticate({ email, password: 'test-only' });
  assert.equal(auth.uid, email);
});

test('inactive and missing profiles end the session', async () => {
  for (const [email, error] of [
    ['inactive@example.test', /Usuário inativo/],
    ['missing@example.test', /Usuário não encontrado/],
  ] as const) {
    await assert.rejects(
      new AuthController().authenticate({ email, password: 'test-only' }),
      error,
    );
    assert.equal(auth.uid, null);
  }
});
