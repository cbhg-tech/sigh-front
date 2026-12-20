import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../../app/FirebaseConfig';
import { Roles } from '../../enums/Roles';
import { Status } from '../../enums/Status';
import type { IUser } from '../../types/User';
import { sigh } from '../sigh';

export interface ICreateUser
  extends Omit<IUser, 'id' | 'status' | 'createdAt' | 'updatedAt'> {
  email: string;
  password: string;
}

export class UserController {
  // Athletes see the public summary of their club; admins read their own organization.
  private async related(user: IUser) {
    if (user.role === Roles.USER)
      return sigh('team', { id: user.relatedId }).catch(() => undefined);

    const collectionName =
      user.relatedType === 'team' ? 'teams' : 'federations';
    const related = await getDoc(doc(db, collectionName, user.relatedId!));

    return related.data();
  }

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

      return {
        ...userDB,
        related: await this.related(userDB),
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

      return {
        ...userDB,
        related: await this.related(userDB),
      } as IUser;
    }

    throw new Error('User not found');
  }

  public async create(data: ICreateUser) {
    const token = await auth.currentUser?.getIdToken();

    if (!token) throw new Error('Usuário não autenticado');

    const response = await fetch('https://createuser-dxfl3wgjgq-uc.a.run.app', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: data.name,
        email: data.email,
        password: data.password,
        role: data.role,
        relatedId: data.relatedId,
      }),
    });

    if (!response.ok) {
      throw new Error(`Request failed with status code ${response.status}`);
    }
  }

  public async put(data: Partial<IUser>) {
    const { id, related: _related, ...changes } = data;

    await updateDoc(doc(db, 'users', id!), {
      ...changes,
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
