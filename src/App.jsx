import { useEffect, useMemo, useState } from "react";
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
  { id: "marketplace", label: "Marketplace", icon: "↗" },
  { id: "wallet", label: "Wallet", icon: "◈" },
  { id: "sessions", label: "My Sessions", icon: "▣" },
  { id: "mentor", label: "Mentor Desk", icon: "✳" },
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
    <span className="credit-pill">
      <span aria-hidden="true">◈</span> {balance} credits
    </span>
  );
}

function EmptyState({ icon = "✳", title, children }) {
  return (
    <div className="empty-state">
      <span className="empty-icon" aria-hidden="true">{icon}</span>
      <h3>{title}</h3>
      {children && <p>{children}</p>}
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
        <a className="brand-lockup" href="#marketplace" onClick={() => setActiveView("marketplace")}>
          <span className="brand-mark">S</span>
          <span>skill<span className="brand-light">swap</span></span>
        </a>
        <div className="sidebar-label">YOUR CAMPUS</div>
        <nav className="main-nav" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => (
            <button
              className={`nav-item${activeView === item.id ? " active" : ""}`}
              key={item.id}
              type="button"
              onClick={() => {
                setActiveView(item.id);
                setNotice(null);
              }}
              aria-current={activeView === item.id ? "page" : undefined}
            >
              <span className="nav-icon" aria-hidden="true">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="member-mini">
            <Avatar member={member} small />
            <div className="member-mini-copy">
              <strong>{member.name}</strong>
              <span>Student member</span>
            </div>
          </div>
          <div className="sidebar-note">
            <span className="note-star" aria-hidden="true">✦</span>
            <p>Every skill has value. Share yours.</p>
          </div>
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <div className="mobile-brand">
            <span className="brand-mark">S</span>
            <span>skill<span className="brand-light">swap</span></span>
          </div>
          <div className="topbar-spacer" />
          <label className="member-switcher">
            <span className="switcher-label">Viewing as</span>
            <Avatar member={member} small />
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
            <span className="select-chevron" aria-hidden="true">⌄</span>
          </label>
          <div className="topbar-balance"><BalancePill balance={balance} /></div>
          <button
            className="theme-toggle"
            type="button"
            aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
            aria-pressed={theme === "dark"}
            onClick={() => setTheme((current) => current === "light" ? "dark" : "light")}
          >
            <span aria-hidden="true">{theme === "light" ? "☾" : "☀"}</span>
          </button>
          <button
            className="reset-button"
            type="button"
            onClick={() => {
              setConfirmReset((visible) => !visible);
              setNotice(null);
            }}
          >
            Reset demo
          </button>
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
              <span aria-hidden="true">{item.icon}</span>
              {item.label}
            </button>
          ))}
        </nav>

        <main className="page-content">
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

          {activeView === "marketplace" && (
            <Marketplace
              state={state}
              member={member}
              balance={balance}
              now={now}
              busy={busy}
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
          {activeView === "wallet" && <Wallet state={state} member={member} balance={balance} />}
          {activeView === "sessions" && (
            <Sessions
              state={state}
              member={member}
              now={now}
              busy={busy}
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

function Marketplace({ state, member, balance, now, busy, onBook }) {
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
      <section className="welcome-panel">
        <div className="welcome-copy">
          <p className="eyebrow">A little give. A lot learned.</p>
          <h1>Trade skills,<br /><span>not money.</span></h1>
          <p className="welcome-description">
            Teach what you know. Learn what you don't. Every session runs on time credits.
          </p>
          <div className="roll-call">
            <span className="roll-icon" aria-hidden="true">✳</span>
            <span>Roll No: <strong>[YOUR ROLL NUMBER]</strong></span>
          </div>
          <div className="welcome-credit">
            <span className="welcome-credit-icon" aria-hidden="true">◈</span>
            <span>Your learning wallet</span>
            <strong>{balance} credits</strong>
          </div>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <span className="art-sun" />
          <span className="art-orbit orbit-one" />
          <span className="art-orbit orbit-two" />
          <span className="art-note note-one">✳</span>
          <span className="art-note note-two">✦</span>
          <span className="art-note note-three">↗</span>
          <div className="art-card art-card-back"><span>SHARE</span><strong>what you<br />know.</strong></div>
          <div className="art-card art-card-front"><span>LEARN</span><strong>something<br />new.</strong><i>✷</i></div>
        </div>
        <div className="welcome-bottom">
          <span><i className="status-dot" /> {openCount} upcoming sessions</span>
          <span>One credit = one unit of shared time.</span>
          <span className="welcome-arrows" aria-hidden="true">↘</span>
        </div>
      </section>

      <section className="market-section" aria-labelledby="market-title">
        <div className="section-heading">
          <div>
            <p className="eyebrow">The exchange</p>
            <h2 id="market-title">Find your next skill.</h2>
          </div>
          <span className="listing-count">{offers.length} {offers.length === 1 ? "offer" : "offers"}</span>
        </div>
        <div className="filter-bar">
          <label className="search-field">
            <span aria-hidden="true">⌕</span>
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
          </label>
          <label className="filter-select">
            <span className="sr-only">Filter by level</span>
            <select value={level} onChange={(event) => setLevel(event.target.value)}>
              <option>All levels</option>
              {LEVELS.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label className="filter-select sort-select">
            <span className="sr-only">Sort offers</span>
            <select value={sort} onChange={(event) => setSort(event.target.value)}>
              <option value="featured">Sort: Featured</option>
              <option value="cost-low">Cost: low to high</option>
              <option value="cost-high">Cost: high to low</option>
              <option value="rating">Rating: high to low</option>
            </select>
          </label>
        </div>

        {offers.length === 0 ? (
          <EmptyState title="No skills found" icon="⌕">
            Try changing your search or filters to discover other sessions.
          </EmptyState>
        ) : (
          <div className="offer-grid">
            {offers.map((offer, index) => {
              const mentor = state.members.find((item) => item.id === offer.mentorId);
              const openSlots = getOpenSlots(state, offer, now);
              const rating = getOfferRating(state, offer.id);
              return (
                <article className="offer-card" key={offer.id}>
                  <div className={`offer-art offer-art-${index % 4}`} aria-hidden="true">
                    <span className="offer-art-symbol">{["✳", "◈", "⌘", "✦"][index % 4]}</span>
                    <span className="offer-category-art">{offer.category}</span>
                  </div>
                  <div className="offer-card-body">
                    <div className="offer-tags">
                      <span className="category-tag">{offer.category}</span>
                      <span className="level-tag">{offer.level}</span>
                    </div>
                    <h3>{offer.title}</h3>
                    <div className="mentor-line">
                      <Avatar member={mentor} small />
                      <span>with <strong>{mentor.name}</strong></span>
                    </div>
                    <div className="offer-meta">
                      <span><span aria-hidden="true">◷</span> {offer.duration} min</span>
                      <span><span className="rating-star" aria-hidden="true">★</span> {rating === null ? "New" : rating.toFixed(1)}</span>
                      <span className="offer-cost"><strong>{offer.cost}</strong> credits</span>
                    </div>
                    <div className="slot-section">
                      <div className="slot-heading">
                        <span>Next available</span>
                        <span>{openSlots.length} open</span>
                      </div>
                      {openSlots.length === 0 ? (
                        <div className="fully-booked">Fully Booked</div>
                      ) : (
                        <div className="slot-list">
                          {openSlots.map((slot) => (
                            <button
                              className="slot-button"
                              key={slot.id}
                              type="button"
                              disabled={busy}
                              onClick={() => onBook(offer, slot)}
                              title={`Book ${formatDate(slot.start)}`}
                            >
                              <span>{formatDate(slot.start)}</span><span aria-hidden="true">+</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
      <DiscoveryPanels state={state} member={member} now={now} busy={busy} onBook={onBook} />
    </>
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

function Wallet({ state, member, balance }) {
  const entries = state.ledger
    .filter((entry) => entry.memberId === member.id)
    .sort((a, b) => b.createdAt - a.createdAt);
  const labels = { booking: "Session booking", refund: "Cancellation refund", earning: "Teaching earned" };
  return (
    <section className="workspace-view" aria-labelledby="wallet-title">
      <ViewHeading eyebrow="Your time, in balance" title="Credit wallet" description="Every credit tracks time shared between students. No money changes hands." />
      <div className="wallet-summary">
        <div className="wallet-orb" aria-hidden="true">◈</div>
        <div><span className="summary-label">Available balance</span><strong>{balance}<small> credits</small></strong></div>
        <div className="summary-caption">Starting credits <b>10</b></div>
      </div>
      <div className="subsection-heading">
        <div><h2>Credit ledger</h2><p>A full record of your bookings, refunds, and teaching.</p></div>
        <div className="wallet-actions">
          <span className="listing-count">{entries.length} entries</span>
          <button className="export-button" type="button" disabled={entries.length === 0} onClick={() => downloadLedgerCsv(entries, member.name)}>
            ↓ Export CSV
          </button>
        </div>
      </div>
      {entries.length === 0 ? (
        <EmptyState title="Your ledger is ready" icon="◈">Book a session or teach a skill to get started.</EmptyState>
      ) : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Type</th><th>Skill</th><th>Booking ID</th><th className="amount-cell">Amount</th></tr></thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td>{formatDate(entry.createdAt, { weekday: undefined, year: "numeric" })}</td>
                  <td><span className={`ledger-type ledger-${entry.type}`}>{labels[entry.type]}</span></td>
                  <td className="skill-cell">{entry.skill}</td>
                  <td><code>{entry.bookingId}</code></td>
                  <td className={`amount-cell ${entry.amount >= 0 ? "amount-positive" : "amount-negative"}`}>{formatAmount(entry.amount)} <span>cr</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="wallet-rule"><span aria-hidden="true">ⓘ</span> Your balance is calculated from your 10 starting credits and all ledger entries.</p>
    </section>
  );
}

function Sessions({ state, member, now, busy, onCancel, onRate }) {
  const [view, setView] = useState("list");
  const sessions = state.sessions
    .filter((session) => session.learnerId === member.id)
    .sort((a, b) => b.start - a.start);
  return (
    <section className="workspace-view" aria-labelledby="sessions-title">
      <ViewHeading eyebrow="Your learning calendar" title="My sessions" description="Keep track of what you're learning and the time you've committed." />
      <div className="session-view-toggle" role="group" aria-label="Session display">
        <button type="button" aria-pressed={view === "list"} className={view === "list" ? "selected" : ""} onClick={() => setView("list")}>List</button>
        <button type="button" aria-pressed={view === "calendar"} className={view === "calendar" ? "selected" : ""} onClick={() => setView("calendar")}>Calendar</button>
      </div>
      {sessions.length === 0 ? (
        view === "calendar" ? <CalendarView sessions={sessions} state={state} now={now} /> :
          <EmptyState title="No sessions yet" icon="▣">Explore the marketplace and book your first skill swap.</EmptyState>
      ) : view === "calendar" ? (
        <CalendarView sessions={sessions} state={state} now={now} />
      ) : (
        <div className="session-list">
          {sessions.map((session) => {
            const offer = state.offers.find((item) => item.id === session.offerId);
            const mentor = state.members.find((item) => item.id === session.mentorId);
            return (
              <article className="session-card" key={session.id}>
                <div className="session-date-block">
                  <span>{new Intl.DateTimeFormat(undefined, { month: "short" }).format(new Date(session.start))}</span>
                  <strong>{new Intl.DateTimeFormat(undefined, { day: "2-digit" }).format(new Date(session.start))}</strong>
                  <span>{new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(session.start))}</span>
                </div>
                <div className="session-main">
                  <div className="session-title-row">
                    <div><p className="eyebrow">{offer?.category ?? "Session"}</p><h2>{offer?.title ?? "Skill session"}</h2></div>
                    <span className={`status-badge status-${session.status.toLowerCase()}`}>{session.status}</span>
                  </div>
                  <div className="session-details">
                    <span>Mentor <strong>{mentor?.name ?? "Student"}</strong></span>
                    <span>{session.duration} min</span>
                    <span>{session.cost} credits</span>
                    <span>Booking <code>{session.id}</code></span>
                  </div>
                  {session.status === "Booked" && (
                    <div className="session-actions">
                      <button className="text-button text-danger" type="button" disabled={busy} onClick={() => onCancel(session)}>Cancel session</button>
                      {session.start - now < 2 * 60 * 60 * 1000 && (
                        <span className="refund-hint">Less than 2 hours before start: 50% refund (rounded down).</span>
                      )}
                    </div>
                  )}
                  {session.status === "Cancelled" && (
                    <p className="session-outcome">Refunded {session.cost - session.forfeited} credits · {session.forfeited} forfeited</p>
                  )}
                  {session.status === "Completed" && (
                    <div className="rating-area">
                      {session.rating === null ? (
                        <>
                          <span>How was your session?</span>
                          <div className="rating-buttons" aria-label={`Rate ${offer?.title ?? "session"}`}>
                            {[1, 2, 3, 4, 5].map((rating) => (
                              <button type="button" key={rating} disabled={busy} onClick={() => onRate(session, rating)} aria-label={`Rate ${rating} out of 5`}>★</button>
                            ))}
                          </div>
                        </>
                      ) : (
                        <span className="rated-message">Your rating <strong>{"★".repeat(session.rating)}{"☆".repeat(5 - session.rating)}</strong></span>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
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

function ViewHeading({ eyebrow, title, description }) {
  return (
    <div className="view-heading">
      <p className="eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      <p>{description}</p>
    </div>
  );
}

function MentorDesk({ state, member, now, busy, onCreate, onComplete }) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [level, setLevel] = useState(LEVELS[0]);
  const [duration, setDuration] = useState("60");
  const [cost, setCost] = useState("2");
  const [slots, setSlots] = useState([""]);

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
      }
    });
  }

  return (
    <section className="workspace-view" aria-labelledby="mentor-title">
      <ViewHeading eyebrow="Give what you know" title="Mentor desk" description="Put your skills on the table and keep your teaching sessions on track." />
      <div className="mentor-layout">
        <form className="offer-form" onSubmit={submitOffer}>
          <div className="form-heading">
            <span className="form-icon" aria-hidden="true">✳</span>
            <div><h2>Create an offer</h2><p>Set a fair time-credit cost for your skill.</p></div>
          </div>
          <label className="field-label">Offer title
            <input type="text" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Learn the basics of..." maxLength={100} required />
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
                {slots.length > 1 && <button className="remove-slot" type="button" aria-label={`Remove time slot ${index + 1}`} onClick={() => setSlots((current) => current.filter((_, slotIndex) => slotIndex !== index))}>×</button>}
              </div>
            ))}
            <button className="add-slot" type="button" onClick={() => setSlots((current) => [...current, ""])}>+ Add another slot</button>
          </div>
          <button className="button button-primary button-full" type="submit" disabled={busy}>Publish offer <span aria-hidden="true">↗</span></button>
        </form>

        <div className="mentor-overview">
          <div className="mentor-stat-card">
            <div><span className="stat-icon" aria-hidden="true">✳</span><span>Your published offers</span></div>
            <strong>{ownOffers.length}</strong>
            <p>Share what you know with your campus.</p>
          </div>
          <div className="mentor-bookings">
            <div className="subsection-heading">
              <div><h2>Teaching sessions</h2><p>Sorted by session time.</p></div>
              <span className="listing-count">{bookings.length}</span>
            </div>
            {bookings.length === 0 ? (
              <EmptyState title="No bookings yet" icon="◷">When a student books your offer, it will appear here.</EmptyState>
            ) : (
              <div className="mentor-booking-list">
                {bookings.map((session) => {
                  const learner = state.members.find((item) => item.id === session.learnerId);
                  const offer = state.offers.find((item) => item.id === session.offerId);
                  const canComplete = session.status === "Booked" && session.start <= now;
                  return (
                    <article className="mentor-booking" key={session.id}>
                      <div className="mentor-booking-top">
                        <span className={`status-badge status-${session.status.toLowerCase()}`}>{session.status}</span>
                        <span>{formatDate(session.start)}</span>
                      </div>
                      <h3>{offer?.title ?? "Skill session"}</h3>
                      <div className="mentor-learner"><Avatar member={learner} small /> {learner?.name ?? "Student"} <span>· {session.cost} credits</span></div>
                      <div className="booking-id">Booking ID <code>{session.id}</code></div>
                      {session.status === "Booked" && (
                        <button className="button button-complete button-full" type="button" disabled={busy || !canComplete} onClick={() => onComplete(session)}>
                          {canComplete ? "Mark completed" : "Available after start time"}
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export default App;
