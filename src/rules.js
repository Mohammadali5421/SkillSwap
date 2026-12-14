const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
export const CATEGORIES = ["Coding", "Design", "Languages", "Study Skills", "Music"];
export const LEVELS = ["Beginner", "Intermediate", "Advanced"];

export class RuleError extends Error {
  constructor(message) {
    super(message);
    this.name = "RuleError";
  }
}

function reject(message) {
  throw new RuleError(message);
}

function byId(items, id) {
  return items.find((item) => item.id === id);
}

function requireUnusedId(id, items, message) {
  if (typeof id !== "string" || !id.trim() || items.some((item) => item.id === id)) {
    reject(message);
  }
}

function overlaps(startA, endA, startB, endB) {
  return startA < endB && startB < endA;
}

function ledgerEntry({ id, memberId, type, amount, skill, bookingId, createdAt }) {
  return { id, memberId, type, amount, skill, bookingId, createdAt };
}

export function getBalance(state, memberId) {
  return (
    10 +
    state.ledger
      .filter((entry) => entry.memberId === memberId)
      .reduce((total, entry) => total + entry.amount, 0)
  );
}

export function getOpenSlots(state, offer, now) {
  return offer.slots
    .filter(
      (slot) =>
        slot.start > now &&
        !state.sessions.some(
          (session) =>
            session.offerId === offer.id &&
            session.slotId === slot.id &&
            session.status !== "Cancelled",
        ),
    )
    .sort((a, b) => a.start - b.start);
}

export function getOfferRating(state, offerId) {
  const ratings = state.sessions
    .filter((session) => session.offerId === offerId && session.rating !== null)
    .map((session) => session.rating);
  if (ratings.length === 0) return null;
  return ratings.reduce((total, rating) => total + rating, 0) / ratings.length;
}

