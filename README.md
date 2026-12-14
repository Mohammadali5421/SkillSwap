# SkillSwap

SkillSwap is a student-to-student skill marketplace. Students teach and learn using time credits; no money is exchanged. The app is a client-side React + Vite demo with fictional seed data and localStorage persistence.

## Features

- Marketplace search, category/level filters, cost/rating sorting, open slot counts, ratings, and fully-booked states.
- Member switcher with five fictional students and member-specific marketplace, wallet, sessions, and mentor views.
- Credit wallet derived from a 10-credit starting amount plus signed ledger entries. Balances are never persisted separately.
- Booking validation for offer ownership, taken/past slots, balance, three active bookings, and time conflicts.
- Booking cancellation, time-based refunds, forfeited-credit tracking, completed sessions, mentor earnings, and one-time ratings.
- Mentor offer creation with time, duration, level, category, cost, and overlap validation.
- Cross-tab serialized updates through the browser Web Locks API.
- Versioned localStorage migration preserves existing v1 activity and adds the 1-hour React slot.
- CSV download of the current member's credit ledger.
- Light/dark appearance toggle, top-mentor leaderboard, and recommendations based on the member's booked categories.
- My Sessions list and monthly calendar views.
- Responsive layout, accessible labels/messages, and an in-page demo reset confirmation.
- Requirement-focused regression tests plus credit-conservation checks.

## Project structure

- `src/rules.js` - pure business rules and derived balance/open-slot/rating helpers.
- `src/sampleData.js` - first-load fictional members, offers, sessions, and matching ledger entries.
- `src/storage.js` - localStorage loading, locked read/validate/write actions, and demo reset.
- `src/csv.js` - ledger CSV generation and browser download.
- `src/App.jsx` - navigation, marketplace, wallet, sessions, and mentor desk.
- `src/styles.css` - responsive application styles.
- `test/rules.test.js` - regression coverage for the requested actions and persistence.

## Run locally

Requires Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. Verify the app with:

```bash
npm test
npm run build
```

## Deploy to Vercel

1. Push the project to a Git provider, or install the Vercel CLI and deploy the project directory.
2. In Vercel, import the repository and keep the detected Vite settings:
   - Build command: `npm run build`
   - Output directory: `dist`
   - Install command: `npm install`
3. Deploy. No environment variables or backend services are required.

The app is a client-rendered single page; Vercel's default SPA fallback serves `index.html` for the root deployment.

## Demo walkthrough: booking, cancellation, completion

1. Choose a student from **Viewing as** and book one of the future slot buttons in **Marketplace**. The rule module validates against the latest saved data, immediately writes a negative booking ledger entry, and the wallet balance is calculated from that ledger. The success message displays the generated booking ID.
2. In **My Sessions**, cancel a session while it is Booked. At least two hours before start, the learner receives the full cost back. Inside two hours (including after the start), the refund is `floor(cost / 2)`. The remainder is saved as `forfeited`, and a refund ledger entry is written even when the refund is zero. The canceled session no longer holds the slot.
3. Switch to the offer's mentor and open **Mentor Desk**. A Booked session can only be marked Completed after its start time. Completion adds the session cost to the mentor's ledger as an earning; only then can its learner rate it once from one to five stars.

## Demo data and known limitations

- The landing page intentionally shows `Roll No: [YOUR ROLL NUMBER]`; replace the placeholder with your own number.
- All five members and their sample activity are fictional. Use **Reset demo** to restore the original state.
- Data is stored per browser profile in localStorage. There is no account system, backend synchronization, or recovery across browsers/devices; clearing site storage removes saved activity.
- Saved activity is preserved across fixture updates. Use **Reset demo** to load the latest seeded examples, including the immediately demonstrable overlapping booking.
- Safe cross-tab writes require the Web Locks API. Actions fail with a visible message in browsers without it rather than risk duplicate bookings.
- Cancellation forfeits `cost - refund` credits, including after a session starts; the forfeiture is recorded on the session to preserve credit conservation.
- A session cancelled less than two hours before start, including after it has started, receives only half the cost rounded down. This is the chosen demo policy.
- Roll number is a visible placeholder, not a member credential.
- Dark mode is a visual preference for the current app session and is not synchronized between tabs.

## AI tools used

GitHub Copilot (Copilot SDK in VS Code) assisted with implementation and focused test coverage.
