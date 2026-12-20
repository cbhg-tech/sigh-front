import { sigh } from '../dataAccess/sigh';

export interface IPrivateFile {
  kind:
    | 'athlete'
    | 'transfer'
    | 'team'
    | 'federation'
    | 'committee'
    | 'officer';
  id: string;
  field: string;
}

// The backend checks access and returns the file; it is never linked directly.
export async function openPrivateFile(file: IPrivateFile) {
  // Open the tab during the click, so the browser does not block it as a popup.
  const tab = window.open('', '_blank');

  try {
    const { name, contentType, data } = await sigh<{
      name: string;
      contentType: string;
      data: string;
    }>('file', { ...file });
    const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: contentType }));
    setTimeout(() => URL.revokeObjectURL(url), 60_000);

    if (tab && /^(application\/pdf|image\/)/.test(contentType)) {
      tab.location.href = url;
      return;
    }

    tab?.close();
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
  } catch (error) {
    tab?.close();
    throw error;
  }
}
