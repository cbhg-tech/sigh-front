import type { IFederation } from './Federation';
import type { ITeam } from './Team';

export interface IPartnerProjectCofederationRelated {
  name: string;
}

export interface IPartnerProject {
  id?: string;
  name: string;
  initialDate: string;
  finalDate: string;
  practitioners: number;
  malePractitioners: number;
  femalePractitioners: number;
  ageGroup: string;
  relatedId: string;
  relatedType: 'Team' | 'Federation' | 'Cofederation';
  related: ITeam | IFederation | IPartnerProjectCofederationRelated;
  contact: {
    phone: string;
    name: string;
  };
  address: {
    city: string;
    state: string;
    place: string;
  };
  description: string;
  createdAt: string;
  updatedAt: string;
}
