import type { Workspace } from './engine';
function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open('fileready-private-workspace', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('workspace');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export async function loadWorkspace(): Promise<Workspace | undefined> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction('workspace', 'readonly');
    const r = t.objectStore('workspace').get('current');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    t.oncomplete = () => d.close();
  });
}
export async function saveWorkspace(value: Workspace) {
  const d = await db();
  return new Promise<void>((resolve, reject) => {
    const t = d.transaction('workspace', 'readwrite');
    t.objectStore('workspace').put(value, 'current');
    t.oncomplete = () => {
      d.close();
      resolve();
    };
    t.onerror = () => {
      d.close();
      reject(t.error);
    };
  });
}
