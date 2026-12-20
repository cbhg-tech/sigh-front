import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from '../app/FirebaseConfig';

const sighData = httpsCallable(getFunctions(app), 'sighData');

// Reads and privileged changes go through the backend, which checks the
// caller's role and returns only the fields that role may see.
export async function sigh<T = unknown>(
  action: string,
  input: Record<string, unknown> = {},
) {
  const { data } = await sighData({ action, ...input });
  return data as T;
}
