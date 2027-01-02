export {};

declare global {
  interface Window {
    __PERSONAL_DICTIONARY_BOOT_COMPLETED?: boolean;
    __PERSONAL_DICTIONARY_BOOT_FAILED?: boolean;
    __PERSONAL_DICTIONARY_BOOT_MANAGED?: boolean;
    __PERSONAL_DICTIONARY_BOOT_TIMED_OUT?: boolean;
    __PERSONAL_DICTIONARY_BOOT_STARTED_AT?: number;
    __PERSONAL_DICTIONARY_BOOT_SCREEN_SHOWN_AT?: number;
    __PERSONAL_DICTIONARY_BOOT_ABORT?: () => void;
    SouthstarLanguage?: {
      ready: Promise<unknown>;
      getLanguage: () => 'pt-BR' | 'es-AR' | 'en-CA';
      getTheme: () => 'light' | 'dark';
      setTheme: (theme: 'light' | 'dark') => Promise<boolean>;
      setLanguage: (language: 'pt-BR' | 'en-CA' | 'es-AR') => Promise<boolean>;
      setProduct: (product: 'hub' | 'finance' | 'personal_dictionary') => void;
    };
  }
}
