import type { AppStartupStage } from '../app/core/runtime-contract';
import type { BootCheckStatus } from './boot-checks';

type BootPhase = 'modules' | AppStartupStage;
const PHASE_MESSAGES: Record<BootPhase, string> = {
  modules: 'Checking the application…',
  storage: 'Opening local storage…',
  library: 'Loading your dictionaries…',
  interface: 'Preparing the interface…',
};

const CHECK_COUNT = 5;
const DETAILS_REVEAL_AT_MS = 2800;
const MINIMUM_VISIBLE_MS = 720;
const EXIT_ANIMATION_MS = 760;

export class BootScreen {
  private revealTimer?: number;
  private exitTimer?: number;
  private phase: BootPhase = 'modules';
  private lastCompletedFile = 'No module has been confirmed yet.';

  constructor(private readonly root: HTMLElement) {}

  start(): void {
    window.__PERSONAL_DICTIONARY_BOOT_MANAGED = true;
    this.setPhase('modules');

    const pageStartedAt = window.__PERSONAL_DICTIONARY_BOOT_STARTED_AT ?? Date.now();
    const elapsed = Date.now() - pageStartedAt;
    const remaining = Math.max(0, DETAILS_REVEAL_AT_MS - elapsed);

    this.revealTimer = window.setTimeout(() => {
      this.root.querySelector<HTMLElement>('.boot-splash')?.classList.add('boot-is-slow');
    }, remaining);
  }

  setPhase(phase: BootPhase): void {
    this.phase = phase;
    this.showCurrentMessage();
    this.updateProgress();
  }

  markCheck(id: string, status: BootCheckStatus, error?: string): void {
    const language = Reflect.get(globalThis, 'SouthstarLanguage') as
      | { translate?: (value: string) => string }
      | undefined;
    const translate = (value: string): string => language?.translate?.(value) ?? value;
    const item = this.root.querySelector<HTMLElement>('[data-boot-check="' + id + '"]');
    if (!item) return;

    item.dataset.status = status;
    const indicator = item.querySelector<HTMLElement>('[data-boot-indicator]');
    if (indicator) indicator.textContent = status === 'passed' ? '✓' : status === 'failed' ? '!' : '·';

    if (status === 'passed') {
      this.lastCompletedFile = item.dataset.file ?? id;
      item.setAttribute('aria-label', translate(item.dataset.label ?? id) + ': ' + translate('verified'));
    } else if (status === 'failed') {
      item.setAttribute('aria-label', translate(item.dataset.label ?? id) + ': ' + translate('failed.') + ' ' + (error ? translate(error) : ''));
    }

    this.updateProgress();
  }

  async complete(): Promise<void> {
    this.stop();
    document.documentElement.classList.remove('is-booting');
    document.body.classList.remove('is-booting');

    window.__PERSONAL_DICTIONARY_BOOT_COMPLETED = true;
    window.__PERSONAL_DICTIONARY_BOOT_MANAGED = false;
    window.__PERSONAL_DICTIONARY_BOOT_ABORT = undefined;

    if (!this.root.classList.contains('is-visible')) {
      this.root.replaceChildren();
      return;
    }

    const shownAt = window.__PERSONAL_DICTIONARY_BOOT_SCREEN_SHOWN_AT ?? Date.now();
    const visibleFor = Date.now() - shownAt;
    const remaining = Math.max(0, MINIMUM_VISIBLE_MS - visibleFor);

    // Keep the shared star visible until this product-specific startup layer
    // has completed its own exit animation.
    await new Promise<void>((resolve) => {
      this.exitTimer = window.setTimeout(() => {
        this.exit();
        window.setTimeout(resolve, EXIT_ANIMATION_MS);
      }, remaining);
    });
  }

