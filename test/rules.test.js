import test from "node:test";
import assert from "node:assert/strict";
import { applyAction, getBalance, getOfferRating, getOpenSlots } from "../src/rules.js";
import { createDemoState } from "../src/sampleData.js";
import { loadState, STORAGE_KEY, transactAction } from "../src/storage.js";
import { buildLedgerCsv } from "../src/csv.js";

const HOUR = 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 14, 9, 0, 0);

function fresh() {
  return createDemoState(NOW);
}

function action(state, input, now = NOW) {
  return applyAction(state, input, now);
}

function booking(memberId, offerId, slotId, bookingId = "SS-TEST-1", ledgerId = "L-TEST-1") {
  return {
    type: "BOOK_SLOT",
    memberId,
    offerId,
    slotId,
    bookingId,
    ledgerId,
  };
}

function assertRuleError(fn, message) {
  assert.throws(fn, (error) => {
    assert.equal(error.name, "RuleError");
    if (message) assert.match(error.message, message);
    return true;
  });
}

function assertCreditInvariant(state) {
  const balances = state.members.reduce((total, member) => total + getBalance(state, member.id), 0);
  const held = state.sessions
    .filter((session) => session.status === "Booked")
    .reduce((total, session) => total + session.cost, 0);
  const forfeited = state.sessions.reduce((total, session) => total + session.forfeited, 0);
  assert.equal(balances + held + forfeited, 10 * state.members.length);
}

test("demo fixture has required offers, members, sessions and matching ledger", () => {
  const state = fresh();
  assert.equal(state.members.length, 5);
  assert.ok(state.offers.length >= 12);
  assert.ok(new Set(state.offers.map((offer) => offer.category)).size >= 4);
  assert.deepEqual(new Set(state.offers.map((offer) => offer.level)), new Set(["Beginner", "Intermediate", "Advanced"]));
  assert.equal(getBalance(state, "m-amelia"), 10);
  assert.equal(getBalance(state, "m-noah"), 4);
  assert.equal(getBalance(state, "m-arjun"), 6);
  assert.equal(state.sessions.filter((session) => session.learnerId === "m-arjun" && session.status === "Booked").length, 3);
  assert.ok(state.sessions.some((session) => session.status === "Booked" && session.start < NOW));
  assert.ok(state.sessions.some((session) => session.status === "Completed" && session.rating === null));
  assert.equal(getOpenSlots(state, state.offers.find((offer) => offer.id === "o-fully-booked"), NOW).length, 0);
  assert.equal(state.offers.find((offer) => offer.id === "o-react").cost, 3);
  assert.deepEqual(
    state.offers.find((offer) => offer.id === "o-react").slots.slice(1, 3).map((slot) => slot.start),
    [NOW + HOUR, NOW + 5 * HOUR],
  );
  assert.ok(
    state.offers.find((offer) => offer.id === "o-ui").slots[0].start <
      state.offers.find((offer) => offer.id === "o-fully-booked").slots[0].start,
  );
  assert.ok(
    state.offers.find((offer) => offer.id === "o-ui").slots[0].start + HOUR >
      state.offers.find((offer) => offer.id === "o-fully-booked").slots[0].start,
  );
  for (const session of state.sessions) {
    assert.ok(state.ledger.some((entry) => entry.bookingId === session.id && entry.type === "booking"));
    if (session.status === "Completed") {
      assert.ok(state.ledger.some((entry) => entry.bookingId === session.id && entry.type === "earning"));
    }
  }
  assertCreditInvariant(state);
});

test("1. 3-credit booking deducts immediately and records a ledger entry", () => {
  const next = action(fresh(), booking("m-amelia", "o-react", "s-react-2"));
  assert.equal(getBalance(next, "m-amelia"), 7);
  assert.deepEqual(
    next.ledger.at(-1),
    {
      id: "L-TEST-1",
      memberId: "m-amelia",
      type: "booking",
      amount: -3,
      skill: "React fundamentals, without the jargon",
      bookingId: "SS-TEST-1",
      createdAt: NOW,
    },
  );
  assertCreditInvariant(next);
});

