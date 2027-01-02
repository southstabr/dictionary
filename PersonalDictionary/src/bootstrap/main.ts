import '../styles/index.css';
import { requireDictionaryMembership } from './hub-access';

await window.SouthstarLanguage?.ready;
window.SouthstarLanguage?.setProduct('personal_dictionary');

const rootElement = document.getElementById('app');
if (!rootElement) throw new Error('The Personal Dictionary application root could not be found.');
const root: HTMLElement = rootElement;

const releaseSharedPreloader = async (): Promise<void> => {
  const release = Reflect.get(window, '__southstabrReleasePreloader');
  if (typeof release === 'function') await release();
};

// Membership must be confirmed before local storage is loaded or initialised.
const availabilityGate = Reflect.get(window, "SouthstabrAvailabilityGate") as { isActive?: () => boolean } | undefined;
const waitForAvailabilityRecovery = (): Promise<void> => new Promise(resolve => {
  const finish = (): void => {
    window.removeEventListener("southstabr:availability-restored", finish);
    resolve();
  };
  window.addEventListener("southstabr:availability-restored", finish, { once: true });
  if (!availabilityGate?.isActive?.()) finish();
});
let membershipAllowed = await requireDictionaryMembership(root);
while (!membershipAllowed && availabilityGate?.isActive?.()) {
  await waitForAvailabilityRecovery();
  membershipAllowed = await requireDictionaryMembership(root);
}
if (!membershipAllowed) {
  // Keep the protected library closed, but let the already-rendered access gate show.
  window.__PERSONAL_DICTIONARY_BOOT_FAILED = true;
  const bootLayer = document.getElementById('boot-layer');
  bootLayer?.classList.remove('is-visible', 'boot-is-exiting');
  bootLayer?.replaceChildren();
  bootLayer?.setAttribute('aria-hidden', 'true');
  await releaseSharedPreloader();
} else {
  const [{ DictionaryApp }, { createDictionaryStore }, { cleanLegacyStorage }, { runBootSequence }] = await Promise.all([
    import('../app/app'),
    import('../data/factory'),
    import('../data/reset-legacy-storage'),
    import('./boot-sequence'),
  ]);

  const bootLayer = document.getElementById('boot-layer');
  if (!bootLayer) throw new Error('The Personal Dictionary startup layer could not be found.');

  // Cleanup is deliberately non-blocking and runs only after membership has been verified.
  void cleanLegacyStorage().catch(() => undefined);

  const app = new DictionaryApp(root, createDictionaryStore(membershipAllowed));
  await runBootSequence(app, root, bootLayer);
  await releaseSharedPreloader();
}
