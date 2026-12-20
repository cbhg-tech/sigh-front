import {
  type DocumentData,
  FieldValue,
  getFirestore,
  Timestamp,
} from 'firebase-admin/firestore';
import { actor, id, requireAccess, text } from './access';

const active = 'Ativo',
  pending = 'Pendente',
  rejected = 'Rejeitado';
const now = FieldValue.serverTimestamp;
export async function reviewAthlete(uid: string, input: DocumentData) {
  const db = getFirestore();
  const key = id(input.id);
  const approved = input.approved;
  requireAccess(typeof approved === 'boolean');
  const note = approved && !input.note ? '' : text(input.note, 4000);
  await db.runTransaction(async tx => {
    const a = await actor(uid, tx);
    const profile = await tx.get(db.collection('users').doc(key));
    const approval = await tx.get(db.collection('userApproval').doc(key));
    const r = approval.data();
    requireAccess(
      r?.status === pending &&
        profile.get('role') === 'USER' &&
        profile.get('relatedId') === r.teamId &&
        [pending, rejected].includes(profile.get('status')),
    );
    const team = await tx.get(db.collection('teams').doc(id(r.teamId)));
    const step = !r.teamApproved
      ? 'teamApproved'
      : !r.federationApproved
        ? 'federationApproved'
        : 'cbhgApproved';
    requireAccess(
      team.exists &&
        !r.cbhgApproved &&
        (step === 'teamApproved'
          ? a.club(team.id)
          : step === 'federationApproved'
            ? a.federation(team.get('federationId'))
            : a.admin),
    );
    const status = !approved ? rejected : a.admin ? active : pending;
    const flags = approved
      ? { [step]: true }
      : { teamApproved: false, federationApproved: false, cbhgApproved: false };
    tx.update(approval.ref, {
      ...flags,
      status,
      updatedAt: now(),
      log: FieldValue.arrayUnion({
        note,
        status: approved ? active : rejected,
        author: a.role,
        createdAt: Timestamp.now(),
      }),
    });
    tx.update(profile.ref, { status, updatedAt: now() });
    if (status === active) {
      tx.update(team.ref, { usersList: FieldValue.arrayUnion(key) });
      tx.update(db.doc('public/totalizer'), {
        athletes: FieldValue.increment(1),
      });
    }
  });
}

function receipt(value: unknown, uid: string, key: string, name: string) {
  const url = text(value, 2048);
  const file = new URL(url);
  requireAccess(
    file.origin === 'https://firebasestorage.googleapis.com' &&
      decodeURIComponent(file.pathname) ===
        '/v0/b/sigh-f656a.appspot.com/o/athletes/' +
          uid +
          '/transfers/' +
          key +
          '/' +
          name,
  );
  return url;
}

const steps = [
  'currentTeam',
  'destinationTeam',
  'currentFederation',
  'destinationFederation',
  'cbhg',
];
const labels = [
  'clube de origem',
  'clube de destino',
  'Federação de origem',
  'Federação de destino',
  'Confederação',
];
export async function requestTransfer(uid: string, input: DocumentData) {
  const db = getFirestore();
  const key = id(input.id);
  const destinationTeamId = id(input.destinationTeamId);
  const transferData = text(input.transferData, 10);
  requireAccess(/^\d{4}-\d{2}-\d{2}$/.test(transferData));
  await db.runTransaction(async tx => {
    const a = await actor(uid, tx);
    requireAccess(a.member && a.org !== destinationTeamId);
    const user = db.collection('users').doc(uid);
    const config = await tx.get(db.doc('public/configs'));
    requireAccess(
      config.get('transferPeriodBegin')?.toMillis() <= Date.now() &&
        config.get('transferPeriodEnd')?.toMillis() >= Date.now(),
    );
    const existing = await tx.get(db.collection('transfers').doc(key));
    if (existing.exists)
      requireAccess(
        existing.get('userId') === uid && existing.get('status') !== active,
      );
    else
      requireAccess(
        !(await tx.get(user)).get('transfering') &&
          (
            await tx.get(db.collection('transfers').where('userId', '==', uid))
          ).docs.every(d => d.get('status') === active),
      );
    const from = await tx.get(db.collection('teams').doc(a.org));
    const to = await tx.get(db.collection('teams').doc(destinationTeamId));
    const documents: DocumentData = {};
    for (const field of ['cbhgPaymentVoucher', 'federationPaymentVoucher']) {
      const value = input.documents?.[field];
      if (!value && field === 'federationPaymentVoucher') continue;
      documents[field] =
        existing.exists && value && existing.get('documents.' + field) === value
          ? value
          : receipt(value, uid, key, field);
    }
    const data = {
      userId: uid,
      currentTeamId: a.org,
      destinationTeamId,
      currentFederationId: id(from.get('federationId')),
      destinationFederationId: id(to.get('federationId')),
      transferData,
      documents,
      obs: input.obs ? text(input.obs, 4000) : '',
      updatedAt: now(),
      status: pending,
      ...Object.fromEntries(steps.map(step => [step + 'Status', pending])),
    };
    if (existing.exists) tx.update(existing.ref, data);
    else {
      tx.create(existing.ref, { ...data, createdAt: now(), log: [] });
      tx.update(db.doc('public/totalizer'), {
        transfers: FieldValue.increment(1),
      });
    }
    tx.update(user, { transfering: true });
  });
}

