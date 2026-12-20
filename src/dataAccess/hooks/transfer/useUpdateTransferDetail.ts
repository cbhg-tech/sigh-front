import { useMutation, useQueryClient } from '@tanstack/react-query';
import { TransferController } from '../../controllers/transfer.controller';

const transferController = new TransferController();

export function useUpdateTransferDetails() {
  const queryClient = useQueryClient();

  async function update(data: {
    id: string;
    approved: boolean;
    obs: string;
  }): Promise<void> {
    await transferController.review(data);

    await queryClient.invalidateQueries(['getOneTransfer']);
  }

  return useMutation(update);
}
