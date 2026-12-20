import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useGlobal } from '../../contexts/global.context';
import { sigh } from '../../dataAccess/sigh';
import { Status } from '../../enums/Status';
import type { ITeam } from '../../types/Team';
import type { IUserApproval } from '../../types/UserApproval';

export const useAthleteApprovalList = () => {
  const { user } = useGlobal();
  const [filter, setFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<Status>(Status.PENDING);

  const getApprovalList = async () => {
    if (!user) return;

    return sigh<Array<IUserApproval & { team?: ITeam }>>('approvals');
  };

  const { data, status } = useQuery(
    ['getApprovalList'],
    () => getApprovalList(),
    {
      enabled: !!user,
      refetchOnWindowFocus: false,
    },
  );

  let tableData = data || [];

  if (statusFilter !== Status.ACTIVE) {
    if (user?.relatedType === 'team') {
      tableData = tableData.filter(ap => !ap.teamApproved);
    } else if (
      user?.relatedType === 'federation' &&
      user?.relatedName !== 'CBHG - Administração'
    ) {
      tableData = tableData
        .filter(ap => ap.team?.federationId === user?.relatedId)
        .filter(ap => ap.teamApproved && !ap.federationApproved);
    } else if (user?.relatedName === 'CBHG - Administração') {
      tableData = tableData.filter(
        ap => ap.federationApproved && !ap.cbhgApproved,
      );
    }
  }

  if (filter) {
    tableData = tableData.filter(athlete =>
      athlete.name.toLowerCase().includes(filter.toLowerCase()),
    );
  }

  if (statusFilter)
    tableData = tableData.filter(ap => ap.status === statusFilter);

  return {
    tableData,
    status,
    setFilter,
    statusFilter,
    setStatusFilter,
  };
};
