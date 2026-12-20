import { type DocumentData, getFirestore } from 'firebase-admin/firestore';
import { type Actor, actor, id, requireAccess, select } from './access';

async function organizations(collection: 'teams' | 'federations') {
  const fields = [
    'name',
    'initials',
    'logo',
    'federationId',
    'uf',
    'presidentName',
    'coachName',
    'description',
    'url',
    'email',
    'beginningOfTerm',
    'endOfTerm',
  ];
  const rows = await getFirestore()
    .collection(collection)
    .select(...fields)
    .get();
  return new Map<string, DocumentData>(
    rows.docs.map(d => [d.id, { ...select(d.data(), fields), id: d.id }]),
  );
}

export async function directory(a: Actor, input: DocumentData) {
  const db = getFirestore();
  const action = input.action;
  const teams = await organizations('teams');
  if (action === 'athletes' || action === 'athlete') {
    const users = db.collection('users');
    const rows =
      action === 'athlete'
        ? [await users.doc(id(input.id)).get()]
        : (
            await users
              .where('role', '==', 'USER')
              .select(
                'role',
                'name',
                'relatedId',
                'status',
                'athleteProfile.gender',
              )
              .get()
          ).docs;
    const results = rows.flatMap(d => {
      const u = d.data();
      if (!u || u.role !== 'USER') return [];
      const team = teams.get(u.relatedId) ?? {};
      const full = d.id === a.uid || a.manages(u.relatedId, team.federationId);
      if (!full && u.status !== 'Ativo') return [];
      const related = select(team, ['name', 'federationId']);
      const privateDetails = action === 'athlete' && full;
      const profile = privateDetails
        ? u
        : {
            ...select(u, ['name', 'relatedId', 'status']),
            athleteProfile: select(u.athleteProfile ?? {}, ['gender']),
          };
      return [{ ...profile, id: d.id, related, privateDetails }];
    });
    if (action === 'athletes') return results;
    requireAccess(results.length);
    return results[0];
  }
  if (action === 'report') {
    requireAccess(!a.member);
    const rows = (
      await db.collection('users').where('role', '==', 'USER').get()
    ).docs;
    return rows.flatMap(d => {
      const u = d.data();
      const team = teams.get(u.relatedId) ?? {};
      if (!a.manages(u.relatedId, team.federationId)) return [];
      return [
        { ...u, id: d.id, related: select(team, ['name', 'federationId']) },
      ];
    });
  }
  if (action === 'approvals' || action === 'committee') {
    requireAccess(!a.member);
    const approvals = action === 'approvals';
    const rows = await db
      .collection(approvals ? 'userApproval' : 'technicalComittee')
      .get();
    return rows.docs.flatMap(d => {
      const r = d.data();
      const teamId = approvals ? r.teamId : r.relatedId;
      const team = teams.get(teamId);
      if (!a.manages(teamId, team?.federationId)) return [];
      const summary = approvals
        ? select(r, [
            'teamId',
            'name',
            'status',
            'gender',
            'teamApproved',
            'federationApproved',
            'cbhgApproved',
          ])
        : r;
      return [
        {
          ...summary,
          id: d.id,
          ...(approvals
            ? { team, registerDate: r.registerDate }
            : { related: team }),
        },
      ];
    });
  }
  const federations = await organizations('federations');
  const withFederation = (team: DocumentData) => ({
    ...team,
    federation: federations.get(team.federationId),
  });
  if (action === 'teams') return Array.from(teams.values(), withFederation);
  if (action === 'federations') return Array.from(federations.values());
  const key = id(input.id);
  const isTeam = action === 'team';
  const summary = (isTeam ? teams : federations).get(key);
  requireAccess(summary);
  const full = a.admin || (isTeam ? a.club(key) : a.federation(key));
  const detail = full
    ? (
        await db
          .collection(isTeam ? 'teams' : 'federations')
          .doc(key)
          .get()
      ).data()
    : summary;
  return isTeam
    ? { ...detail, ...withFederation(summary), users: [] }
    : {
        ...detail,
        id: key,
        teamsList: [...teams.values()].filter(t => t.federationId === key),
      };
}

export async function syncOrganization(uid: string, input: DocumentData) {
  const db = getFirestore();
  const key = id(input.id);
  const team = input.type === 'teams';
  const collection = team ? 'teams' : 'federations';
  await db.runTransaction(async tx => {
    const a = await actor(uid, tx);
    requireAccess(a.admin || (team ? a.club(key) : a.federation(key)));
    const ref = db.collection('public').doc(collection);
    const org = (await tx.get(db.collection(collection).doc(key))).data();
    requireAccess(org);
    const list = (await tx.get(ref)).get('list') as DocumentData[];
    const entry = {
      id: key,
      ...select(org, team ? ['name', 'federationId'] : ['name']),
      logoUrl: typeof org.logo === 'string' ? org.logo : '',
    };
    tx.update(ref, { list: [...list.filter(item => item.id !== key), entry] });
  });
}

export async function transfers(a: Actor, input: DocumentData) {
  const db = getFirestore();
  const action = input.action;
  const feed = action === 'feed';
  const ref = db.collection('transfers');
  if (action === 'transfers') requireAccess(!a.member);
  const docs =
    action === 'transfer'
      ? [await ref.doc(id(input.id)).get()]
      : (
          await (feed
            ? ref.orderBy('updatedAt', 'desc').limit(20)
            : action === 'myTransfer'
              ? ref.where('userId', '==', a.uid)
              : ref
          ).get()
        ).docs;
  const rows = docs.flatMap(d => {
    const t = d.data();
    if (!t || (action === 'myTransfer' && t.status === 'Ativo')) return [];
    if (
      !feed &&
      t.userId !== a.uid &&
      !a.manages(t.currentTeamId, t.currentFederationId) &&
      !a.manages(t.destinationTeamId, t.destinationFederationId)
    )
      return [];
    return [{ data: t, key: d.id }];
  });
  if (action === 'transfer') requireAccess(rows.length);
  if (!rows.length) return action === 'myTransfer' ? null : [];
  const [teams, feds] = await Promise.all([
    organizations('teams'),
    organizations('federations'),
  ]);
  const users = await db.getAll(
    ...[...new Set(rows.map(r => id(r.data.userId)))].map(key =>
      db.collection('users').doc(key),
    ),
    { fieldMask: ['name'] },
  );
  const names = new Map(
    users.map(d => [d.id, select(d.data() ?? {}, ['name'])]),
  );
  const org = (key: string) => select(teams.get(key) ?? {}, ['name', 'logo']);
  const results = rows.map(({ data: t, key }) => {
    const base = {
      id: key,
      user: names.get(t.userId),
      currentTeam: org(t.currentTeamId),
      destinationTeam: org(t.destinationTeamId),
    };
    const summary = select(t, [
      'status',
      'currentTeamStatus',
      'destinationTeamStatus',
      'currentFederationStatus',
      'destinationFederationStatus',
      'cbhgStatus',
      'transferData',
    ]);
    if (feed) return { ...summary, ...base };
    const fields =
      action === 'transfers'
        ? {
            ...summary,
            ...select(t, [
              'currentTeamId',
              'destinationTeamId',
              'currentFederationId',
              'destinationFederationId',
            ]),
          }
        : t;
    return {
      ...fields,
      ...base,
      currentFederation: feds.get(t.currentFederationId),
      destinationFederation: feds.get(t.destinationFederationId),
    };
  });
  return action === 'transfer' || action === 'myTransfer'
    ? results[0]
    : results;
}
