import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../../app/FirebaseConfig';
import { Roles } from '../../enums/Roles';
import { Status } from '../../enums/Status';
import { validateIfDocumentExist } from '../../services/validateIfDocumentExists';
import type { IUser } from '../../types/User';

export interface ICreateUser
  extends Omit<IUser, 'id' | 'status' | 'createdAt' | 'updatedAt'> {
  email: string;
  password: string;
}

export class UserController {
  public async list() {
    const q = query(
      collection(db, 'users'),
      where('role', '!=', Roles.USER),
      where('status', '==', Status.ACTIVE),
    );
    const querySnapshot = await getDocs(q);

    const result = [] as Array<IUser>;

    querySnapshot.forEach(d => {
      // @ts-expect-error
      result.push({
        id: d.id,
        ...d.data(),
      });
    });

    return result;
  }

  public async getCurrent() {
    const user = auth.currentUser;

    if (!user) {
      throw new Error('UserId not found');
    }

    const docRef = doc(db, 'users', user.uid);
    const docSnap = await getDoc(docRef);

    if (docSnap.exists()) {
      const userDB = {
        ...docSnap.data(),
        id: docSnap.id,
      } as IUser;

      const collectionName =
        userDB.relatedType === 'team' ? 'teams' : 'federations';

      const related = await getDoc(doc(db, collectionName, userDB.relatedId!));

      return {
        ...userDB,
        related: related.data(),
      } as IUser;
    }

    throw new Error('User not found');
  }

  public async getById(id: string) {
    const docRef = doc(db, 'users', id);
    const docSnap = await getDoc(docRef);

    if (docSnap.exists()) {
      const userDB = {
        ...docSnap.data(),
        id: docSnap.id,
      } as IUser;

      const collectionName =
        userDB.relatedType === 'team' ? 'teams' : 'federations';

      const related = await getDoc(doc(db, collectionName, userDB.relatedId!));

      return {
        ...userDB,
        related: related.data(),
      } as IUser;
    }

    throw new Error('User not found');
  }

  public async create(data: ICreateUser) {
    const { role, document } = data;

    if (role === Roles.USER && document) {
      await validateIfDocumentExist(document);
    }

    const response = await fetch('https://createuser-dxfl3wgjgq-uc.a.run.app', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...data,
        status: Status.ACTIVE,
        document: document || '',
      }),
    });

    if (!response.ok) {
      throw new Error(`Request failed with status code ${response.status}`);
    }
  }

  public async put(data: Partial<IUser>) {
    delete data.related;

    await updateDoc(doc(db, 'users', data.id!), {
      ...data,
      updatedAt: new Date(),
    });
  }

  public async disable(id: string) {
    await updateDoc(doc(db, 'users', id), {
      status: Status.INACTIVE,
      updatedAt: new Date(),
    });
  }
}
