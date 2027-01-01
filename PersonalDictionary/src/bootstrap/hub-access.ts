const HUB_SITE_ORIGIN = "https://southstabr.github.io";
const PRODUCT_ACCESS_KEY = "southstabr.area.personal_dictionary.access";

declare global {
  interface Window {
    SouthstabrStudioAPI?: {
      request: (path: string, options?: RequestInit) => Promise<Record<string, unknown>>;
      baseUrl?: string;
    };
  }
}

let gateVisible = false;

interface StudioHubSystem {
  code: string;
  name?: string;
}
const gateStyles = `
.hub-membership-gate{position:relative;display:grid;min-height:100svh;place-items:center;padding:28px 20px;background:radial-gradient(ellipse at 75% 15%,rgba(227,163,189,.09),transparent 36%),#11100f;color:#f0e9e5;font-family:system-ui,-apple-system,"Segoe UI",sans-serif}
.hub-membership-card{width:min(100%,560px);padding:clamp(24px,5vw,44px);border:1px solid rgba(255,255,255,.13);background:rgba(255,255,255,.025);box-shadow:0 28px 90px rgba(0,0,0,.25)}
.hub-membership-kicker{color:#bba6ad;font:9px ui-monospace,monospace;letter-spacing:.16em}
.hub-membership-card h1{margin:22px 0 12px;font-family:Georgia,serif;font-size:clamp(34px,6vw,53px);font-weight:400;letter-spacing:-.045em;line-height:1.08}
.hub-membership-card p{max-width:430px;color:#b9b1ad;font-size:13px;line-height:1.8}
.hub-membership-status{display:flex;align-items:center;gap:9px;margin:21px 0;padding-top:16px;border-top:1px solid rgba(255,255,255,.09);color:#9c918d;font:9px ui-monospace,monospace;letter-spacing:.06em}
.hub-membership-status::before{width:6px;height:6px;border-radius:50%;background:#d6b28a;content:""}
.hub-membership-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:25px}
.hub-membership-actions a,.hub-membership-actions button{display:inline-flex;min-height:44px;align-items:center;justify-content:center;padding:0 16px;border:1px solid #ded7d4;background:#e8e0dd;color:#151313;font:700 10px system-ui;cursor:pointer;text-decoration:none}
.hub-membership-actions .secondary{border-color:rgba(255,255,255,.2);background:transparent;color:#e7dfdc}
`;

function ensureStyles(): void {
  if (document.getElementById("hub-membership-gate-styles")) return;
  const style = document.createElement("style");
  style.id = "hub-membership-gate-styles";
  style.textContent = gateStyles;
  document.head.append(style);
}

function renderGate(
  root: HTMLElement,
  title: string,
  description: string,
  status: string,
  actionUrl: string,
  actionLabel: string,
): void {
  if (gateVisible) return;
  gateVisible = true;
  ensureStyles();
  root.replaceChildren();

  const screen = document.createElement("section");
  screen.className = "hub-membership-gate";
  const card = document.createElement("div");
  card.className = "hub-membership-card";
  const kicker = document.createElement("span");
  kicker.className = "hub-membership-kicker";
  kicker.textContent = "SOUTHSTAR HUB / ACCESS CONTROL";
  const heading = document.createElement("h1");
  heading.textContent = title;
  const copy = document.createElement("p");
  copy.textContent = description;
  const state = document.createElement("div");
  state.className = "hub-membership-status";
  state.textContent = status;
  const actions = document.createElement("div");
  actions.className = "hub-membership-actions";

  const hubLink = document.createElement("a");
  hubLink.href = actionUrl;
  hubLink.textContent = actionLabel;
  actions.append(hubLink);

  const retry = document.createElement("button");
  retry.type = "button";
  retry.className = "secondary";
  retry.textContent = "Try again";
  retry.addEventListener("click", () => window.location.reload());
  actions.append(retry);

  card.append(kicker, heading, copy, state, actions);
  screen.append(card);
  root.append(screen);
  document.documentElement.classList.remove("is-booting");
  document.getElementById("boot-layer")?.remove();
  window.__PERSONAL_DICTIONARY_BOOT_FAILED = true;
  window.__PERSONAL_DICTIONARY_BOOT_COMPLETED = true;
}
interface HubAccessDecision {
  authorized: boolean;
  reason?: "membership_active" | "login_required" | "payment_required" | "invalid_system" |
    "family_area_disabled" | "family_product_access_disabled" | "account_restricted" |
    "area_temporarily_unavailable" | "area_registry_unavailable" | "area_not_registered";
  message?: string;
  redirectUrl?: string;
  system?: StudioHubSystem;
  validUntil?: string;
  availabilityUnavailable?: boolean;
}

class HubAccessRequestError extends Error {}

