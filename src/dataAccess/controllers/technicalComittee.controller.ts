import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../../app/FirebaseConfig';
import type { ITeam } from '../../types/Team';
import type { ITechnicialCommittee } from '../../types/TechnicialCommittee';
import { UploadPrivateFile } from '../../utils/uploadFile';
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
    const { documentFile, ...member } = data;
    // The ID exists before the upload, so each member keeps a separate file.
    const ref = doc(collection(db, 'technicalComittee'));
    const path = await UploadPrivateFile(
      `technicalComittee/${member.relatedId}/${ref.id}`,
      documentFile,
    );

    await setDoc(ref, {
      ...member,
      documentFile: path,
      createdAt: new Date(),
      updatedAt: new Date(),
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

    const path =
      typeof documentFile !== 'string'
        ? await UploadPrivateFile(
            `technicalComittee/${relatedId}/${id}`,
            documentFile,
          )
        : documentFile;

    await updateDoc(doc(db, 'technicalComittee', id!), {
      ...data,
      documentFile: path,
      updatedAt: new Date(),
    });
  }

  public async delete(id: string) {
    await deleteDoc(doc(db, 'technicalComittee', id));
  }
}
