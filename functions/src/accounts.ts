import { randomInt } from 'node:crypto';
import { getAuth } from 'firebase-admin/auth';
import {
  type DocumentData,
  FieldValue,
  getFirestore,
} from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { actor, id, requireAccess, text } from './access';

export async function createManager(uid: string, input: DocumentData) {
  requireAccess((await actor(uid)).admin);
  const role = text(input.role);
  requireAccess(['ADMIN', 'ADMINCLUBE', 'ADMINFEDERACAO'].includes(role));
  const db = getFirestore();
  const relatedType =
    role === 'ADMIN'
      ? 'cofederation'
      : role === 'ADMINCLUBE'
        ? 'team'
        : 'federation';
  const relatedId =
    role === 'ADMIN' ? 'CBHG - Administração' : id(input.relatedId);
  const relatedName =
    role === 'ADMIN'
      ? relatedId
      : text(
          (
            await db
              .collection(relatedType === 'team' ? 'teams' : 'federations')
              .doc(relatedId)
              .get()
          ).get('name'),
        );
  const name = text(input.name);
  const email = text(input.email, 320);
  requireAccess(typeof input.password === 'string');
  const user = await getAuth().createUser({ email, password: input.password });
  try {
    await db.collection('users').doc(user.uid).create({
      name,
      email,
      role,
      relatedId,
      relatedType,
      relatedName,
      status: 'Ativo',
      document: '',
      transfering: false,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  } catch (error) {
    await getAuth().deleteUser(user.uid);
    throw error;
  }
}

// The browser has already created its Firebase Auth account. No client role,
// approval flag or organization name is accepted during self-registration.
export async function register(
  uid: string,
  email: unknown,
  input: DocumentData,
) {
  const db = getFirestore();
  const user = db.collection('users').doc(id(uid));
  const name = text(input.name);
  const relatedId = id(input.relatedId);
  const document = text(input.document, 14);
  const birthDate = text(input.birthDate, 10);
  requireAccess(/^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(document));
  requireAccess(/^\d{4}-\d{2}-\d{2}$/.test(birthDate));
  const now = FieldValue.serverTimestamp();
  await db.runTransaction(async tx => {
    const team = await tx.get(db.collection('teams').doc(relatedId));
    requireAccess(team.exists && !(await tx.get(user)).exists);
    for (const collection of ['users', 'technicalComittee']) {
      const matches = await tx.get(
        db
          .collection(collection)
          .where('document', 'in', [document, document.replace(/\D/g, '')])
          .limit(1),
      );
      if (!matches.empty)
        throw new HttpsError(
          'already-exists',
          'Seu documento já está vinculado a algum time',
        );
    }
    const base = { name, status: 'Pendente', createdAt: now, updatedAt: now };
    tx.create(user, {
      ...base,
      email: text(email, 320),
      role: 'USER',
      relatedType: 'team',
      relatedId,
      relatedName: team.get('name'),
      document,
      transfering: false,
      athleteProfile: {
        birthDate,
        registerNumber: String(new Date().getFullYear()) + randomInt(1000000),
      },
    });
    tx.create(db.collection('userApproval').doc(uid), {
      ...base,
      teamId: relatedId,
      registerDate: now,
      log: [],
      teamApproved: false,
      federationApproved: false,
      cbhgApproved: false,
    });
  });
}