function safeHubDestination(rawUrl: string | undefined, fallbackPath: "/account/" | "/renewal/"): string {
  try {
    const destination = new URL(rawUrl || fallbackPath, HUB_SITE_ORIGIN);
    if (destination.origin !== HUB_SITE_ORIGIN ||
        (destination.pathname !== "/account/" && destination.pathname !== "/renewal/")) {
      return new URL(fallbackPath, HUB_SITE_ORIGIN).href;
    }
    return destination.href;
  } catch {
    return new URL(fallbackPath, HUB_SITE_ORIGIN).href;
  }
}

async function requestHubDecision(): Promise<HubAccessDecision> {
  const request = window.SouthstabrStudioAPI?.request;
  if (typeof request !== "function") {
    throw new HubAccessRequestError("The shared SOUTHSTAR HUB client is unavailable.");
  }
  try {
    return await request("/access/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accessKey: PRODUCT_ACCESS_KEY }),
    }) as unknown as HubAccessDecision;
  } catch (error) {
    const failure = error as { status?: number; code?: string; data?: Record<string, unknown> };
    const availability = failure.data?.availability as Record<string, unknown> | undefined;
    if (availability?.status === "unavailable") {
      const gate = Reflect.get(window, "SouthstabrAvailabilityGate") as { show?: (details: Record<string, unknown>) => void } | undefined;
      gate?.show?.({ code: failure.code || availability.code || "central_gateway_unavailable", availability });
      return { authorized: false, reason: "area_temporarily_unavailable", availabilityUnavailable: true };
    }
    if (failure.status === 401 || failure.status === 403 || failure.status === 423 || failure.status === 503) {
      const denied = failure.data as unknown as HubAccessDecision | undefined;
      if (denied && typeof denied.authorized === "boolean") return denied;
      const reason = typeof failure.data?.reason === "string"
        ? failure.data.reason as HubAccessDecision["reason"]
        : failure.status === 401 ? "login_required"
          : failure.status === 423 ? "account_restricted"
          : failure.status === 503 ? "area_temporarily_unavailable" : "payment_required";
      return {
        authorized: false,
        reason,
        message: typeof failure.data?.message === "string" ? failure.data.message : undefined,
      };
    }
    throw new HubAccessRequestError(
      error instanceof Error ? error.message : "The HUB could not complete the access check.",
    );
  }
}

function denyAndRedirect(root: HTMLElement, decision: HubAccessDecision): void {
  if (decision.availabilityUnavailable) return;
  const loginRequired = decision.reason === "login_required";
  const renewalRequired = decision.reason === "payment_required";
  const familyDisabled = decision.reason === "family_area_disabled" ||
    decision.reason === "family_product_access_disabled";
  const unavailable = decision.reason === "area_temporarily_unavailable" ||
    decision.reason === "area_registry_unavailable";
  const accountRestricted = decision.reason === "account_restricted";
  const target = safeHubDestination(decision.redirectUrl, loginRequired || familyDisabled || unavailable || accountRestricted ? "/account/" : "/renewal/");
  const description = loginRequired
    ? "Sign in to your SOUTHSTAR HUB account before opening Personal Dictionary. This application will not start without HUB authorisation."
    : familyDisabled
      ? "The Family owner has not granted Personal Dictionary access to this guest account. Ask the owner to enable this area. Your local library has not been changed."
      : accountRestricted
      ? decision.message || "This account is temporarily restricted from product areas. Your local library remains intact; the Dashboard and contest remain available."
      : unavailable
        ? decision.message || "Personal Dictionary is temporarily unavailable while Southstabr protects service capacity. Your saved local library has not been changed."
        : renewalRequired
          ? "Your current SOUTHSTABR membership does not include Personal Dictionary. Review your plan in the HUB to continue."
          : decision.message || "The HUB has not confirmed Personal Dictionary access. The application will remain closed until access is verified.";
  const status = loginRequired ? "HUB SIGN-IN REQUIRED"
    : familyDisabled ? "FAMILY AREA ACCESS DISABLED"
      : accountRestricted ? "ACCOUNT ACCESS RESTRICTED"
        : unavailable ? "AREA TEMPORARILY UNAVAILABLE"
          : renewalRequired ? "MEMBERSHIP ACCESS REQUIRED" : "HUB ACCESS NOT VERIFIED";
  const label = loginRequired ? "Sign in at SOUTHSTAR HUB"
    : renewalRequired ? "Review membership at SOUTHSTAR HUB" : "Open SOUTHSTAR HUB";
  renderGate(root, "Access denied", description, status, target, label);
  if (!loginRequired && !renewalRequired) return;
  try {
    window.location.replace(target);
    window.setTimeout(() => {
      if (window.location.origin === HUB_SITE_ORIGIN &&
          window.location.pathname !== new URL(target).pathname &&
          document.visibilityState === "visible") {
        const copy = root.querySelector(".hub-membership-card p");
        if (copy) copy.textContent = loginRequired
          ? "SOUTHSTAR HUB sign-in could not be opened automatically. Use the button below to continue."
          : "The membership page could not be opened automatically. Use the button below to continue.";
      }
    }, 1800);
  } catch {
    // The access-denied screen already includes a direct HUB link.
  }
}

