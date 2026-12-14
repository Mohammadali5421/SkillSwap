import { applyAction } from "./rules.js";
import { createDemoState } from "./sampleData.js";

export const STORAGE_KEY = "skillswap-demo-v1";
const HOUR = 60 * 60 * 1000;

function browserStorage() {
  if (typeof window === "undefined" || !window.localStorage) {
    throw new Error("Local storage is unavailable in this browser.");
  }
  return window.localStorage;
}

export function loadState(
  storage = browserStorage(),
  now = Date.now(),
  { persistIfMissing = true, persistMigration = true } = {},
) {
  const saved = storage.getItem(STORAGE_KEY);
  if (saved === null) {
    const initial = createDemoState(now);
    if (persistIfMissing) storage.setItem(STORAGE_KEY, JSON.stringify(initial));
    return initial;
  }

  let state;
  try {
    state = JSON.parse(saved);
  } catch {
    throw new Error("Saved SkillSwap data is invalid JSON. Use Reset demo to start fresh.");
  }
  if (
    ![1, 2].includes(state?.version) ||
    !Array.isArray(state.members) ||
    !Array.isArray(state.offers) ||
    !Array.isArray(state.sessions) ||
    !Array.isArray(state.ledger)
  ) {
    throw new Error("Saved SkillSwap data has an unsupported format. Use Reset demo to start fresh.");
  }

  if (state.version === 1) {
    state = migrateV1State(state, now);
    if (persistMigration) {
      storage.setItem(STORAGE_KEY, JSON.stringify(state));
    }
  }
  return state;
}

function migrateV1State(state, now) {
  const reactOffer = state.offers.find((offer) => offer.id === "o-react");
  if (!reactOffer || reactOffer.slots.some((slot) => slot.id === "s-react-early")) {
    return { ...state, version: 2 };
  }

  const start = now + HOUR;
  const duration = reactOffer.duration * 60 * 1000;
  const conflictsWithMentorOffer = state.offers
    .filter((offer) => offer.mentorId === reactOffer.mentorId)
    .some((offer) =>
      offer.slots.some((slot) => {
        const otherEnd = slot.start + offer.duration * 60 * 1000;
        return start < otherEnd && slot.start < start + duration;
      }),
    );
  const allSlotIds = new Set(state.offers.flatMap((offer) => offer.slots.map((slot) => slot.id)));
  let slotId = "s-react-early";
  for (let suffix = 1; allSlotIds.has(slotId); suffix += 1) {
    slotId = `s-react-early-${suffix}`;
  }
  const offers = conflictsWithMentorOffer
    ? state.offers
    : state.offers.map((offer) =>
        offer.id === reactOffer.id
          ? { ...offer, slots: [...offer.slots, { id: slotId, start }] }
          : offer,
      );
  return { ...state, version: 2, offers };
}

function withLock(task, locks) {
  if (locks?.request) {
    return locks.request(STORAGE_KEY, { mode: "exclusive" }, task);
  }
  throw new Error("Safe cross-tab updates require a browser with the Web Locks API. Please update your browser.");
}

export function transactAction(action, { storage = browserStorage(), locks = globalThis.navigator?.locks } = {}) {
  return withLock(() => {
    const now = Date.now();
    const current = loadState(storage, now, {
      persistIfMissing: false,
      persistMigration: false,
    });
    const next = applyAction(current, action, now);
    storage.setItem(STORAGE_KEY, JSON.stringify(next));
    return next;
  }, locks);
}

export function resetDemo({ storage = browserStorage(), locks = globalThis.navigator?.locks } = {}) {
  return withLock(() => {
    const next = createDemoState(Date.now());
    storage.setItem(STORAGE_KEY, JSON.stringify(next));
    return next;
  }, locks);
}
