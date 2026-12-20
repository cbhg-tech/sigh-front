import type { IFirebaseDate } from './FirebaseData';
import type { ITeam } from './Team';

export interface IFederation {
  id: string;
  name: string;
  initials: string;
  uf: string;
  email: string;
  presidentName: string;
  beginningOfTerm: string;
  endOfTerm: string;
  logo: string;
  electionMinutes: string;
  presidentDocument: string;
  federationDocument: string;
  teams?: Array<string>;
  teamsList?: Array<ITeam>;
  createdAt: Date | IFirebaseDate;
  updatedAt: Date | IFirebaseDate;
}