function showVerificationFailure(root: HTMLElement): void {
  const target = new URL("/account/", HUB_SITE_ORIGIN).href;
  renderGate(
    root,
    "Access denied",
    "The HUB could not verify your account or membership. Personal Dictionary will not start until the central access service confirms permission. Check your connection and try again.",
    "HUB VERIFICATION UNAVAILABLE",
    target,
    "Open SOUTHSTAR HUB",
  );
}

const ACCOUNT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function requestAuthenticatedOwnerId(): Promise<string> {
  const request = window.SouthstabrStudioAPI?.request;
  if (typeof request !== "function") throw new HubAccessRequestError("The shared SOUTHSTAR HUB client is unavailable.");
  const profile = await request("/auth/me", { method: "GET", cache: "no-store" });
  const user = profile.user && typeof profile.user === "object" ? profile.user as Record<string, unknown> : null;
  const userId = typeof user?.id === "string" ? user.id.trim().toLowerCase() : "";
  if (!ACCOUNT_ID_PATTERN.test(userId)) {
    throw new HubAccessRequestError("The HUB did not return a verified account identity.");
  }
  return userId;
}

export async function requireDictionaryMembership(root: HTMLElement): Promise<string | false> {
  // Local development and test servers are intentionally exempt. Public hosting is not.
  if (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") {
    return "local-development";
  }

  let decision: HubAccessDecision;
  try {
    decision = await requestHubDecision();
  } catch {
    showVerificationFailure(root);
    return false;
  }

  if (decision.authorized !== true) {
    denyAndRedirect(root, decision);
    return false;
  }

  let storageOwnerId: string;
  try {
    storageOwnerId = await requestAuthenticatedOwnerId();
  } catch {
    showVerificationFailure(root);
    return false;
  }

  const revalidationIntervalMs = 60000;
  let busy = false;
  let pendingRequests = 0;
  let remainingMs = revalidationIntervalMs;
  let timer: number | null = null;
  let deadline = 0;

  const scheduleRevalidation = (): void => {
    if (busy || pendingRequests > 0 || gateVisible || timer !== null) return;
    deadline = Date.now() + remainingMs;
    timer = window.setTimeout(() => {
      timer = null;
      remainingMs = 0;
      void verifyAgain(true);
    }, Math.max(0, remainingMs));
  };

  const onRequestPending = (): void => {
    pendingRequests += 1;
    if (pendingRequests === 1 && timer !== null) {
      remainingMs = Math.max(0, deadline - Date.now());
      window.clearTimeout(timer);
      timer = null;
    }
  };

  const onRequestSettled = (): void => {
    pendingRequests = Math.max(0, pendingRequests - 1);
    if (pendingRequests === 0) scheduleRevalidation();
  };

  const onAuthVerified = (): void => {
    remainingMs = revalidationIntervalMs;
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
    scheduleRevalidation();
  };

  const verifyAgain = async (force = false): Promise<void> => {
    if (busy || gateVisible || document.visibilityState === "hidden") return;
    if (pendingRequests > 0) {
      if (force) remainingMs = 0;
      return;
    }
    if (!force && timer !== null) return;

    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
    busy = true;
    try {
      const nextDecision = await requestHubDecision();
      if (nextDecision.authorized !== true) {
        denyAndRedirect(root, nextDecision);
        return;
      }
      if (force) {
        const nextOwnerId = await requestAuthenticatedOwnerId();
        if (nextOwnerId !== storageOwnerId) {
          gateVisible = true;
          root.replaceChildren();
          const notice = document.createElement("p");
          notice.textContent = "Your Southstabr account changed. Refreshing the account-specific dictionary workspace…";
          root.append(notice);
          window.location.reload();
          return;
        }
      }
      remainingMs = revalidationIntervalMs;
    } catch {
      showVerificationFailure(root);
    } finally {
      busy = false;
      scheduleRevalidation();
    }
  };

  const onSessionChange = (): void => { void verifyAgain(true); };

  window.addEventListener("southstar:request-pending", onRequestPending);
  window.addEventListener("southstar:request-settled", onRequestSettled);
  window.addEventListener("southstar:auth-verified", onAuthVerified);
  window.addEventListener("focus", () => { void verifyAgain(true); });
  window.addEventListener("southstar:auth-change", onSessionChange);
  window.addEventListener("storage", event => {
    if (event.key === "southstar.auth-event.v1" && event.newValue) onSessionChange();
  });
  try {
    if (typeof BroadcastChannel === "function") {
      const channel = new BroadcastChannel("southstar-auth");
      channel.addEventListener("message", event => {
        if (event.data?.type === "session-changed") onSessionChange();
      });
    }
  } catch {
    // Storage events remain the cross-tab fallback.
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void verifyAgain(true);
  });
  remainingMs = revalidationIntervalMs;
  scheduleRevalidation();
  return storageOwnerId;
}
