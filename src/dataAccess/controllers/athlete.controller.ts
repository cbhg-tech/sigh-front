import { createUserWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../../app/FirebaseConfig';
import type { IAthletesDocuments } from '../../pages/Athletes/Register/register.context';
import type { IAthlete } from '../../types/Athlete';
import type { ITeam } from '../../types/Team';
import type { IUser } from '../../types/User';
import type { IUserApproval } from '../../types/UserApproval';
import { UploadPrivateFile } from '../../utils/uploadFile';
import { sigh } from '../sigh';

export interface ICreateAthlete
  extends Omit<
    IUser,
    | 'id'
    | 'status'
    | 'role'
    | 'photo'
    | 'federation'
    | 'document'
    | 'createdAt'
    | 'updatedAt'
  > {
  password: string;
  birthDate: string;
  document: string;
}

export interface IUpdateAthlete extends Omit<IAthlete, 'registerNumber'> {
  name?: string;
  userId?: string;
  documentFiles?: IAthletesDocuments;
}

export class AthleteController {
  public async create(data: ICreateAthlete) {
    const { email, name, password, relatedId, birthDate, document } = data;

    const { user } = await createUserWithEmailAndPassword(
      auth,
      email,
      password,
    );

    try {
      await sigh('register', { name, document, relatedId, birthDate });
    } catch (error) {
      await user.delete().catch(() => undefined);
      throw error;
    }
  }

  public async list() {
    return sigh<IUser[]>('athletes');
  }

  // Full records only for athletes the caller manages.
  public async listAll() {
    return sigh<IUser[]>('report');
  }

  public async getOne(id: string) {
    return sigh<IUser & { related: ITeam; privateDetails: boolean }>(
      'athlete',
      { id },
    );
  }

  public async put(data: Partial<IUpdateAthlete>) {
    let commitmentTermUrl = '';
    let medicalCertificateUrl = '';
    let nocUrl = '';
    let personalDocumentUrl = '';

    const { userId } = data;

    if (!userId) throw new Error('userId is required');

    if (data.documentFiles) {
      const { commitmentTerm, medicalCertificate, noc, personalDocument } =
        data.documentFiles;

      if (commitmentTerm) {
        commitmentTermUrl = await UploadPrivateFile(
          `athletes/${userId}/documents/commitmentTerm`,
          commitmentTerm,
        );
      }

      if (medicalCertificate) {
        medicalCertificateUrl = await UploadPrivateFile(
          `athletes/${userId}/documents/medicalCertificate`,
          medicalCertificate,
        );
      }

      if (noc) {
        nocUrl = await UploadPrivateFile(
          `athletes/${userId}/documents/noc`,
          noc,
        );
      }

      if (personalDocument) {
        personalDocumentUrl = await UploadPrivateFile(
          `athletes/${userId}/documents/personalDocument`,
          personalDocument,
        );
      }

      delete data.documentFiles;

      data.documents!.commitmentTerm = commitmentTermUrl;
      data.documents!.medicalCertificate = medicalCertificateUrl;
      data.documents!.noc = nocUrl;
      data.documents!.personalDocument = personalDocumentUrl;
    }

    delete data.userId;

    if (data.address) {
      data.address.country = 'BR';
    }

    const { name, ...profile } = data;
    const current = (await getDoc(doc(db, 'users', userId))).data();

    await updateDoc(doc(db, 'users', userId), {
      name: name ?? current?.name ?? '',
      athleteProfile: { ...current?.athleteProfile, ...profile },
      updatedAt: new Date(),
    });

    if (data.gender) {
      await updateDoc(doc(db, 'userApproval', userId), {
        gender: data.gender,
        updatedAt: new Date(),
      });
    }
  }

  public async getApprovalList() {
    return sigh<Array<IUserApproval & { team: ITeam }>>('approvals');
  }

  public async getApprovalDetails(userId: string) {
    const user = await this.getOne(userId);
    const approvalDetailQuery = await getDoc(doc(db, 'userApproval', userId));

    const approval = {
      id: approvalDetailQuery.id,
      ...approvalDetailQuery.data(),
    } as IUserApproval;

    return { user, approval };
  }

  // The backend applies the caller's own approval step.
  public async updateApprovalStatus(data: {
    id: string;
    approved: boolean;
    note?: string;
  }) {
    await sigh('reviewAthlete', data);
  }
}
