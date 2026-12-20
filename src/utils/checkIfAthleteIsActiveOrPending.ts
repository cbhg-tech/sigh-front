import { Status } from '../enums/Status';
import type { IUser } from '../types/User';

export function checkIfAthleteIsActiveOrPending(user?: IUser) {
  if (!user) return 'Pending';

  if (user.status === Status.REJECTED) return 'Rejected';

  if (user.status === Status.PENDING) return 'Pending';

  if (
    user.status === Status.ACTIVE &&
    user.athleteProfile?.termsAccepted &&
    user.athleteProfile?.dataUseAccepted &&
    user.athleteProfile.imageUseAccepted
  ) {
    return 'Active';
  }

  return 'Pending';
}
