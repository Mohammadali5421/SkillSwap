import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  BookOpen,
  CalendarDays,
  ChevronDown,
  Clock3,
  GraduationCap,
  Moon,
  Plus,
  RotateCcw,
  Search,
  ShoppingBag,
  Star,
  Sun,
  WalletCards,
  X,
} from "lucide-react";
import {
  CATEGORIES,
  getBalance,
  getOpenSlots,
  getOfferRating,
  LEVELS,
} from "./rules.js";
import { loadState, resetDemo, transactAction, STORAGE_KEY } from "./storage.js";
import { downloadLedgerCsv } from "./csv.js";

const NAV_ITEMS = [
  { id: "marketplace", label: "Marketplace", icon: ShoppingBag },
  { id: "wallet", label: "Wallet", icon: WalletCards },
  { id: "sessions", label: "My sessions", icon: CalendarDays },
  { id: "mentor", label: "Mentor desk", icon: GraduationCap },
];

function makeId(prefix) {
  const randomPart =
    globalThis.crypto?.randomUUID?.().replaceAll("-", "").slice(0, 10) ??
    Math.random().toString(36).slice(2, 12);
  return `${prefix}-${Date.now().toString(36)}-${randomPart}`.toUpperCase();
}

function formatDate(timestamp, options = {}) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    ...options,
  }).format(new Date(timestamp));
}

function formatAmount(amount) {
  return `${amount > 0 ? "+" : ""}${amount}`;
}

function localDateTimeValue(timestamp) {
  const date = new Date(timestamp);
  const local = new Date(timestamp - date.getTimezoneOffset() * 60 * 1000);
  return local.toISOString().slice(0, 16);
}

function datetimeLocalToTimestamp(value) {
  return new Date(value).getTime();
}

function Avatar({ member, small = false }) {
  return (
    <span className={`avatar${small ? " avatar-small" : ""}`} aria-hidden="true">
      {member.initials}
    </span>
  );
}

function BalancePill({ balance }) {
  return (
    <span className="credit-pill" aria-label={`${balance} credits available`}>
      <WalletCards size={17} aria-hidden="true" /> <strong>{balance}</strong> credits
    </span>
  );
}