test("2. a 5-credit booking is blocked for the member with 4 credits", () => {
  assertRuleError(
    () => action(fresh(), booking("m-noah", "o-python", "s-python-1")),
    /Not enough credits/,
  );
});

test("3. booking an offer owned by the active member is blocked", () => {
  assertRuleError(
    () => action(fresh(), booking("m-amelia", "o-spanish", "s-spanish-2")),
    /own offer/,
  );
});

test("4. booking a taken slot is blocked", () => {
  assertRuleError(
    () => action(fresh(), booking("m-amelia", "o-fully-booked", "s-full-1")),
    /already been taken/,
  );
});

test("5. a fourth active booking is blocked", () => {
  assertRuleError(
    () => action(fresh(), booking("m-arjun", "o-react", "s-react-3")),
    /already have 3 Booked/,
  );
});

test("6. overlapping non-cancelled learner sessions are blocked", () => {
  let state = fresh();
  const secondOffer = state.offers.find((offer) => offer.id === "o-figma");
  secondOffer.slots[0].start = NOW + 1.5 * HOUR;
  state = action(state, booking("m-amelia", "o-react", "s-react-2"));
  assertRuleError(
    () => action(state, booking("m-amelia", "o-figma", "s-figma-1", "SS-TEST-2", "L-TEST-2")),
    /overlaps another session/,
  );
});

test("the seeded overlapping booking is immediately blocked for the 10-credit member", () => {
  assertRuleError(
    () => action(fresh(), booking("m-amelia", "o-ui", "s-ui-1")),
    /overlaps another session/,
  );
});

test("back-to-back sessions are allowed", () => {
  let state = action(fresh(), booking("m-amelia", "o-react", "s-react-2"));
  state.offers.find((offer) => offer.id === "o-figma").slots[0].start = NOW + 2 * HOUR;
  state = action(state, booking("m-amelia", "o-figma", "s-figma-1", "SS-TEST-2", "L-TEST-2"));
  assert.equal(state.sessions.filter((session) => session.learnerId === "m-amelia").length, 3);
});

test("7. cancelling 5 hours before a 3-credit session refunds 3 and reopens its slot", () => {
  let state = action(fresh(), booking("m-amelia", "o-react", "s-react-3"));
  const session = state.sessions.at(-1);
  state = action(
    state,
    { type: "CANCEL_SESSION", memberId: "m-amelia", bookingId: session.id, ledgerId: "L-REFUND-1" },
    session.start - 5 * HOUR,
  );
  assert.equal(getBalance(state, "m-amelia"), 10);
  assert.equal(state.ledger.at(-1).amount, 3);
  assert.equal(state.sessions.at(-1).forfeited, 0);
  assert.ok(getOpenSlots(state, state.offers.find((offer) => offer.id === "o-react"), NOW).some((slot) => slot.id === "s-react-3"));
  assertCreditInvariant(state);
});

test("8. cancelling 1 hour before a 3-credit session refunds floor(3/2)", () => {
  let state = action(fresh(), booking("m-amelia", "o-react", "s-react-2"));
  const session = state.sessions.at(-1);
  state = action(
    state,
    { type: "CANCEL_SESSION", memberId: "m-amelia", bookingId: session.id, ledgerId: "L-REFUND-2" },
    session.start - HOUR,
  );
  assert.equal(state.ledger.at(-1).amount, 1);
  assert.equal(state.sessions.at(-1).forfeited, 2);
  assert.equal(getBalance(state, "m-amelia"), 8);
  assertCreditInvariant(state);
});

test("9. a Completed session cannot be cancelled", () => {
  assertRuleError(
    () => action(fresh(), { type: "CANCEL_SESSION", memberId: "m-noah", bookingId: "SS-2410", ledgerId: "L-X" }),
    /Only Booked sessions/,
  );
});

test("10. a mentor cannot complete a session before it starts", () => {
  assertRuleError(
    () => action(fresh(), { type: "COMPLETE_SESSION", memberId: "m-zara", bookingId: "SS-2412", ledgerId: "L-X" }),
    /after it has started/,
  );
});

