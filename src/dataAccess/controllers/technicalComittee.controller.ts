import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../../app/FirebaseConfig';
import type { ITeam } from '../../types/Team';
import type { ITechnicialCommittee } from '../../types/TechnicialCommittee';
import { UploadFile } from '../../utils/uploadFile';
import { sigh } from '../sigh';

export interface ICreateTechnicalComittee
  extends Omit<
    ITechnicialCommittee,
    'createdAt' | 'updatedAt' | 'documentFile' | 'id' | 'related'
  > {
  documentFile: File;
}

export interface IUpdateTechnicalComittee
  extends Omit<
    ITechnicialCommittee,
    'createdAt' | 'updatedAt' | 'documentFile' | 'related'
  > {
  documentFile: File | string;
}

export class TechnicalComitteeController {
  public async create(data: ICreateTechnicalComittee) {
    const { documentFile, relatedId } = data;

    // @ts-expect-error
    delete data.documentFile;

    const res = await addDoc(collection(db, 'technicalComittee'), {
      ...data,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const documentUrl = await UploadFile(
      `technicalComittee/${relatedId}`,
      documentFile,
    );

    await updateDoc(doc(db, 'technicalComittee', res.id), {
      documentFile: documentUrl,
    });
  }

  public async list() {
    return sigh<Array<ITechnicialCommittee & { related: ITeam }>>('committee');
  }

  public async getOne(id: string) {
    const res = await getDoc(doc(db, 'technicalComittee', id));

    return {
      id: res.id,
      ...res.data(),
    } as ITechnicialCommittee;
  }

  public async update(data: IUpdateTechnicalComittee) {
    const { id, documentFile, relatedId } = data;

    const documentUrl =
      typeof documentFile !== 'string'
        ? await UploadFile(`technicalComittee/${relatedId}`, documentFile)
        : documentFile;

    await updateDoc(doc(db, 'technicalComittee', id!), {
      ...data,
      documentUrl,
      updatedAt: new Date(),
    });
  }

  public async delete(id: string) {
    await deleteDoc(doc(db, 'technicalComittee', id));
  }
}
