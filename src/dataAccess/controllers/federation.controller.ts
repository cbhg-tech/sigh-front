import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../../app/FirebaseConfig';
import type { IFederation } from '../../types/Federation';
import type { IPublicData } from '../../types/PublicData';
import type { ITeam } from '../../types/Team';
import { UploadFile, UploadPrivateFile } from '../../utils/uploadFile';
import { sigh } from '../sigh';
import { defined } from './team.controller';

export interface ICreateFed
  extends Omit<
    IFederation,
    | 'id'
    | 'logo'
    | 'electionMinutes'
    | 'presidentDocument'
    | 'federationDocument'
    | 'updatedAt'
    | 'createdAt'
  > {
  logo: File;
  presidentDocument: File;
  federationDocument: File;
  electionMinutes: File;
}

export interface IUpdateFed
  extends Omit<
    IFederation,
    | 'logo'
    | 'electionMinutes'
    | 'presidentDocument'
    | 'federationDocument'
    | 'updatedAt'
    | 'createdAt'
  > {
  logo: File | string;
  presidentDocument: File | string;
  federationDocument: File | string;
  electionMinutes: File | string;
}

export class FederationController {
  public async list() {
    return sigh<IFederation[]>('federations');
  }

  public async getOne(id: string) {
    return sigh<IFederation & { teamsList: ITeam[] }>('federation', { id });
  }

  public async create(data: ICreateFed) {
    const {
      name,
      email,
      beginningOfTerm,
      endOfTerm,
      initials,
      presidentName,
      uf,
      logo: logoFile,
      electionMinutes: electionMinutesFile,
      presidentDocument: presidentDocumentFile,
      federationDocument: federationDocumentFile,
    } = data;

    const { id } = await addDoc(collection(db, 'federations'), {
      name,
      email,
      beginningOfTerm,
      endOfTerm,
      initials,
      presidentName,
      uf,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await updateDoc(doc(db, 'public', 'federations'), {
      list: arrayUnion({
        id,
        name,
      }),
    });

    const logo = await UploadFile(`federations/${id}/logo`, logoFile);
    const electionMinutes = await UploadPrivateFile(
      `federations/${id}/private/electionMinutes`,
      electionMinutesFile,
    );
    const presidentDocument = await UploadPrivateFile(
      `federations/${id}/private/presidentDocument`,
      presidentDocumentFile,
    );
    const federationDocument = await UploadPrivateFile(
      `federations/${id}/private/federationDocument`,
      federationDocumentFile,
    );

    await updateDoc(doc(db, 'federations', id), {
      logo,
      electionMinutes,
      presidentDocument,
      federationDocument,
    });
  }

  public async update(data: IUpdateFed) {
    const {
      id,
      logo: logoFile,
      electionMinutes: electionMinutesFile,
      presidentDocument: presidentDocumentFile,
      federationDocument: federationDocumentFile,
    } = data;

    const logo =
      typeof logoFile !== 'string'
        ? await UploadFile(`federations/${id}/logo`, logoFile!)
        : logoFile;
    const electionMinutes =
      typeof electionMinutesFile !== 'string'
        ? await UploadPrivateFile(
            `federations/${id}/private/electionMinutes`,
            electionMinutesFile!,
          )
        : electionMinutesFile;
    const presidentDocument =
      typeof presidentDocumentFile !== 'string'
        ? await UploadPrivateFile(
            `federations/${id}/private/presidentDocument`,
            presidentDocumentFile!,
          )
        : presidentDocumentFile;
    const federationDocument =
      typeof federationDocumentFile !== 'string'
        ? await UploadPrivateFile(
            `federations/${id}/private/federationDocument`,
            federationDocumentFile!,
          )
        : federationDocumentFile;

    await updateDoc(
      doc(db, 'federations', id),
      defined({
        name: data.name,
        email: data.email,
        initials: data.initials,
        uf: data.uf,
        presidentName: data.presidentName,
        beginningOfTerm: data.beginningOfTerm,
        endOfTerm: data.endOfTerm,
        logo,
        electionMinutes,
        presidentDocument,
        federationDocument,
        updatedAt: new Date(),
      }),
    );

    await sigh('syncOrganization', { type: 'federations', id });
  }

  public async delete(id: string) {
    await deleteDoc(doc(db, 'federations', id));

    const res = await getDoc(doc(db, 'public', 'federations'));

    const obj = { ...res.data() } as IPublicData;

    const federation = obj.list.find(f => f.id === id);

    await updateDoc(doc(db, 'public', 'federations'), {
      list: arrayRemove({
        ...federation,
      }),
    });
  }
}
