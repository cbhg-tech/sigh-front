import {
  type DocumentData,
  getFirestore,
  type Transaction,
} from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';

export function requireAccess(ok: unknown): asserts ok {
  if (!ok) throw new HttpsError('permission-denied', 'Acesso negado.');
}

export function text(value: unknown, max = 200) {
  if (typeof value !== 'string' || !value.trim() || value.length > max)
    throw new HttpsError('invalid-argument', 'Dados inválidos.');
  return value.trim();
}

export function id(value: unknown) {
  const key = text(value);
  if (key.includes('/') || key === '.' || key === '..')
    throw new HttpsError('invalid-argument', 'ID inválido.');
  return key;
}

export async function actor(uid: string, tx?: Transaction) {
  const ref = getFirestore().collection('users').doc(id(uid));
  const user = (await (tx ? tx.get(ref) : ref.get())).data();
  requireAccess(user?.status === 'Ativo');
  const role = user.role;
  const org = user.relatedId;
  requireAccess(
    ['ADMIN', 'USER', 'ADMINCLUBE', 'ADMINFEDERACAO'].includes(role),
  );
  if (role !== 'ADMIN') id(org);
  return {
    uid,
    role,
    org,
    admin: role === 'ADMIN',
    member: role === 'USER',
    club: (key: string) => role === 'ADMINCLUBE' && key === org,
    federation: (key: string) => role === 'ADMINFEDERACAO' && key === org,
    manages: (teamId: string, federationId: string) =>
      role === 'ADMIN' ||
      (role === 'ADMINCLUBE' && teamId === org) ||
      (role === 'ADMINFEDERACAO' && federationId === org),
  };
}
export type Actor = Awaited<ReturnType<typeof actor>>;

// Only scalar fields explicitly selected for the directory may cross this boundary.
export function select(data: DocumentData, keys: string[]) {
  const result: DocumentData = {};
  for (const key of keys) {
    const value = data[key];
    if (
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean'
    )
      result[key] = value;
  }
  return result;
}
