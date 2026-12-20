import { type DocumentData, getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { HttpsError } from 'firebase-functions/v2/https';
import { type Actor, id, inside, requireAccess, storagePath } from './access';

const fields: Record<string, string[]> = {
  athlete: ['personalDocument', 'medicalCertificate', 'commitmentTerm', 'noc'],
  transfer: ['cbhgPaymentVoucher', 'federationPaymentVoucher'],
  team: ['electionMinutes', 'presidentDocument', 'teamDocument'],
  federation: ['electionMinutes', 'presidentDocument', 'federationDocument'],
  committee: ['documentFile'],
  officer: ['documentFile'],
};

// Private files are never read by clients. This checks the caller against the
// record that owns the file, then returns the bytes.
export async function privateFile(a: Actor, input: DocumentData) {
  const { kind, field } = input;
  if (!fields[kind]?.includes(field))
    throw new HttpsError('invalid-argument', 'Arquivo inválido.');
  const key = id(input.id);
  const db = getFirestore();
  const get = async (collection: string, docId: unknown) =>
    (await db.collection(collection).doc(id(docId)).get()).data();
  const teamFederation = async (team: unknown) =>
    (await get('teams', team))?.federationId;

  let value: unknown;
  let folder: string;
  switch (kind) {
    case 'athlete': {
      const user = await get('users', key);
      requireAccess(user?.role === 'USER');
      requireAccess(
        key === a.uid ||
          a.manages(user.relatedId, await teamFederation(user.relatedId)),
      );
      value = user.athleteProfile?.documents?.[field];
      folder = `athletes/${key}/documents`;
      break;
    }
    case 'transfer': {
      const t = await get('transfers', key);
      requireAccess(
        t &&
          (t.userId === a.uid ||
            a.manages(t.currentTeamId, t.currentFederationId) ||
            a.manages(t.destinationTeamId, t.destinationFederationId)),
      );
      value = t.documents?.[field];
      folder = `athletes/${t.userId}/transfers/${key}`;
      break;
    }
    case 'team': {
      const team = await get('teams', key);
      requireAccess(team && a.manages(key, team.federationId));
      value = team[field];
      folder = `teams/${key}`;
      break;
    }
    case 'federation': {
      requireAccess(a.admin || a.federation(key));
      value = (await get('federations', key))?.[field];
      folder = `federations/${key}`;
      break;
    }
    case 'committee': {
      const member = await get('technicalComittee', key);
      requireAccess(
        member &&
          a.manages(member.relatedId, await teamFederation(member.relatedId)),
      );
      value = member.documentFile;
      folder = `technicalComittee/${member.relatedId}`;
      break;
    }
    default: {
      requireAccess(a.admin);
      value = (await get('technicalOfficers', key))?.documentFile;
      folder = 'technicalOfficers';
    }
  }

  if (!value) throw new HttpsError('not-found', 'Arquivo não encontrado.');
  const path = storagePath(value);
  // A record may only point at files inside its own folder.
  requireAccess(inside(path, folder));
  const file = getStorage().bucket().file(path);
  const [exists] = await file.exists();
  if (!exists) throw new HttpsError('not-found', 'Arquivo não encontrado.');
  const [[metadata], [data]] = await Promise.all([
    file.getMetadata(),
    file.download(),
  ]);
  return {
    name: path.split('/').pop(),
    contentType: metadata.contentType || 'application/octet-stream',
    data: data.toString('base64'),
  };
}