test("11. completing after start credits the mentor and adds an earning entry", () => {
  const state = action(
    fresh(),
    { type: "COMPLETE_SESSION", memberId: "m-amelia", bookingId: "SS-2413", ledgerId: "L-EARN-1" },
  );
  assert.equal(state.sessions.find((session) => session.id === "SS-2413").status, "Completed");
  assert.equal(state.ledger.at(-1).type, "earning");
  assert.equal(state.ledger.at(-1).amount, 1);
  assert.equal(getBalance(state, "m-amelia"), 11);
  assertCreditInvariant(state);
});

test("12. a session can only be rated once", () => {
  let state = action(
    fresh(),
    { type: "RATE_SESSION", memberId: "m-noah", bookingId: "SS-2411", rating: 4 },
  );
  assert.equal(state.sessions.find((session) => session.id === "SS-2411").rating, 4);
  assert.equal(getOfferRating(state, "o-illustration"), 4);
  assertRuleError(
    () => action(state, { type: "RATE_SESSION", memberId: "m-noah", bookingId: "SS-2411", rating: 5 }),
    /already rated/,
  );
});

test("cancelling after start records a zero refund and forfeits the full cost", () => {
  let state = action(fresh(), booking("m-noah", "o-guitar", "s-guitar-2"));
  const session = state.sessions.at(-1);
  state = action(
    state,
    { type: "CANCEL_SESSION", memberId: "m-noah", bookingId: session.id, ledgerId: "L-ZERO-REFUND" },
    session.start,
  );
  assert.equal(state.ledger.at(-1).amount, 0);
  assert.equal(state.sessions.at(-1).forfeited, 1);
  assertCreditInvariant(state);
});

test("13. an offer with no slot is rejected", () => {
  assertRuleError(
    () =>
      action(fresh(), {
        type: "CREATE_OFFER",
        memberId: "m-amelia",
        offerId: "O-NONE",
        title: "Learn something",
        category: "Coding",
        level: "Beginner",
        duration: 30,
        cost: 1,
        slots: [],
      }),
    /at least one/,
  );
});

test("booking a past unbooked slot is blocked", () => {
  const state = fresh();
  state.offers.find((offer) => offer.id === "o-react").slots.push({
    id: "s-react-expired",
    start: NOW - HOUR,
  });
  assertRuleError(
    () => action(state, booking("m-amelia", "o-react", "s-react-expired")),
    /in the past/,
  );
});

test("creating offers rejects past and overlapping mentor slots", () => {
  const offer = {
    type: "CREATE_OFFER",
    memberId: "m-zara",
    offerId: "O-OVERLAP",
    title: "A new valid title",
    category: "Coding",
    level: "Beginner",
    duration: 30,
    cost: 1,
  };
  assertRuleError(
    () => action(fresh(), { ...offer, slots: [{ id: "S-PAST", start: NOW - 1 }] }),
    /future/,
  );
  assertRuleError(
    () => action(fresh(), { ...offer, slots: [{ id: "S-OVERLAP", start: NOW + 28.5 * HOUR }] }),
    /overlap another time/,
  );
  assertRuleError(
    () => action(fresh(), { ...offer, slots: [{ id: "S-INVALID-CATEGORY", start: NOW + HOUR }], category: "Not a category" }),
    /valid offer category/,
  );
  assertRuleError(
    () => action(fresh(), { ...offer, slots: [{ id: "S-DECIMAL-COST", start: NOW + HOUR }], cost: 2.5 }),
    /whole number from 1 to 5/,
  );
  assertRuleError(
    () => action(fresh(), { ...offer, slots: [{ id: "S-OUT-OF-RANGE", start: NOW + HOUR }], cost: 6 }),
    /whole number from 1 to 5/,
  );
  assertRuleError(
    () => action(fresh(), { ...offer, title: "  ", slots: [{ id: "S-BLANK-TITLE", start: NOW + HOUR }] }),
    /title/,
  );
});

test("ledger CSV quotes fields containing commas and quotes", () => {
  const csv = buildLedgerCsv([
    {
      createdAt: NOW,
      type: "booking",
      amount: -2,
      skill: 'Design, "in practice"',
      bookingId: "SS-CSV-1",
    },
  ]);
  assert.equal(
    csv,
    `date,type,amount,skill,bookingId\r\n${new Date(NOW).toISOString()},booking,-2,"Design, ""in practice""",SS-CSV-1`,
  );
});

