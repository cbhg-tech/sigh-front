import { useMutation, useQuery } from '@tanstack/react-query';
import { collection, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import * as Yup from 'yup';
import { db } from '../../app/FirebaseConfig';
import { Roles } from '../../enums/Roles';
import { useHasPermission } from '../../hooks/useHasPermission';
import type { ITechnicalOfficer } from '../../types/TechnicalOfficer';
import { handleFormErrors } from '../../utils/handleFormErrors';
import { UploadPrivateFile } from '../../utils/uploadFile';
import { validateForm } from '../../utils/validateForm';

interface IProps {
  isDisplayMode?: boolean;
}

export interface IForm {
  name: string;
  email: string;
  phone: string;
  gender: string;
  birthDate: string;
  document?: string;
  documentFile?: File;
}

export const useCreateTechnicalOfficer = ({ isDisplayMode }: IProps) => {
  const navigate = useNavigate();
  const { id } = useParams();
  const isAdmin = useHasPermission([Roles.ADMIN]);

  const getById = async () => {
    if (!id) return null;

    const res = await getDoc(doc(db, 'technicalOfficers', id));

    return {
      id: res.id,
      ...res.data(),
    } as ITechnicalOfficer;
  };

  const handleSubmit = async (data: IForm) => {
    if (isDisplayMode) return;

    if (!isAdmin) return;

    const { documentFile: file, ...fields } = data;

    try {
      await validateForm(data, {
        name: Yup.string().required('Nome obrigatório'),
        phone: Yup.string().required('Celular obrigatório'),
        birthDate: Yup.date().required('Data de nascimento obrigatória'),
        gender: Yup.string().required('Gênero obrigatório'),
        email: Yup.string().required('Email obrigatório'),
        charge: Yup.string().required('Cargo obrigatório'),
        address: Yup.string().required('Endereço obrigatório'),
      });

      if (!id) {
        if (!file) {
          toast.error('É necessário enviar o documento de identificação');
          return;
        }

        // The ID exists before the upload, so each official keeps a separate file.
        const ref = doc(collection(db, 'technicalOfficers'));
        const path = await UploadPrivateFile(
          `technicalOfficers/${ref.id}`,
          file,
        );

        await setDoc(ref, {
          ...fields,
          documentFile: path,
          relatedId: 'CBHG - Administração',
          createdAt: new Date(),
          updatedAt: new Date(),
        });

        toast.success('Oficial técnico criado com sucesso');
      } else {
        const documentFile = file
          ? await UploadPrivateFile(`technicalOfficers/${id}`, file)
          : undefined;

        await updateDoc(doc(db, 'technicalOfficers', id!), {
          ...fields,
          ...(documentFile ? { documentFile } : {}),
          updatedAt: new Date(),
        });

        toast.success('Oficial técnico atualizado com sucesso');
      }

      navigate('/app/tecnico/listagem');
    } catch (err) {
      if (err instanceof Yup.ValidationError) {
        const errors = handleFormErrors(err);

        throw errors;
      }

      toast.error('Ops! Não foi possivel salvar dados!');
    }
  };

  const {
    data,
    status: queryStatus,
    isLoading: queryLoading,
  } = useQuery(['getTechnicalOfficerById'], getById, {
    enabled: !!id,
  });
  const { mutateAsync, status: mutationStatus } = useMutation(handleSubmit);

  return {
    mutateAsync,
    data,
    queryStatus,
    mutationStatus,
    queryLoading,
  };
};
