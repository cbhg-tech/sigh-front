import type { ReactNode } from 'react';
import { MdOpenInNew } from 'react-icons/md';
import { toast } from 'react-toastify';
import {
  type IPrivateFile,
  openPrivateFile,
} from '../../utils/openPrivateFile';

interface IProps {
  file: IPrivateFile;
  children: ReactNode;
}

// Private files have no shareable link: the backend checks access on each open.
export function PrivateFileLink({ file, children }: IProps) {
  return (
    <button
      type="button"
      onClick={() =>
        openPrivateFile(file).catch(() =>
          toast.error('Não foi possível abrir o arquivo'),
        )
      }
      className="flex items-center gap-2 hover:underline"
    >
      <MdOpenInNew size="1.25rem" className="text-light-on-surface" />
      {children}
    </button>
  );
}
