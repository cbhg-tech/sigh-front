import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';
import { actor } from './access';
import { createManager, register } from './accounts';
import { privateFile } from './files';
import { directory, syncOrganization, transfers } from './views';
import {
  reopenApproval,
  requestTransfer,
  reviewAthlete,
  reviewTransfer,
} from './workflows';

initializeApp();

export const createUser = onRequest({ cors: true }, async (req, res) => {
  if (req.method !== 'POST') {
    res.sendStatus(405);
    return;
  }
  const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
  const caller = token
    ? await getAuth()
        .verifyIdToken(token, true)
        .catch(() => null)
    : null;
  if (!caller) {
    res.sendStatus(401);
    return;
  }
  try {
    await createManager(caller.uid, req.body);
    res.sendStatus(204);
  } catch (error) {
    res.sendStatus(error instanceof HttpsError ? 403 : 400);
  }
});

export const sighData = onCall(async req => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Entre na sua conta.');
  const { uid, token } = req.auth;
  const input = req.data;
  switch (input?.action) {
    case 'file':
      return privateFile(await actor(uid), input);
    case 'register':
      await register(uid, token.email, input);
      break;
    case 'syncOrganization':
      await syncOrganization(uid, input);
      break;
    case 'reviewAthlete':
      await reviewAthlete(uid, input);
      break;
    case 'reopenApproval':
      await reopenApproval(uid);
      break;
    case 'requestTransfer':
      await requestTransfer(uid, input);
      break;
    case 'reviewTransfer':
      await reviewTransfer(uid, input);
      break;
    case 'athlete':
    case 'athletes':
    case 'teams':
    case 'team':
    case 'federations':
    case 'federation':
    case 'committee':
    case 'approvals':
    case 'report':
      return plain(await directory(await actor(uid), input));
    case 'transfer':
    case 'transfers':
    case 'myTransfer':
    case 'feed':
      return plain(await transfers(await actor(uid), input));
    default:
      throw new HttpsError('invalid-argument', 'Ação inválida.');
  }
  return null;
});

// The web client reads Firestore dates as { seconds, nanoseconds }.
function plain(value: unknown): unknown {
  if (value instanceof Timestamp)
    return { seconds: value.seconds, nanoseconds: value.nanoseconds };
  if (Array.isArray(value)) return value.map(plain);
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, plain(v)]),
    );
  return value;
}
