import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from '../app/FirebaseConfig';

const MAX_SIZE = 5 * 1024 * 1024;
const DOCUMENT_TYPES = /^(application\/pdf|image\/(jpeg|png|webp))$/;
const IMAGE_TYPES = /^image\/(jpeg|png|webp)$/;

function check(file: File, types: RegExp) {
  if (file.size >= MAX_SIZE || !types.test(file.type))
    throw new Error(
      types === IMAGE_TYPES
        ? 'Imagem inválida: envie JPG, PNG ou WebP de até 5 MB.'
        : 'Arquivo inválido: envie PDF, JPG, PNG ou WebP de até 5 MB.',
    );
}

// Public images (logos, avatars): returns a download link.
export async function UploadFile(destination: string, file: File) {
  check(file, IMAGE_TYPES);
  const res = await uploadBytes(ref(storage, destination), file, {
    contentType: file.type,
  });

  return getDownloadURL(res.ref);
}

// Private documents: returns the storage path. Open them with openPrivateFile.
export async function UploadPrivateFile(destination: string, file: File) {
  check(file, DOCUMENT_TYPES);
  const res = await uploadBytes(ref(storage, destination), file, {
    contentType: file.type,
  });

  return res.ref.fullPath;
}
