import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AthleteController } from '../../controllers/athlete.controller';

const athleteController = new AthleteController();

export function useUpdateApprovalStatus() {
  const queryClient = useQueryClient();

  async function put(data: { id: string; approved: boolean; note?: string }) {
    const res = await athleteController.updateApprovalStatus(data);
    queryClient.invalidateQueries(['getApprovalList']);

    return res;
  }

  return useMutation(put);
}