  fail(error: unknown): void {
    this.stop();
    if (this.exitTimer) window.clearTimeout(this.exitTimer);
    document.documentElement.classList.remove('is-booting');
    document.body.classList.remove('is-booting');

    window.__PERSONAL_DICTIONARY_BOOT_FAILED = true;
    window.__PERSONAL_DICTIONARY_BOOT_MANAGED = false;
    window.__PERSONAL_DICTIONARY_BOOT_ABORT = undefined;

    const message = error instanceof Error ? error.message : 'An unexpected error occurred during startup.';
    const estrela = Reflect.get(window, 'SouthstabrEstrela') as { notify?: (id: string, options?: Record<string, unknown>) => unknown } | undefined;
    if (typeof estrela?.notify === 'function') {
      this.root.classList.remove('boot-is-exiting', 'is-visible');
      this.root.setAttribute('aria-hidden', 'true');
      this.root.replaceChildren();
      window.__PERSONAL_DICTIONARY_BOOT_SCREEN_SHOWN_AT = undefined;
      estrela.notify('ER-063', {
        title: 'Could not open the library',
        message: 'Personal Dictionary could not complete a required startup check. Your locally stored dictionary remains under its existing safeguards.',
      });
      console.error('Personal Dictionary startup failed.', error);
      return;
    }
    const panel = document.createElement('main');
    panel.className = 'boot-failure';
    panel.setAttribute('role', 'alert');

    const content = document.createElement('div');
    content.className = 'boot-failure__content';

    const eyebrow = document.createElement('span');
    eyebrow.className = 'boot-failure__eyebrow';
    eyebrow.textContent = 'STARTUP INTERRUPTED';

    const title = document.createElement('h1');
    title.textContent = 'Could not open the library.';

    const detail = document.createElement('p');
    detail.className = 'boot-failure__description';
    detail.textContent = 'The application encountered a problem while starting up.';

    const last = document.createElement('p');
    last.className = 'boot-failure__last';
    last.textContent = 'Last confirmed module: ' + this.lastCompletedFile;

    const disclosure = document.createElement('details');
    disclosure.className = 'boot-failure__diagnostic';
    const summary = document.createElement('summary');
    summary.textContent = 'View diagnostics';
    const technical = document.createElement('code');
    technical.textContent = message;
    disclosure.append(summary, technical);

    const actions = document.createElement('div');
    actions.className = 'boot-failure__actions';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'boot-retry';
    retry.textContent = 'Try again';
    retry.addEventListener('click', () => window.location.reload());
    actions.append(retry);

    content.append(eyebrow, title, detail, last, disclosure, actions);
    panel.append(content);

    this.root.classList.remove('boot-is-exiting');
    this.root.classList.add('is-visible');
    this.root.setAttribute('aria-hidden', 'false');
    window.__PERSONAL_DICTIONARY_BOOT_SCREEN_SHOWN_AT ??= Date.now();
    this.root.replaceChildren(panel);
  }

  private updateProgress(): void {
    const fill = this.root.querySelector<HTMLElement>('[data-boot-progress]');
    if (!fill) return;

    const passed = this.root.querySelectorAll('[data-boot-check][data-status="passed"]').length;
    const checking = this.root.querySelector('[data-boot-check][data-status="checking"]') ? 0.45 : 0;
    const phaseProgress: Record<BootPhase, number> = {
      modules: ((passed + checking) / CHECK_COUNT) * 78,
      storage: 82,
      library: 91,
      interface: 97,
    };

    fill.style.width = Math.max(4, Math.min(100, phaseProgress[this.phase])) + '%';
  }

  private showCurrentMessage(): void {
    const message = this.root.querySelector<HTMLElement>('[data-boot-message]');
    if (!message) return;

    message.classList.remove('is-visible');
    message.textContent = PHASE_MESSAGES[this.phase];
    requestAnimationFrame(() => message.classList.add('is-visible'));
  }

  private exit(): void {
    this.root.classList.add('boot-is-exiting');
    this.root.setAttribute('aria-hidden', 'true');

    window.setTimeout(() => {
      this.root.classList.remove('is-visible', 'boot-is-exiting', 'boot-has-elapsed');
      this.root.replaceChildren();
      this.root.setAttribute('aria-hidden', 'true');
      window.__PERSONAL_DICTIONARY_BOOT_SCREEN_SHOWN_AT = undefined;
    }, EXIT_ANIMATION_MS);
  }

  private stop(): void {
    if (this.revealTimer) window.clearTimeout(this.revealTimer);
    this.revealTimer = undefined;
  }
}
