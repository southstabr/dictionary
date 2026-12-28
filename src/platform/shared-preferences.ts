export interface SharedInterfacePreferences {
  language: 'pt-BR' | 'es-AR' | 'en-CA' | null;
  theme: 'light' | 'dark' | null;
  languageSource?: string;
  themeSource?: string;
}
interface SharedPreferenceBridge {
  read: () => SharedInterfacePreferences | null;
  write: (patch: Partial<SharedInterfacePreferences>) => boolean;
  notify: () => boolean;
}
interface SharedHubClientError extends Error {
  status?: number;
  code?: string;
  data?: Record<string, unknown>;
}
interface SharedHubClient {
  request: (path: string, options?: RequestInit) => Promise<Record<string, unknown>>;
  clearIdentitySnapshot?: () => void;
  baseUrl?: string;
}
declare global {
  interface Window {
    SouthstarPreferences?: SharedPreferenceBridge;
    SouthstarHubAPI?: SharedHubClient;
  }
}
export function readSharedPreferences(): SharedInterfacePreferences | null {
  if(typeof window==="undefined")return null;
  try{return window.SouthstarPreferences?.read()??null;}catch{return null;}
}
export function writeSharedPreferences(patch:Partial<SharedInterfacePreferences>):boolean {
  if(typeof window==="undefined")return false;
  try{
    const saved=window.SouthstarPreferences?.write(patch)??false;
    if(saved)window.SouthstarPreferences?.notify();
    return saved;
  }catch{return false;}
}