test("the first action against empty storage saves only the validated result", async () => {
  class CountingStorage {
    value = null;
    writes = 0;
    getItem() { return this.value; }
    setItem(_key, value) { this.value = String(value); this.writes += 1; }
  }
  const storage = new CountingStorage();
  const locks = { request: async (_name, _options, task) => task() };
  const originalNow = Date.now;
  Date.now = () => NOW;
  try {
    const result = await transactAction(
      booking("m-amelia", "o-react", "s-react-2"),
      { storage, locks },
    );
    assert.equal(getBalance(result, "m-amelia"), 7);
    assert.equal(storage.writes, 1);
  } finally {
    Date.now = originalNow;
  }
});

test("v1 saved data migrates without losing activity and adds the 1-hour demo slot", () => {
  class MemoryStorage {
    values = new Map();
    writes = 0;
    getItem(key) { return this.values.get(key) ?? null; }
    setItem(key, value) {
      this.values.set(key, String(value));
      this.writes += 1;
    }
  }
  const storage = new MemoryStorage();
  const legacy = fresh();
  legacy.version = 1;
  const react = legacy.offers.find((offer) => offer.id === "o-react");
  react.slots = react.slots
    .filter((slot) => slot.id !== "s-react-4")
    .map((slot) => ({
      ...slot,
      start: slot.id === "s-react-2" ? NOW + 5 * HOUR :
        slot.id === "s-react-3" ? NOW + 46 * HOUR :
          slot.start,
    }));
  storage.setItem(STORAGE_KEY, JSON.stringify(legacy));
  const writesBeforeMigration = storage.writes;

  const migrated = loadState(storage, NOW);
  assert.equal(migrated.version, 2);
  assert.equal(migrated.sessions.length, legacy.sessions.length);
  assert.equal(migrated.ledger.length, legacy.ledger.length);
  assert.equal(
    migrated.offers.find((offer) => offer.id === "o-react").slots.find((slot) => slot.id === "s-react-early").start,
    NOW + HOUR,
  );
  assert.equal(storage.writes, writesBeforeMigration + 1);
  loadState(storage, NOW);
  assert.equal(storage.writes, writesBeforeMigration + 1);
});

test("a click validates time against the clock after the saved page time", async () => {
  class MemoryStorage {
    values = new Map();
    getItem(key) { return this.values.get(key) ?? null; }
    setItem(key, value) { this.values.set(key, String(value)); }
  }
  const storage = new MemoryStorage();
  const locks = { request: async (_name, _options, task) => task() };
  loadState(storage, NOW);
  const originalNow = Date.now;
  Date.now = () => NOW + 2 * HOUR;
  try {
    await assert.rejects(
      transactAction(booking("m-amelia", "o-react", "s-react-2"), { storage, locks }),
      /in the past/,
    );
  } finally {
    Date.now = originalNow;
  }
});

test("two booking requests for one slot can only charge the learner once", async () => {
  class MemoryStorage {
    values = new Map();
    getItem(key) { return this.values.get(key) ?? null; }
    setItem(key, value) { this.values.set(key, String(value)); }
  }
  class SerialLocks {
    tail = Promise.resolve();
    request(_name, _options, task) {
      const result = this.tail.then(task);
      this.tail = result.catch(() => {});
      return result;
    }
  }
  const storage = new MemoryStorage();
  const locks = new SerialLocks();
  loadState(storage, NOW);
  const originalNow = Date.now;
  Date.now = () => NOW;
  try {
    const results = await Promise.allSettled([
      transactAction(
        booking("m-amelia", "o-react", "s-react-3", "SS-DOUBLE-1", "L-DOUBLE-1"),
        { storage, locks },
      ),
      transactAction(
        booking("m-amelia", "o-react", "s-react-3", "SS-DOUBLE-2", "L-DOUBLE-2"),
        { storage, locks },
      ),
    ]);
    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(results.filter((result) => result.status === "rejected").length, 1);
    const refreshed = loadState(storage, NOW);
    assert.equal(refreshed.sessions.filter((session) => session.slotId === "s-react-3").length, 1);
    assert.equal(refreshed.ledger.filter((entry) => entry.bookingId.startsWith("SS-DOUBLE-")).length, 1);
    assert.equal(getBalance(refreshed, "m-amelia"), 7);
  } finally {
    Date.now = originalNow;
  }
});