export function applyAction(state, action, now) {
  if (!state || !Array.isArray(state.members) || !Array.isArray(state.offers) || !Array.isArray(state.sessions) || !Array.isArray(state.ledger)) {
    reject("Saved SkillSwap data is invalid.");
  }
  if (!action || typeof action !== "object" || !Number.isFinite(now)) {
    reject("That action or timestamp is invalid.");
  }

  switch (action.type) {
    case "BOOK_SLOT": {
      const learner = byId(state.members, action.memberId);
      if (!learner) reject("Choose a valid member before booking.");
      const offer = byId(state.offers, action.offerId);
      if (!offer) reject("That offer is no longer available.");
      if (offer.mentorId === action.memberId) reject("You cannot book your own offer.");

      const slot = byId(offer.slots, action.slotId);
      if (!slot) reject("That time slot does not exist.");
      if (
        state.sessions.some(
          (session) =>
            session.offerId === offer.id &&
            session.slotId === slot.id &&
            session.status !== "Cancelled",
        )
      ) {
        reject("That slot has already been taken.");
      }
      if (slot.start <= now) reject("That slot is in the past.");

      const balance = getBalance(state, learner.id);
      if (balance < offer.cost) {
        reject(`Not enough credits. You have ${balance}; this session costs ${offer.cost}.`);
      }

      const activeBookings = state.sessions.filter(
        (session) => session.learnerId === learner.id && session.status === "Booked",
      );
      if (activeBookings.length >= 3) reject("You already have 3 Booked sessions.");

      const proposedEnd = slot.start + offer.duration * 60 * 1000;
      const hasOverlap = state.sessions.some((session) => {
        if (session.learnerId !== learner.id || session.status === "Cancelled") return false;
        const otherOffer = byId(state.offers, session.offerId);
        const otherSlot = otherOffer && byId(otherOffer.slots, session.slotId);
        if (!otherOffer || !otherSlot) return false;
        return overlaps(
          slot.start,
          proposedEnd,
          otherSlot.start,
          otherSlot.start + otherOffer.duration * 60 * 1000,
        );
      });
      if (hasOverlap) reject("This time overlaps another session that is not cancelled.");

      requireUnusedId(action.bookingId, state.sessions, "This booking request has already been used.");
      requireUnusedId(action.ledgerId, state.ledger, "This ledger entry ID has already been used.");
      const session = {
        id: action.bookingId,
        offerId: offer.id,
        slotId: slot.id,
        learnerId: learner.id,
        mentorId: offer.mentorId,
        start: slot.start,
        duration: offer.duration,
        cost: offer.cost,
        status: "Booked",
        rating: null,
        forfeited: 0,
        createdAt: now,
      };
      return {
        ...state,
        sessions: [...state.sessions, session],
        ledger: [
          ...state.ledger,
          ledgerEntry({
            id: action.ledgerId,
            memberId: learner.id,
            type: "booking",
            amount: -offer.cost,
            skill: offer.title,
            bookingId: session.id,
            createdAt: now,
          }),
        ],
      };
    }

    case "CANCEL_SESSION": {
      const session = byId(state.sessions, action.bookingId);
      if (!session) reject("That session could not be found.");
      if (session.learnerId !== action.memberId) reject("Only the learner can cancel this session.");
      if (session.status !== "Booked") reject("Only Booked sessions can be cancelled.");
      requireUnusedId(action.ledgerId, state.ledger, "This ledger entry ID has already been used.");

      const fullRefund = now <= session.start - 2 * HOUR;
      const refund = fullRefund ? session.cost : Math.floor(session.cost / 2);
      const offer = byId(state.offers, session.offerId);
      const cancelled = {
        ...session,
        status: "Cancelled",
        forfeited: session.cost - refund,
        cancelledAt: now,
      };
      return {
        ...state,
        sessions: state.sessions.map((item) => (item.id === session.id ? cancelled : item)),
        ledger: [
          ...state.ledger,
          ledgerEntry({
            id: action.ledgerId,
            memberId: session.learnerId,
            type: "refund",
            amount: refund,
            skill: offer?.title ?? "Session",
            bookingId: session.id,
            createdAt: now,
          }),
        ],
      };
    }

    case "COMPLETE_SESSION": {
      const session = byId(state.sessions, action.bookingId);
      if (!session) reject("That session could not be found.");
      if (session.mentorId !== action.memberId) reject("Only the mentor can complete this session.");
      if (session.status !== "Booked") reject("Only Booked sessions can be completed.");
      if (now < session.start) reject("You can only complete a session after it has started.");
      requireUnusedId(action.ledgerId, state.ledger, "This ledger entry ID has already been used.");

      const offer = byId(state.offers, session.offerId);
      return {
        ...state,
        sessions: state.sessions.map((item) =>
          item.id === session.id ? { ...item, status: "Completed", completedAt: now } : item,
        ),
        ledger: [
          ...state.ledger,
          ledgerEntry({
            id: action.ledgerId,
            memberId: session.mentorId,
            type: "earning",
            amount: session.cost,
            skill: offer?.title ?? "Session",
            bookingId: session.id,
            createdAt: now,
          }),
        ],
      };
    }

    case "RATE_SESSION": {
      const session = byId(state.sessions, action.bookingId);
      if (!session) reject("That session could not be found.");
      if (session.learnerId !== action.memberId) reject("Only the learner can rate this session.");
      if (session.status !== "Completed") reject("Only Completed sessions can be rated.");
      if (session.rating !== null) reject("You have already rated this session.");
      if (!Number.isInteger(action.rating) || action.rating < 1 || action.rating > 5) {
        reject("Choose a rating from 1 to 5.");
      }
      return {
        ...state,
        sessions: state.sessions.map((item) =>
          item.id === session.id ? { ...item, rating: action.rating, ratedAt: now } : item,
        ),
      };
    }

    case "CREATE_OFFER": {
      const mentor = byId(state.members, action.memberId);
      if (!mentor) reject("Choose a valid member before creating an offer.");
      const title = typeof action.title === "string" ? action.title.trim() : "";
      const category = typeof action.category === "string" ? action.category.trim() : "";
      if (!title) reject("Add a title for your offer.");
      if (!CATEGORIES.includes(category)) reject("Choose a valid offer category.");
      if (!LEVELS.includes(action.level)) {
        reject("Choose Beginner, Intermediate, or Advanced as the level.");
      }
      if (![30, 60].includes(action.duration)) reject("Duration must be 30 or 60 minutes.");
      if (!Number.isInteger(action.cost) || action.cost < 1 || action.cost > 5) {
        reject("Cost must be a whole number from 1 to 5 credits.");
      }
      if (!Array.isArray(action.slots) || action.slots.length === 0) {
        reject("Add at least one available time slot.");
      }

      const maxStart = now + 7 * DAY;
      const submittedSlotIds = new Set();
      const existingSlotIds = state.offers.flatMap((offer) => offer.slots);
      const newSlots = action.slots.map((slot, index) => {
        if (!slot || typeof slot !== "object") reject(`Slot ${index + 1} is invalid.`);
        if (!Number.isFinite(slot.start) || slot.start <= now) {
          reject(`Slot ${index + 1} must be in the future.`);
        }
        if (slot.start > maxStart) reject("Every slot must start within the next 7 days.");
        if (!slot.id) reject("Each time slot needs a unique ID.");
        requireUnusedId(slot.id, existingSlotIds, "Each time slot needs a unique ID.");
        if (submittedSlotIds.has(slot.id)) reject("Each time slot needs a unique ID.");
        submittedSlotIds.add(slot.id);
        return { id: slot.id, start: slot.start };
      });
      const durationMs = action.duration * 60 * 1000;
      for (let first = 0; first < newSlots.length; first += 1) {
        for (let second = first + 1; second < newSlots.length; second += 1) {
          if (
            overlaps(
              newSlots[first].start,
              newSlots[first].start + durationMs,
              newSlots[second].start,
              newSlots[second].start + durationMs,
            )
          ) {
            reject("Your new time slots cannot overlap each other.");
          }
        }
      }

      const otherSlots = state.offers
        .filter((offer) => offer.mentorId === mentor.id)
        .flatMap((offer) =>
          offer.slots.map((slot) => ({
            start: slot.start,
            end: slot.start + offer.duration * 60 * 1000,
          })),
        );
      if (
        newSlots.some((slot) =>
          otherSlots.some((other) =>
            overlaps(slot.start, slot.start + durationMs, other.start, other.end),
          ),
        )
      ) {
        reject("One or more slots overlap another time you are offering.");
      }

      requireUnusedId(action.offerId, state.offers, "This offer request has already been used.");
      const offer = {
        id: action.offerId,
        mentorId: mentor.id,
        title,
        category,
        level: action.level,
        duration: action.duration,
        cost: action.cost,
        createdAt: now,
        slots: newSlots,
      };
      return { ...state, offers: [...state.offers, offer] };
    }

    default:
      reject("That action is not supported.");
  }
}

export const timeConstants = { HOUR, DAY };
