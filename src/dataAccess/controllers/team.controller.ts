import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../../app/FirebaseConfig';
import type { IPublicData } from '../../types/PublicData';
import type { ITeam } from '../../types/Team';
import { UploadFile, UploadPrivateFile } from '../../utils/uploadFile';
import { sigh } from '../sigh';

export function defined<T extends object>(data: T) {
  return Object.fromEntries(
    Object.entries(data).filter(([, value]) => value !== undefined),
  );
}

export interface ICreateTeam
  extends Omit<
    ITeam,
    | 'id'
    | 'logo'
    | 'federation'
    | 'electionMinutes'
    | 'presidentDocument'
    | 'teamDocument'
    | 'users'
    | 'usersList'
    | 'createdAt'
    | 'updatedAt'
  > {
  logo: File;
  presidentDocument: File;
  teamDocument: File;
  electionMinutes: File;
}

export interface IPutTeam
  extends Omit<
    ITeam,
    | 'logo'
    | 'federation'
    | 'electionMinutes'
    | 'presidentDocument'
    | 'teamDocument'
    | 'users'
    | 'usersList'
    | 'createdAt'
    | 'updatedAt'
  > {
  logo: File | string;
  presidentDocument: File | string;
  teamDocument: File | string;
  electionMinutes: File | string;
}

export class TeamController {
  public async list() {
    return sigh<ITeam[]>('teams');
  }

  public async getOne(id: string) {
    return sigh<ITeam>('team', { id });
  }

  public async create(data: ICreateTeam) {
    const {
      name,
      email,
      beginningOfTerm,
      endOfTerm,
      initials,
      presidentName,
      coachName,
      description,
      federationId,
      url,
      logo: logoFile,
      electionMinutes: electionMinutesFile,
      presidentDocument: presidentDocumentFile,
      teamDocument: teamDocumentFile,
    } = data;

    const { id } = await addDoc(collection(db, 'teams'), {
      name,
      email,
      beginningOfTerm,
      endOfTerm,
      initials,
      presidentName,
      coachName,
      description,
      federationId,
      url,
      usersList: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await updateDoc(doc(db, 'federations', federationId), {
      teams: arrayUnion(id),
    });

    const logo = await UploadFile(`teams/${id}/logo`, logoFile);
    const electionMinutes = await UploadPrivateFile(
      `teams/${id}/private/electionMinutes`,
      electionMinutesFile,
    );
    const presidentDocument = await UploadPrivateFile(
      `teams/${id}/private/presidentDocument`,
      presidentDocumentFile,
    );
    const teamDocument = await UploadPrivateFile(
      `teams/${id}/private/teamDocument`,
      teamDocumentFile,
    );

    await updateDoc(doc(db, 'teams', id), {
      logo,
      electionMinutes,
      presidentDocument,
      teamDocument,
    });

    await updateDoc(doc(db, 'public', 'teams'), {
      list: arrayUnion({
        id,
        name,
        federationId,
        logoUrl: logo,
      }),
    });

    await updateDoc(doc(db, 'public', 'totalizer'), {
      teams: increment(1),
    });
  }

  public async update(data: IPutTeam) {
    const {
      id,
      logo: logoFile,
      electionMinutes: electionMinutesFile,
      presidentDocument: presidentDocumentFile,
      teamDocument: teamDocumentFile,
    } = data;

    const logo =
      typeof logoFile !== 'string'
        ? await UploadFile(`teams/${id}/logo`, logoFile!)
        : logoFile;
    const electionMinutes =
      typeof electionMinutesFile !== 'string'
        ? await UploadPrivateFile(
            `teams/${id}/private/electionMinutes`,
            electionMinutesFile!,
          )
        : electionMinutesFile;
    const presidentDocument =
      typeof presidentDocumentFile !== 'string'
        ? await UploadPrivateFile(
            `teams/${id}/private/presidentDocument`,
            presidentDocumentFile!,
          )
        : presidentDocumentFile;
    const teamDocument =
      typeof teamDocumentFile !== 'string'
        ? await UploadPrivateFile(
            `teams/${id}/private/teamDocument`,
            teamDocumentFile!,
          )
        : teamDocumentFile;

    const before = (await getDoc(doc(db, 'teams', id))).data() as ITeam;
    const changes = defined({
      name: data.name,
      email: data.email,
      initials: data.initials,
      coachName: data.coachName,
      presidentName: data.presidentName,
      beginningOfTerm: data.beginningOfTerm,
      endOfTerm: data.endOfTerm,
      url: data.url,
      description: data.description,
      logo,
      electionMinutes,
      presidentDocument,
      teamDocument,
      updatedAt: new Date(),
    });
    const moved =
      data.federationId && data.federationId !== before.federationId;

    // Only CBHG admins may move a club to another federation.
    await updateDoc(
      doc(db, 'teams', id),
      moved ? { ...changes, federationId: data.federationId } : changes,
    );

    if (moved) {
      await updateDoc(doc(db, 'federations', before.federationId), {
        teams: arrayRemove(id),
      });

      await updateDoc(doc(db, 'federations', data.federationId), {
        teams: arrayUnion(id),
      });
    }

    await sigh('syncOrganization', { type: 'teams', id });
  }

  public async delete(id: string) {
    await deleteDoc(doc(db, 'teams', id));

    const res = await getDoc(doc(db, 'public', 'teams'));

    const obj = { ...res.data() } as IPublicData;

    const team = obj.list.find(f => f.id === id);

    await updateDoc(doc(db, 'federations', team!.federationId!), {
      teams: arrayRemove(id),
    });

    await updateDoc(doc(db, 'public', 'teams'), {
      list: arrayRemove({
        ...team,
      }),
    });

    await updateDoc(doc(db, 'public', 'totalizer'), {
      teams: increment(-1),
    });
  }
}