function EmptyState({ icon: Icon = BookOpen, title, children, action }) {
  return (
    <div className="empty-state">
      <span className="empty-icon" aria-hidden="true"><Icon size={22} /></span>
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

function App() {
  const [state, setState] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [theme, setTheme] = useState("light");
  const [memberId, setMemberId] = useState("m-amelia");
  const [activeView, setActiveView] = useState("marketplace");
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [startupError, setStartupError] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const [marketplaceGeneration, setMarketplaceGeneration] = useState(0);

  useEffect(() => {
    try {
      setState(loadState());
    } catch (error) {
      setStartupError(error.message);
    }

    const handleStorage = (event) => {
      if (event.key !== STORAGE_KEY && event.key !== null) return;
      try {
        setState(loadState());
        setStartupError("");
      } catch (error) {
        setStartupError(error.message);
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const member = state?.members.find((item) => item.id === memberId) ?? state?.members[0];
  const balance = state && member ? getBalance(state, member.id) : 0;

  async function perform(action, successMessage) {
    setBusy(true);
    setNotice(null);
    try {
      const latest = await transactAction(action);
      setState(latest);
      setStartupError("");
      setNotice({ type: "success", text: successMessage(latest) });
      return true;
    } catch (error) {
      setNotice({ type: "error", text: error.message || "That action could not be completed." });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleReset() {
    setBusy(true);
    try {
      const initial = await resetDemo();
      setState(initial);
      setStartupError("");
      setMemberId("m-amelia");
      setActiveView("marketplace");
      setMarketplaceGeneration((generation) => generation + 1);
      setConfirmReset(false);
      setNotice({ type: "success", text: "Demo data reset. You're back in the marketplace." });
    } catch (error) {
      setNotice({ type: "error", text: error.message || "The demo could not be reset." });
    } finally {
      setBusy(false);
    }
  }

  if (startupError && !state) {
    return (
      <main className="startup-error">
        <div className="startup-error-card">
          <div className="brand-mark">S</div>
          <p className="eyebrow">SkillSwap</p>
          <h1>We couldn't load your demo.</h1>
          <p>{startupError}</p>
          <button className="button button-primary" type="button" onClick={handleReset} disabled={busy}>
            Reset demo data
          </button>
        </div>
      </main>
    );
  }

  if (!state || !member) {
    return <main className="loading-screen" aria-label="Loading SkillSwap"><span className="spinner" /></main>;
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <nav className="main-nav" aria-label="Main navigation">
          <div className="sidebar-label">Menu</div>
          {NAV_ITEMS.map((item) => (
            <button
              className={`nav-item${activeView === item.id ? " active" : ""}`}
              key={item.id}
              title={item.label}
              aria-label={item.label}
              type="button"
              onClick={() => {
                setActiveView(item.id);
                setNotice(null);
              }}
              aria-current={activeView === item.id ? "page" : undefined}
            >
              <span className="nav-icon" aria-hidden="true"><item.icon size={19} strokeWidth={2} /></span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button
            className="reset-button"
            type="button"
            title="Reset demo"
            aria-label="Reset demo"
            onClick={() => {
              setConfirmReset(true);
              setNotice(null);
            }}
          >
            <RotateCcw size={17} aria-hidden="true" />
            <span>Reset demo</span>
          </button>
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <a className="topbar-brand" href="#marketplace-title" onClick={() => setActiveView("marketplace")}>
            <span className="brand-mark">S</span>
            <span>SkillSwap</span>
          </a>
          <div className="roll-call">
            <span>Roll No:</span>
            <strong>[YOUR ROLL NUMBER]</strong>
          </div>
          <div className="topbar-spacer" />
          <div className="topbar-controls">
            <label className="member-switcher">
              <span className="switcher-label">Member</span>
              <Avatar member={member} />
              <select
                aria-label="Switch member"
                value={member.id}
                onChange={(event) => {
                  setMemberId(event.target.value);
                  setNotice(null);
                }}
              >
                {state.members.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
              <ChevronDown className="select-chevron" size={15} aria-hidden="true" />
            </label>
            <div className="topbar-balance" aria-live="polite" aria-atomic="true">
              <BalancePill balance={balance} />
            </div>
            <button
              className="theme-toggle"
              type="button"
              aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
              aria-pressed={theme === "dark"}
              onClick={() => setTheme((current) => current === "light" ? "dark" : "light")}
            >
              {theme === "light"
                ? <Moon size={18} aria-hidden="true" />
                : <Sun size={18} aria-hidden="true" />}
            </button>
            <button
              className="mobile-reset"
              type="button"
              aria-label="Reset demo"
              title="Reset demo"
              onClick={() => {
                setConfirmReset(true);
                setNotice(null);
              }}
            >
              <RotateCcw size={18} aria-hidden="true" />
            </button>
          </div>
        </header>

        <nav className="mobile-nav" aria-label="Mobile main navigation">
          {NAV_ITEMS.map((item) => (
            <button
              className={`mobile-nav-item${activeView === item.id ? " active" : ""}`}
              key={item.id}
              type="button"
              onClick={() => {
                setActiveView(item.id);
                setNotice(null);
              }}
              aria-current={activeView === item.id ? "page" : undefined}
            >
              <span aria-hidden="true"><item.icon size={19} strokeWidth={2} /></span>
              {item.label}
            </button>
          ))}
        </nav>

        <main className="page-content" aria-busy={busy}>
          {confirmReset && (
            <div className="reset-confirm" role="alert">
              <div>
                <strong>Reset all demo activity?</strong>
                <span>This replaces the saved offers, sessions, and ledger with the original demo.</span>
              </div>
              <div className="reset-actions">
                <button className="button button-danger" type="button" onClick={handleReset} disabled={busy}>
                  Yes, reset demo
                </button>
                <button className="button button-quiet" type="button" onClick={() => setConfirmReset(false)}>
                  Keep my data
                </button>
              </div>
            </div>
          )}

          {notice && (
            <div className={`notice notice-${notice.type}`} role={notice.type === "error" ? "alert" : "status"}>
              <span aria-hidden="true">{notice.type === "success" ? "✓" : "!"}</span>
              <p>{notice.text}</p>
              <button type="button" aria-label="Dismiss message" onClick={() => setNotice(null)}>×</button>
            </div>
          )}
          {busy && (
            <div className="notice notice-loading" role="status" aria-live="polite">
              <span className="spinner spinner-small" aria-hidden="true" />
              <p>Saving your update…</p>
            </div>
          )}

          {activeView === "marketplace" && (
            <Marketplace
              key={marketplaceGeneration}
              state={state}
              member={member}
              now={now}
              busy={busy}
              onNavigate={setActiveView}
              onBook={(offer, slot) =>
                perform(
                  {
                    type: "BOOK_SLOT",
                    memberId: member.id,
                    offerId: offer.id,
                    slotId: slot.id,
                    bookingId: makeId("SS"),
                    ledgerId: makeId("L"),
                  },
                  (latest) => `Session booked! Your booking ID is ${latest.sessions.at(-1).id}.`,
                )
              }
            />
          )}
          {activeView === "wallet" && (
            <Wallet state={state} member={member} balance={balance} onNavigate={setActiveView} />
          )}
          {activeView === "sessions" && (
            <Sessions
              state={state}
              member={member}
              now={now}
              busy={busy}
              onNavigate={setActiveView}
              onCancel={(session) =>
                perform(
                  { type: "CANCEL_SESSION", memberId: member.id, bookingId: session.id, ledgerId: makeId("L") },
                  (latest) => {
                    const updated = latest.sessions.find((item) => item.id === session.id);
                    return `Session cancelled. ${updated.cost - updated.forfeited} credit${updated.cost - updated.forfeited === 1 ? "" : "s"} refunded.`;
                  },
                )
              }
              onRate={(session, rating) =>
                perform(
                  { type: "RATE_SESSION", memberId: member.id, bookingId: session.id, rating },
                  () => "Thanks for sharing your rating.",
                )
              }
            />
          )}
          {activeView === "mentor" && (
            <MentorDesk
              state={state}
              member={member}
              now={now}
              busy={busy}
              onCreate={(offer) =>
                perform(
                  { ...offer, type: "CREATE_OFFER", memberId: member.id, offerId: makeId("O") },
                  () => "Your offer is live on the marketplace.",
                )
              }
              onComplete={(session) =>
                perform(
                  { type: "COMPLETE_SESSION", memberId: member.id, bookingId: session.id, ledgerId: makeId("L") },
                  () => "Session completed. Credits have been added to your wallet.",
                )
              }
            />
          )}

          <footer className="page-footer">
            <span>Built on shared knowledge, not money.</span>
            <span>SkillSwap <span aria-hidden="true">✦</span> Student-powered</span>
          </footer>
        </main>
      </div>
    </div>
  );
}

function Marketplace({ state, member, now, busy, onBook, onNavigate }) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All categories");
  const [level, setLevel] = useState("All levels");
  const [sort, setSort] = useState("featured");

  const offers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return state.offers
      .filter((offer) => {
        const mentor = state.members.find((item) => item.id === offer.mentorId);
        const matchesQuery =
          !query ||
          offer.title.toLowerCase().includes(query) ||
          mentor?.name.toLowerCase().includes(query);
        return (
          matchesQuery &&
          (category === "All categories" || offer.category === category) &&
          (level === "All levels" || offer.level === level)
        );
      })
      .sort((first, second) => {
        if (sort === "cost-low") return first.cost - second.cost || first.title.localeCompare(second.title);
        if (sort === "cost-high") return second.cost - first.cost || first.title.localeCompare(second.title);
        if (sort === "rating") {
          return (
            (getOfferRating(state, second.id) ?? -1) -
            (getOfferRating(state, first.id) ?? -1)
          );
        }
        return first.title.localeCompare(second.title);
      });
  }, [state, search, category, level, sort]);

  const openCount = state.offers.reduce(
    (total, offer) => total + getOpenSlots(state, offer, now).length,
    0,
  );

  return (
    <>
      <ViewHeading
        id="marketplace-title"
        eyebrow="Learn together"
        title="Marketplace"
        description={`${openCount} upcoming session slots across ${state.offers.length} student offers.`}
        action={
          <button className="button button-secondary" type="button" onClick={() => onNavigate("sessions")}>
            My sessions <ArrowRight size={17} aria-hidden="true" />
          </button>
        }
      />
      <section className="market-section" aria-label="Skill offers">
        <div className="filter-bar">
          <label className="search-field">
            <Search size={18} aria-hidden="true" />
            <span className="sr-only">Search by skill or mentor</span>
            <input
              type="search"
              placeholder="Search a skill or mentor..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <label className="filter-select">
            <span className="sr-only">Filter by category</span>
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              <option>All categories</option>
              {CATEGORIES.map((item) => <option key={item}>{item}</option>)}
            </select>
            <ChevronDown size={15} aria-hidden="true" />
          </label>
          <label className="filter-select">
            <span className="sr-only">Filter by level</span>
            <select value={level} onChange={(event) => setLevel(event.target.value)}>
              <option>All levels</option>
              {LEVELS.map((item) => <option key={item}>{item}</option>)}
            </select>
            <ChevronDown size={15} aria-hidden="true" />
          </label>
          <label className="filter-select sort-select">
            <span className="sr-only">Sort offers</span>
            <select value={sort} onChange={(event) => setSort(event.target.value)}>
              <option value="featured">Sort: Featured</option>
              <option value="cost-low">Cost: low to high</option>
              <option value="cost-high">Cost: high to low</option>
              <option value="rating">Rating: high to low</option>
            </select>
            <ChevronDown size={15} aria-hidden="true" />
          </label>
        </div>

        {offers.length === 0 ? (
          <EmptyState
            title="No offers match those filters"
            icon={Search}
            action={
              <button
                className="button button-secondary"
                type="button"
                onClick={() => {
                  setSearch("");
                  setCategory("All categories");
                  setLevel("All levels");
                  setSort("featured");
                }}
              >
                Clear filters
              </button>
            }
          >
            Adjust your search or filters to find another skill to learn.
          </EmptyState>
        ) : (
          <div className="offer-grid">
            {offers.map((offer, index) => (
              <OfferCard
                key={offer.id}
                offer={offer}
                index={index}
                state={state}
                now={now}
                busy={busy}
                onBook={onBook}
              />
            ))}
          </div>
        )}
      </section>
      <DiscoveryPanels state={state} member={member} now={now} busy={busy} onBook={onBook} />
    </>
  );
}

function OfferCard({ offer, index, state, now, busy, onBook }) {
  const mentor = state.members.find((item) => item.id === offer.mentorId);
  const openSlots = getOpenSlots(state, offer, now);
  const slots = [...offer.slots].sort((a, b) => a.start - b.start);
  const [selectedSlotId, setSelectedSlotId] = useState(
    () => openSlots[0]?.id ?? slots[0]?.id ?? "",
  );
  const rating = getOfferRating(state, offer.id);

  return (
    <article className="offer-card">
      <div className={`offer-art offer-art-${index % 4}`} aria-hidden="true">
        <span className="offer-art-symbol">{["✳", "◈", "⌘", "✦"][index % 4]}</span>
        <span className="offer-category-art">{offer.category}</span>
      </div>
      <div className="offer-card-body">
        <div className="offer-tags">
          <span className="category-tag">{offer.category}</span>
          <span className="level-tag">{offer.level}</span>
        </div>
        <h2>{offer.title}</h2>
        <div className="mentor-line">
          <Avatar member={mentor} small />
          <span>with <strong>{mentor.name}</strong></span>
        </div>
        <div className="offer-meta">
          <span><Clock3 size={15} aria-hidden="true" /> {offer.duration} min</span>
          <span><Star size={15} aria-hidden="true" /> {rating === null ? "New" : rating.toFixed(1)}</span>
          <span className="offer-cost"><strong>{offer.cost}</strong> credits</span>
        </div>
        <div className="slot-section">
          <div className="slot-heading">
            <span>Available slots</span>
            <span className="open-count">{openSlots.length} open</span>
          </div>
          {openSlots.length === 0 ? (
            <button className="fully-booked" type="button" disabled>
              Fully Booked
            </button>
          ) : (
            <div className="slot-picker">
              <label className="slot-select-label" htmlFor={`slot-${offer.id}`}>Choose a time</label>
              <div className="filter-select slot-select">
                <select
                  id={`slot-${offer.id}`}
                  value={selectedSlotId}
                  onChange={(event) => setSelectedSlotId(event.target.value)}
                >
                  {slots.map((slot) => {
                    const taken = state.sessions.some(
                      (session) =>
                        session.offerId === offer.id &&
                        session.slotId === slot.id &&
                        session.status !== "Cancelled",
                    );
                    const status = taken ? "Taken" : slot.start <= now ? "Past" : "Open";
                    return (
                      <option key={slot.id} value={slot.id}>
                        {formatDate(slot.start)} · {status}
                      </option>
                    );
                  })}
                </select>
                <ChevronDown size={15} aria-hidden="true" />
              </div>
              <button
                className="button button-primary book-button"
                type="button"
                disabled={busy}
                onClick={() => {
                  const slot = offer.slots.find((item) => item.id === selectedSlotId);
                  if (slot) onBook(offer, slot);
                }}
              >
                Book <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

function DiscoveryPanels({ state, member, now, busy, onBook }) {
  const bookedCategories = new Set(
    state.sessions
      .filter((session) => session.learnerId === member.id && session.status !== "Cancelled")
      .map((session) => state.offers.find((offer) => offer.id === session.offerId)?.category)
      .filter(Boolean),
  );
  const recommendations = state.offers
    .filter((offer) => offer.mentorId !== member.id && bookedCategories.has(offer.category))
    .filter((offer) => getOpenSlots(state, offer, now).length > 0)
    .slice(0, 3);

  const mentorRankings = state.members
    .map((mentor) => {
      const completed = state.sessions.filter(
        (session) => session.mentorId === mentor.id && session.status === "Completed",
      );
      const ratings = completed.map((session) => session.rating).filter(Number.isInteger);
      return {
        mentor,
        sessions: completed.length,
        rating: ratings.length
          ? ratings.reduce((sum, value) => sum + value, 0) / ratings.length
          : null,
      };
    })
    .filter((item) => item.sessions > 0)
    .sort((a, b) => b.sessions - a.sessions || (b.rating ?? 0) - (a.rating ?? 0))
    .slice(0, 3);

  return (
    <section className="discovery-grid" aria-label="SkillSwap community picks">
      <div className="discovery-panel">
        <div className="discovery-heading">
          <div><p className="eyebrow">A good next step</p><h2>Picked for you.</h2></div>
          <span className="discovery-heading-icon" aria-hidden="true">✦</span>
        </div>
        {bookedCategories.size === 0 ? (
          <p className="discovery-empty">Book your first session and we'll suggest skills from the same categories.</p>
        ) : recommendations.length === 0 ? (
          <p className="discovery-empty">No open sessions in your booked categories right now. Check back soon.</p>
        ) : (
          <div className="recommendation-list">
            {recommendations.map((offer) => {
              const mentor = state.members.find((item) => item.id === offer.mentorId);
              const slot = getOpenSlots(state, offer, now)[0];
              return (
                <article className="recommendation-item" key={offer.id}>
                  <div className="recommendation-icon" aria-hidden="true">{offer.category.slice(0, 1)}</div>
                  <div className="recommendation-copy">
                    <strong>{offer.title}</strong>
                    <span>{offer.category} · {mentor.name} · {offer.cost} credits</span>
                  </div>
                  <span className="recommendation-rating">{getOfferRating(state, offer.id)?.toFixed(1) ?? "New"} ★</span>
                  <button className="recommendation-book" type="button" disabled={busy} onClick={() => onBook(offer, slot)}>Book</button>
                </article>
              );
            })}
          </div>
        )}
      </div>
      <div className="discovery-panel leaderboard-panel">
        <div className="discovery-heading">
          <div><p className="eyebrow">Campus kudos</p><h2>Top mentors.</h2></div>
          <span className="discovery-heading-icon" aria-hidden="true">✳</span>
        </div>
        {mentorRankings.length === 0 ? (
          <p className="discovery-empty">The leaderboard will appear after students complete their first sessions.</p>
        ) : (
          <ol className="leaderboard-list">
            {mentorRankings.map((item, index) => (
              <li key={item.mentor.id}>
                <span className="leaderboard-rank">{String(index + 1).padStart(2, "0")}</span>
                <Avatar member={item.mentor} small />
                <span className="leaderboard-name"><strong>{item.mentor.name}</strong><small>{item.sessions} completed {item.sessions === 1 ? "session" : "sessions"}</small></span>
                <span className="leaderboard-rating">{item.rating === null ? "New" : item.rating.toFixed(1)} <span aria-hidden="true">★</span></span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

function Wallet({ state, member, balance, onNavigate }) {
  const entries = state.ledger
    .filter((entry) => entry.memberId === member.id)
    .sort((a, b) => b.createdAt - a.createdAt);
  const labels = { booking: "Session booking", refund: "Cancellation refund", earning: "Teaching earned" };
  return (
    <section className="workspace-view" aria-labelledby="wallet-title">
      <ViewHeading
        id="wallet-title"
        eyebrow="Your time, in balance"
        title="Wallet"
        description="A clear record of every credit earned, spent and refunded."
        action={
          <button
            className="button button-secondary"
            type="button"
            disabled={entries.length === 0}
            onClick={() => downloadLedgerCsv(entries, member.name)}
          >
            <ArrowDownToLine size={17} aria-hidden="true" /> Export ledger
          </button>
        }
      />
      <div className="wallet-summary">
        <div className="wallet-orb" aria-hidden="true"><WalletCards size={26} /></div>
        <div>
          <span className="summary-label">Available balance</span>
          <strong>{balance}<small> credits</small></strong>
          <span className="summary-caption">Includes your 10 starting credits</span>
        </div>
      </div>
      <div className="subsection-heading">
        <div><h2>Credit ledger</h2><p>{entries.length} {entries.length === 1 ? "entry" : "entries"} · newest first</p></div>
      </div>
      {entries.length === 0 ? (
        <EmptyState
          title="Your ledger is ready"
          icon={WalletCards}
          action={<button className="button button-primary" type="button" onClick={() => onNavigate("marketplace")}>Explore marketplace</button>}
        >
          Book a session or teach a skill to make your first ledger entry.
        </EmptyState>
      ) : (
        <div className="ledger-list">
          {entries.map((entry) => (
            <article className="ledger-row" key={entry.id}>
              <time dateTime={new Date(entry.createdAt).toISOString()}>
                {formatDate(entry.createdAt, { weekday: undefined, year: "numeric" })}
              </time>
              <span className={`ledger-type ledger-${entry.type}`}>{labels[entry.type]}</span>
              <strong className={`ledger-amount${entry.amount >= 0 ? " amount-positive" : " amount-negative"}`}>
                {formatAmount(entry.amount)} <small>cr</small>
              </strong>
              <span className="ledger-skill">{entry.skill}</span>
              <code>{entry.bookingId}</code>
            </article>
          ))}
        </div>
      )}
      <p className="wallet-rule"><WalletCards size={16} aria-hidden="true" /> Your balance equals 10 starting credits plus all ledger entries.</p>
    </section>
  );
}

function Sessions({ state, member, now, busy, onCancel, onRate, onNavigate }) {
  const [view, setView] = useState("list");
  const [statusFilter, setStatusFilter] = useState("All");
  const sessions = state.sessions
    .filter((session) => session.learnerId === member.id)
    .sort((a, b) => a.start - b.start);
  const filteredSessions = statusFilter === "All"
    ? sessions
    : sessions.filter((session) => session.status === statusFilter);
  const nextBookedId = sessions
    .filter((session) => session.status === "Booked" && session.start >= now)
    .sort((a, b) => a.start - b.start)[0]?.id;
  const groupedSessions = filteredSessions.reduce((groups, session) => {
    const label = getSessionDayLabel(session.start, now);
    const group = groups.find((item) => item.label === label);
    if (group) group.sessions.push(session);
    else groups.push({ label, sessions: [session] });
    return groups;
  }, []);

  return (
    <section className="workspace-view" aria-labelledby="sessions-title">
      <ViewHeading
        id="sessions-title"
        eyebrow="Your learning calendar"
        title="My sessions"
        description="See what’s coming up, manage bookings and rate completed sessions."
        action={
          <button className="button button-secondary" type="button" onClick={() => onNavigate("marketplace")}>
            Find a skill <ArrowRight size={17} aria-hidden="true" />
          </button>
        }
      />
      <div className="session-toolbar">
        <div className="session-tabs" role="tablist" aria-label="Filter sessions">
          {["All", "Booked", "Completed", "Cancelled"].map((status) => (
            <button
              key={status}
              type="button"
              role="tab"
              aria-selected={statusFilter === status}
              className={statusFilter === status ? "active" : ""}
              onClick={() => {
                setStatusFilter(status);
                setView("list");
              }}
            >
              {status}
              <span>{status === "All" ? sessions.length : sessions.filter((item) => item.status === status).length}</span>
            </button>
          ))}
        </div>
        <button
          className="calendar-toggle"
          type="button"
          aria-pressed={view === "calendar"}
          onClick={() => setView((current) => current === "list" ? "calendar" : "list")}
        >
          <CalendarDays size={17} aria-hidden="true" /> {view === "calendar" ? "List view" : "Calendar"}
        </button>
      </div>
      {filteredSessions.length === 0 ? (
        <EmptyState
          title={sessions.length === 0 ? "No sessions yet" : `No ${statusFilter.toLowerCase()} sessions`}
          icon={CalendarDays}
          action={<button className="button button-primary" type="button" onClick={() => onNavigate("marketplace")}>Explore marketplace</button>}
        >
          {sessions.length === 0
            ? "Find a skill to learn and your bookings will appear here."
            : "Choose another tab or browse the marketplace for your next session."}
        </EmptyState>
      ) : view === "calendar" ? (
        <CalendarView sessions={filteredSessions} state={state} now={now} />
      ) : (
        <div className="session-groups">
          {groupedSessions.map((group) => (
            <section className="session-group" key={group.label}>
              <h2>{group.label}</h2>
              <div className="session-list">
                {group.sessions.map((session) => (
                  <SessionRow
                    key={session.id}
                    session={session}
                    state={state}
                    now={now}
                    busy={busy}
                    highlighted={session.id === nextBookedId}
                    onCancel={onCancel}
                    onRate={onRate}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}

function getSessionDayLabel(timestamp, now) {
  const sessionDate = new Date(timestamp);
  const today = new Date(now);
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (sessionDate.toDateString() === today.toDateString()) return "Today";
  if (sessionDate.toDateString() === tomorrow.toDateString()) return "Tomorrow";
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(sessionDate);
}

function formatTime(timestamp) {
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(timestamp));
}

function SessionRow({ session, state, now, busy, highlighted, onCancel, onRate, mentorView = false, onComplete }) {
  const offer = state.offers.find((item) => item.id === session.offerId);
  const contactId = mentorView ? session.learnerId : session.mentorId;
  const contact = state.members.find((item) => item.id === contactId);
  const end = session.start + session.duration * 60 * 1000;

  return (
    <article className={`session-row${highlighted ? " session-row-next" : ""}`}>
      <div className="session-time-range">
        <div><span>From</span><strong>{formatTime(session.start)}</strong></div>
        <span className="time-connector" aria-hidden="true" />
        <div><span>To</span><strong>{formatTime(end)}</strong></div>
      </div>
      <div className="session-skill">
        <h3>{offer?.title ?? "Skill session"}</h3>
        <p>{mentorView ? "Learner" : "Mentor"}: <strong>{contact?.name ?? "Student"}</strong></p>
        <div className="session-tags">
          <span>{offer?.category ?? "Skill"}</span>
          <span>{session.duration} min</span>
          <span>{session.cost} credits</span>
        </div>
      </div>
      <div className="session-booking">
        <span>Booking ID</span>
        <code>{session.id}</code>
      </div>
      <div className="session-status-column">
        <span className={`status-badge status-${session.status.toLowerCase()}`}>{session.status}</span>
        {session.status === "Cancelled" && (
          <small>{session.cost - session.forfeited} refunded · {session.forfeited} forfeited</small>
        )}
        {session.rating !== null && !mentorView && <small>Rated {session.rating} of 5</small>}
      </div>
      <div className="session-row-actions">
        {mentorView ? (
          session.status === "Booked" && (
            <button className="button button-primary" type="button" disabled={busy} onClick={() => onComplete(session)}>
              Mark completed
            </button>
          )
        ) : (
          <>
            <button className="button button-danger-soft" type="button" disabled={busy} onClick={() => onCancel(session)}>
              Cancel
            </button>
            <div className="rating-buttons" role="group" aria-label={`Rate ${offer?.title ?? "session"}`}>
              {[1, 2, 3, 4, 5].map((rating) => (
                <button
                  type="button"
                  key={rating}
                  disabled={busy}
                  onClick={() => onRate(session, rating)}
                  aria-label={`Rate ${rating} out of 5`}
                  title={`Rate ${rating} out of 5`}
                >
                  <Star size={16} fill={session.rating !== null && rating <= session.rating ? "currentColor" : "none"} />
                </button>
              ))}
            </div>
          </>
        )}
        {session.status === "Booked" && !mentorView && session.start - now < 2 * 60 * 60 * 1000 && (
          <span className="refund-hint">50% refund within 2 hours of start.</span>
        )}
      </div>
    </article>
  );
}

function CalendarView({ sessions, state, now }) {
  const [month, setMonth] = useState(() => {
    const today = new Date(now);
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });
  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((firstDay + daysInMonth) / 7) * 7 }, (_, index) => {
    const day = index - firstDay + 1;
    return day > 0 && day <= daysInMonth ? day : null;
  });
  const sessionsByDay = new Map();
  for (const session of sessions) {
    const date = new Date(session.start);
    if (date.getFullYear() !== month.getFullYear() || date.getMonth() !== month.getMonth()) continue;
    const day = date.getDate();
    sessionsByDay.set(day, [...(sessionsByDay.get(day) ?? []), session]);
  }
  const monthLabel = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(month);

  return (
    <div className="calendar-panel">
      <div className="calendar-toolbar">
        <div><h2>{monthLabel}</h2><p>{sessions.length} sessions in your learning history</p></div>
        <div className="calendar-navigation">
          <button type="button" aria-label="Previous month" onClick={() => setMonth((date) => new Date(date.getFullYear(), date.getMonth() - 1, 1))}>‹</button>
          <button type="button" aria-label="Next month" onClick={() => setMonth((date) => new Date(date.getFullYear(), date.getMonth() + 1, 1))}>›</button>
        </div>
      </div>
      <div className="calendar-grid" role="grid" aria-label={monthLabel}>
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <div className="calendar-weekday" role="columnheader" key={day}>{day}</div>)}
        {cells.map((day, index) => (
          <div className={`calendar-day${day === null ? " calendar-day-empty" : ""}`} role="gridcell" key={`${month.getFullYear()}-${month.getMonth()}-${index}`}>
            {day !== null && <span className={`calendar-date${new Date(now).getDate() === day && new Date(now).getMonth() === month.getMonth() && new Date(now).getFullYear() === month.getFullYear() ? " calendar-today" : ""}`}>{day}</span>}
            {day !== null && (sessionsByDay.get(day) ?? []).map((session) => {
              const offer = state.offers.find((item) => item.id === session.offerId);
              return (
                <div className={`calendar-event calendar-event-${session.status.toLowerCase()}`} key={session.id} title={`${offer?.title ?? "Session"} · ${session.status}`}>
                  <time>{new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(session.start))}</time>
                  <span>{offer?.title ?? "Skill session"}</span>
                  <small>{session.status}</small>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function ViewHeading({ id, eyebrow, title, description, action }) {
  return (
    <header className="page-heading">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1 id={id}>{title}</h1>
        <p>{description}</p>
      </div>
      {action && <div className="page-heading-action">{action}</div>}
    </header>
  );
}

function MentorDesk({ state, member, now, busy, onCreate, onComplete }) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [level, setLevel] = useState(LEVELS[0]);
  const [duration, setDuration] = useState("60");
  const [cost, setCost] = useState("2");
  const [slots, setSlots] = useState([""]);
  const [showCreateForm, setShowCreateForm] = useState(false);

  const ownOffers = state.offers.filter((offer) => offer.mentorId === member.id);
  const bookings = state.sessions
    .filter((session) => session.mentorId === member.id)
    .sort((a, b) => a.start - b.start);

  function submitOffer(event) {
    event.preventDefault();
    const parsedSlots = slots
      .filter(Boolean)
      .map((value) => ({ id: makeId("S"), start: datetimeLocalToTimestamp(value) }));
    onCreate({
      title,
      category,
      level,
      duration: Number(duration),
      cost: Number(cost),
      slots: parsedSlots,
    }).then((success) => {
      if (success) {
        setTitle("");
        setSlots([""]);
        setShowCreateForm(false);
      }
    });
  }

  return (
    <section className="workspace-view" aria-labelledby="mentor-title">
      <ViewHeading
        id="mentor-title"
        eyebrow="Give what you know"
        title="Mentor desk"
        description="Share a skill, then keep track of the sessions you teach."
        action={
          <button className="button button-primary" type="button" onClick={() => setShowCreateForm(true)}>
            <Plus size={18} aria-hidden="true" /> Create offer
          </button>
        }
      />
      {showCreateForm && (
        <div className="modal-backdrop">
          <section
            className="offer-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-offer-title"
            onKeyDown={(event) => {
              if (event.key === "Escape") setShowCreateForm(false);
            }}
          >
            <div className="dialog-heading">
              <div>
                <p className="eyebrow">Teach a skill</p>
                <h2 id="create-offer-title">Create offer</h2>
                <p>Choose the details and at least one time in the next 7 days.</p>
              </div>
              <button className="icon-button" type="button" aria-label="Close create offer form" onClick={() => setShowCreateForm(false)}>
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            <form className="offer-form" onSubmit={submitOffer}>
              <label className="field-label">Offer title
                <input type="text" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Learn the basics of..." maxLength={100} required autoFocus />
              </label>
              <div className="form-row">
                <label className="field-label">Category
                  <select value={category} onChange={(event) => setCategory(event.target.value)} required>
                    {CATEGORIES.map((item) => <option key={item}>{item}</option>)}
                  </select>
                </label>
                <label className="field-label">Level
                  <select value={level} onChange={(event) => setLevel(event.target.value)} required>
                    {LEVELS.map((item) => <option key={item}>{item}</option>)}
                  </select>
                </label>
              </div>
              <div className="form-row">
                <label className="field-label">Duration
                  <select value={duration} onChange={(event) => setDuration(event.target.value)}>
                    <option value="30">30 minutes</option><option value="60">60 minutes</option>
                  </select>
                </label>
                <label className="field-label">Cost (credits)
                  <input type="number" min="1" max="5" step="1" value={cost} onChange={(event) => setCost(event.target.value)} required />
                </label>
              </div>
              <div className="field-label slot-fields">
                <span>Available time slots <small>Within the next 7 days</small></span>
                {slots.map((value, index) => (
                  <div className="slot-input-row" key={`slot-field-${index}`}>
                    <input
                      type="datetime-local"
                      aria-label={`Available time slot ${index + 1}`}
                      value={value}
                      min={localDateTimeValue(Date.now() + 60 * 1000)}
                      max={localDateTimeValue(Date.now() + 7 * 24 * 60 * 60 * 1000)}
                      required={index === 0}
                      onChange={(event) => setSlots((current) => current.map((slot, slotIndex) => slotIndex === index ? event.target.value : slot))}
                    />
                    {slots.length > 1 && (
                      <button
                        className="remove-slot"
                        type="button"
                        aria-label={`Remove time slot ${index + 1}`}
                        onClick={() => setSlots((current) => current.filter((_, slotIndex) => slotIndex !== index))}
                      >
                        <X size={17} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ))}
                <button className="add-slot" type="button" onClick={() => setSlots((current) => [...current, ""])}>
                  <Plus size={16} aria-hidden="true" /> Add another slot
                </button>
              </div>
              <div className="dialog-actions">
                <button className="button button-secondary" type="button" onClick={() => setShowCreateForm(false)}>Cancel</button>
                <button className="button button-primary" type="submit" disabled={busy}>Publish offer <ArrowRight size={17} aria-hidden="true" /></button>
              </div>
            </form>
          </section>
        </div>
      )}
      <div className="mentor-overview">
        <div className="mentor-stat-card">
          <span className="mentor-stat-icon"><GraduationCap size={20} aria-hidden="true" /></span>
          <span>Your published offers</span>
          <strong>{ownOffers.length}</strong>
          <p>Keep sharing what you know with your campus.</p>
        </div>
        <div className="mentor-bookings">
          <div className="subsection-heading">
            <div><h2>Teaching sessions</h2><p>Sorted by start time.</p></div>
            <span className="listing-count">{bookings.length}</span>
          </div>
          {bookings.length === 0 ? (
            <EmptyState
              title="No teaching sessions yet"
              icon={CalendarDays}
              action={<button className="button button-primary" type="button" onClick={() => setShowCreateForm(true)}>Create an offer</button>}
            >
              Once a student books your offer, their session will appear here.
            </EmptyState>
          ) : (
            <div className="session-list mentor-session-list">
              {bookings.map((session) => (
                <SessionRow
                  key={session.id}
                  session={session}
                  state={state}
                  now={now}
                  busy={busy}
                  mentorView
                  onComplete={onComplete}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export default App;
