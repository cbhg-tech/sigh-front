import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { collection, doc } from 'firebase/firestore';
import { useState } from 'react';
import { db } from '../../app/FirebaseConfig';
import { useGlobal } from '../../contexts/global.context';
import { sigh } from '../../dataAccess/sigh';
import { Roles } from '../../enums/Roles';
import { Status } from '../../enums/Status';
import type { ITransfer } from '../../types/Transfer';
import { UploadPrivateFile } from '../../utils/uploadFile';

interface IProps {
  fetchAll?: boolean;
  fetchUserTransfer?: boolean;
  transferId?: string;
}

export interface ISubmitTransfer
  extends Omit<
    ITransfer,
    'log' | 'status' | 'createdAt' | 'updatedAt' | 'documents'
  > {
  id?: string;
  documentsFile: {
    federationPaymentVoucher?: File | string;
    cbhgPaymentVoucher?: File | string;
  };
}

export const useTransfer = ({
  fetchAll,
  fetchUserTransfer,
  transferId,
}: IProps) => {
  const queryClient = useQueryClient();
  const { user } = useGlobal();
  const [filter, setFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<Status>(Status.PENDING);

  const canApproveWorkflow = (td?: ITransfer, isDisplayOnly?: boolean) => {
    if (isDisplayOnly) return false;

    if (!td) return false;

    if (
      user?.role === Roles.ADMINFEDERACAO &&
      td?.status !== Status.ACTIVE &&
      td?.currentFederationId === td?.destinationFederationId &&
      td?.destinationFederationStatus === Status.ACTIVE &&
      td?.currentFederationStatus === Status.ACTIVE
    ) {
      return false;
    }

    if (td?.status !== Status.ACTIVE) {
      if (
        user?.role === Roles.ADMINCLUBE &&
        td?.currentTeamId === user?.relatedId
      )
        return true;

      if (
        user?.role === Roles.ADMINCLUBE &&
        td?.destinationTeamId === user?.relatedId &&
        td?.currentTeamStatus === Status.ACTIVE
      )
        return true;

      if (
        user?.role === Roles.ADMINFEDERACAO &&
        td?.currentFederationId === user?.relatedId &&
        td?.destinationTeamStatus === Status.ACTIVE
      )
        return true;

      if (
        user?.role === Roles.ADMINFEDERACAO &&
        td?.destinationFederationId === user?.relatedId &&
        td?.currentFederationStatus === Status.ACTIVE
      )
        return true;

      if (
        user?.role === Roles.ADMIN &&
        td?.destinationFederationStatus === Status.ACTIVE
      )
        return true;
    }

    return false;
  };

  const { data, status: queryStatus } = useQuery(
    ['getTransfers'],
    () => sigh<ITransfer[]>('transfers'),
    {
      enabled: fetchAll,
    },
  );

  const { data: oneTransfer, status: queryOneStatus } = useQuery(
    ['getOneTransfer', transferId],
    () => sigh<ITransfer>('transfer', { id: transferId }),
    {
      enabled: !!transferId,
    },
  );

  const shouldFetchUserTransfer = !fetchAll && !transferId && user?.transfering;

  const { data: userTransfer, status: queryUserTransferStatus } = useQuery(
    ['getUserActiveTransfer'],
    () => sigh<ITransfer | null>('myTransfer'),
    {
      enabled: !!shouldFetchUserTransfer,
    },
  );

  const { mutateAsync: onSubmit, status: submitQueryStatus } = useMutation(
    async (data: ISubmitTransfer) => {
      // The ID exists before the upload, so each request keeps its own receipts.
      const id = data.id || doc(collection(db, 'transfers')).id;
      const upload = async (
        name: 'federationPaymentVoucher' | 'cbhgPaymentVoucher',
      ) => {
        const file = data.documentsFile[name];

        if (!file || typeof file === 'string') return file || '';

        return UploadPrivateFile(
          `athletes/${data.userId}/transfers/${id}/${name}`,
          file,
        );
      };

      // The request page shows the error and keeps the form open.
      await sigh('requestTransfer', {
        id,
        destinationTeamId: data.destinationTeamId,
        transferData: data.transferData,
        obs: data.obs || '',
        documents: {
          cbhgPaymentVoucher: await upload('cbhgPaymentVoucher'),
          federationPaymentVoucher: await upload('federationPaymentVoucher'),
        },
      });

      await queryClient.invalidateQueries(['getTransfers']);
      await queryClient.invalidateQueries(['getUserActiveTransfer']);
      await queryClient.invalidateQueries(['getCurrentUser']);
    },
  );

  let transfers = data || [];

  if (filter) {
    transfers = transfers.filter(transfer =>
      transfer.user?.name.toLowerCase().includes(filter.toLowerCase()),
    );
  }

  if (statusFilter)
    transfers = transfers.filter(ap => ap.status === statusFilter);

  return {
    transfers,
    queryStatus,
    setFilter,
    setStatusFilter,
    statusFilter,
    canApproveWorkflow,
    oneTransfer,
    queryOneStatus,
    userTransfer,
    queryUserTransferStatus,
    onSubmit,
    submitQueryStatus,
  };
};
