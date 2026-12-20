import { useQuery } from '@tanstack/react-query';
import type { IUser } from '../../../types/User';
import { UserController } from '../../controllers/user.controller';

const userController = new UserController();

async function getUsers(): Promise<IUser[]> {
  return userController.list();
}

export function useGetUsers() {
  return useQuery(['getUsers'], () => getUsers(), {
    refetchOnWindowFocus: false,
  });
}