test("two completion requests for one session can only pay the mentor once", async () => {
  class MemoryStorage {
    values = new Map();
    getItem(key) { return this.values.get(key) ?? null; }
    setItem(key, value) { this.values.set(key, String(value)); }
  }
  class SerialLocks {
    tail = Promise.resolve();
    request(_name, _options, task) {
      const result = this.tail.then(task);
      this.tail = result.catch(() => {});
      return result;
    }
  }
  const storage = new MemoryStorage();
  const locks = new SerialLocks();
  loadState(storage, NOW);
  const originalNow = Date.now;
  Date.now = () => NOW;
  try {
    const results = await Promise.allSettled([
      transactAction(
        { type: "COMPLETE_SESSION", memberId: "m-amelia", bookingId: "SS-2413", ledgerId: "L-DOUBLE-1" },
        { storage, locks },
      ),
      transactAction(
        { type: "COMPLETE_SESSION", memberId: "m-amelia", bookingId: "SS-2413", ledgerId: "L-DOUBLE-2" },
        { storage, locks },
      ),
    ]);
    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(results.filter((result) => result.status === "rejected").length, 1);
    const refreshed = loadState(storage, NOW);
    assert.equal(refreshed.ledger.filter((entry) => entry.bookingId === "SS-2413" && entry.type === "earning").length, 1);
    assert.equal(getBalance(refreshed, "m-amelia"), 11);
  } finally {
    Date.now = originalNow;
  }
});

test("14. refresh restores balances, bookings, ratings and created offers", async () => {
  class MemoryStorage {
    values = new Map();
    getItem(key) { return this.values.get(key) ?? null; }
    setItem(key, value) { this.values.set(key, String(value)); }
  }
  class SerialLocks {
    tail = Promise.resolve();
    request(_name, _options, task) {
      const result = this.tail.then(task);
      this.tail = result.catch(() => {});
      return result;
    }
  }
  const storage = new MemoryStorage();
  const locks = new SerialLocks();
  const state = loadState(storage, NOW);
  assert.equal(state.version, 2);

  const originalNow = Date.now;
  Date.now = () => NOW;
  try {
    const bookings = await Promise.allSettled([
      transactAction(booking("m-amelia", "o-react", "s-react-2", "SS-PERSIST-1", "L-PERSIST-1"), { storage, locks }),
      transactAction(booking("m-amelia", "o-react", "s-react-2", "SS-PERSIST-2", "L-PERSIST-2"), { storage, locks }),
    ]);
    assert.equal(bookings.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(bookings.filter((result) => result.status === "rejected").length, 1);
    await transactAction(
      {
        type: "CREATE_OFFER",
        memberId: "m-amelia",
        offerId: "O-PERSIST-1",
        title: "A new saved skill",
        category: "Coding",
        level: "Beginner",
        duration: 30,
        cost: 1,
        slots: [{ id: "S-PERSIST-1", start: NOW + 155 * HOUR }],
      },
      { storage, locks },
    );
    await transactAction(
      { type: "RATE_SESSION", memberId: "m-noah", bookingId: "SS-2411", rating: 4 },
      { storage, locks },
    );
  } finally {
    Date.now = originalNow;
  }

  const refreshed = loadState(storage, NOW);
  assert.equal(getBalance(refreshed, "m-amelia"), 7);
  assert.ok(refreshed.sessions.some((session) => session.id === "SS-PERSIST-1"));
  assert.equal(refreshed.sessions.find((session) => session.id === "SS-2411").rating, 4);
  assert.ok(refreshed.offers.some((offer) => offer.id === "O-PERSIST-1"));
  assertCreditInvariant(refreshed);
  assert.equal(storage.values.get(STORAGE_KEY) !== undefined, true);
});