export async function reviewTransfer(uid: string, input: DocumentData) {
  const db = getFirestore();
  const approved = input.approved;
  requireAccess(typeof approved === 'boolean');
  const obs = text(input.obs, 4000);
  await db.runTransaction(async tx => {
    const a = await actor(uid, tx);
    const transfer = await tx.get(db.collection('transfers').doc(id(input.id)));
    const t = transfer.data();
    requireAccess(t?.status === pending);
    const i = steps.findIndex(s => t[s + 'Status'] !== active);
    requireAccess(i >= 0);
    const step = steps[i];
    const org = t[step + 'Id'];
    requireAccess(i < 2 ? a.club(org) : i < 4 ? a.federation(org) : a.admin);
    const from = await tx.get(db.collection('teams').doc(id(t.currentTeamId)));
    const to = await tx.get(
      db.collection('teams').doc(id(t.destinationTeamId)),
    );
    const athlete = await tx.get(db.collection('users').doc(id(t.userId)));
    requireAccess(
      athlete.get('role') === 'USER' &&
        athlete.get('status') === active &&
        athlete.get('relatedId') === from.id &&
        athlete.get('transfering') === true &&
        from.id !== to.id &&
        from.get('federationId') === t.currentFederationId &&
        to.get('federationId') === t.destinationFederationId,
    );
    const status = approved ? active : rejected;
    const change: DocumentData = {
      [step + 'Status']: status,
      updatedAt: now(),
      log: FieldValue.arrayUnion({
        obs,
        role: labels[i],
        status,
        createdAt: Timestamp.now(),
      }),
    };
    if (i === 2 && t.currentFederationId === t.destinationFederationId)
      change.destinationFederationStatus = status;
    if (!approved || a.admin) change.status = status;
    if (approved && a.admin) {
      tx.update(athlete.ref, {
        relatedId: to.id,
        relatedName: to.get('name'),
        transfering: false,
        updatedAt: now(),
      });
      tx.update(from.ref, { usersList: FieldValue.arrayRemove(athlete.id) });
      tx.update(to.ref, { usersList: FieldValue.arrayUnion(athlete.id) });
    }
    tx.update(transfer.ref, change);
  });
}

// A rejected athlete who edits the profile sends it back for review from the first step.
export async function reopenApproval(uid: string) {
  const db = getFirestore();
  await db.runTransaction(async tx => {
    const ref = db.collection('userApproval').doc(id(uid));
    const r = (await tx.get(ref)).data();
    const profile = await tx.get(db.collection('users').doc(uid));
    requireAccess(
      r?.status === rejected &&
        profile.get('role') === 'USER' &&
        profile.get('status') === rejected,
    );
    tx.update(ref, {
      status: pending,
      teamApproved: false,
      federationApproved: false,
      cbhgApproved: false,
      updatedAt: now(),
    });
  });
}
