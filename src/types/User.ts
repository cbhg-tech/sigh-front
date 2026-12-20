import type { IAthlete } from './Athlete';
import type { IFederation } from './Federation';
import type { IFirebaseDate } from './FirebaseData';
import type { ITeam } from './Team';

export interface IUser {
  id: string;
  name: string;
  email: string;
  relatedName: string;
  relatedId: string;
  relatedType: 'team' | 'federation' | 'cofederation';
  related?: ITeam | IFederation;
  role: string;
  status: string;
  transfering: boolean;
  photoUrl?: string;
  document?: string;
  athleteProfile?: IAthlete;
  createdAt: Date | IFirebaseDate;
  updatedAt: Date | IFirebaseDate;
}
