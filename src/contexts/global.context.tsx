import type React from 'react';
import { createContext, type ReactElement, useContext, useState } from 'react';
import { useGetCurrentUser } from '../dataAccess/hooks/user/useGetCurrentUser';
import type { IUser } from '../types/User';

interface GlobalContextData {
  isLoggedIn: boolean;
  setIsLoggedIn: React.Dispatch<React.SetStateAction<boolean>>;
  user: IUser | undefined;
}

interface IProps {
  children: ReactElement;
}

const GlobalContext = createContext({} as GlobalContextData);

function GlobalProvider({ children }: IProps) {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const { data: user } = useGetCurrentUser(isLoggedIn);

  return (
    <GlobalContext.Provider
      value={{
        isLoggedIn,
        setIsLoggedIn,
        user,
      }}
    >
      {children}
    </GlobalContext.Provider>
  );
}

function useGlobal(): GlobalContextData {
  const context = useContext(GlobalContext);

  if (!context) {
    throw new Error('useGlobal must be used within an GlobalProvider');
  }

  return context;
}

export { GlobalProvider, useGlobal };
