import { useMutation, useQueryClient } from '@tanstack/react-query';
import { auth } from '../../../app/FirebaseConfig';
import { useGlobal } from '../../../contexts/global.context';
import { Status } from '../../../enums/Status';
import {
  AthleteController,
  type IUpdateAthlete,
} from '../../controllers/athlete.controller';
import { sigh } from '../../sigh';

const athleteController = new AthleteController();

export function usePutAthlete() {
  const { user } = useGlobal();
  const queryClient = useQueryClient();

  async function put(data: IUpdateAthlete) {
    data.userId = auth.currentUser!.uid;

    if (!data.name) data.name = user?.name;

    const res = await athleteController.put(data);

    if (user?.status === Status.REJECTED) {
      await sigh('reopenApproval');
    }

    queryClient.invalidateQueries(['getAthletes']);
    queryClient.invalidateQueries(['getCurrentUser']);

    return res;
  }

  return useMutation(put);
}
