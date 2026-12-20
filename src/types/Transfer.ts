import type { Status } from '../enums/Status';
import type { TransferRole } from '../enums/TransferRole';
import type { IFederation } from './Federation';
import type { IFirebaseDate } from './FirebaseData';
import type { ITeam } from './Team';
import type { IUser } from './User';

export interface ITransferLog {
  status: string;
  obs: string;
  role: TransferRole;
  createdAt: Date | IFirebaseDate;
}

export interface ITransfer {
  id?: string;
  userId: string;
  user?: IUser;
  currentTeamStatus?: Status;
  currentTeamId: string;
  currentTeam?: ITeam;
  destinationTeamStatus?: Status;
  destinationTeamId: string;
  destinationTeam?: ITeam;
  currentFederationStatus?: Status;
  currentFederationId: string;
  currentFederation?: IFederation;
  destinationFederationStatus?: Status;
  destinationFederationId: string;
  destinationFederation?: IFederation;
  cbhgStatus?: Status;
  obs: string;
  status: string;
  transferData: string;
  documents: {
    federationPaymentVoucher?: string;
    cbhgPaymentVoucher: string;
  };
  log: Array<ITransferLog>;
  createdAt: Date | IFirebaseDate;
  updatedAt: Date | IFirebaseDate;
}
