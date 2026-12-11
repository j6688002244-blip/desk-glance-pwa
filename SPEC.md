# SPEC.md — V1 Local JSON Glance Dashboard (LG Phoenix 4)

## 1. User Experience & Usage Pattern
- **Device behavior:** LG Phoenix 4 rests casually nearby; user picks it up in portrait (`360×640`) or props it sideways in landscape (`640×360`) for a quick 3-second glance.
- **Visual hierarchy (3-second scan on a 5.0" screen):**
  1. **Top status bar:** Crisp current day/date (e.g., `Fri, Dec 11`), live clock, and subtle last-synced dot/timestamp.
  2. **Urgent / Due Soon cards (Red & Amber):** Credit card statement generated alerts (`stmt_ready`), upcoming payment due dates (`bill_due`), and upcoming doctor/health appointments (`appointment`).
  3. **General To-Dos (`todo`):** Clean checklist items with finger-friendly tap targets (`min-height: 48px`) to mark done locally.

## 2. Responsive Layout Requirements (5.0" 16:9 Screen)
- **Portrait (`360×640` / `orientation: portrait`):**
  - Compact single-row header (`48px` height) so maximum vertical space goes to cards.
  - Single-column vertical scroll list sorted by urgency/date, with large readable typography (`17px–19px` card titles, `13px–14px` subtitles) that fits 4–5 cards without horizontal truncation.
- **Landscape (`640×360` / `orientation: landscape`):**
  - **2-column CSS Grid (`240px 1fr`, `gap: 12px`):**
    - **Left column:** Oversized clock (`36px+`), date, and "Next Up" spotlight card (the single most urgent bill or appointment).
    - **Right column:** Scrollable list of remaining bills, appointments, and to-dos.
- **IPS LCD Dark Palette:**
  - App background: `#11141A` | Card surface: `#1A1F29` | Primary text: `#F3F4F6` | Secondary text: `#9CA3AF`
  - `bill_due` (due within 3 days or overdue): Coral Red (`#FF5A5F`) left accent + pill (`Due in 2d` / `Due Today`).
  - `stmt_ready` (statement generated, needs payment scheduled): Warm Amber (`#F5A623`) left accent + pill (`Statement Ready`).
  - `appointment` (doctor / scheduled visit): Sky Blue (`#38BDF8`) left accent + time/date pill.
  - `todo` (general task): Emerald (`#34D399`) checkbox accent.

## 3. Data Schema (`data/tasks.json`)
Shared contract for V1 static JSON and V2 Google Calendar Apps Script JSON:

```json
{
  "updatedAt": "2026-12-11T15:30:00-08:00",
  "items": [
    {
      "id": "cc-chase-dec",
      "type": "stmt_ready",
      "title": "Chase Statement Generated",
      "subtitle": "Schedule payment before Dec 24",
      "dueDate": "2026-12-24",
      "time": null
    },
    {
      "id": "cc-citi-due",
      "type": "bill_due",
      "title": "Pay Citi Card",
      "subtitle": "Autopay off — manual pay",
      "dueDate": "2026-12-13",
      "time": null
    },
    {
      "id": "dr-dentist",
      "type": "appointment",
      "title": "Dental Cleaning — Dr. Lee",
      "subtitle": "Arrive 10 min early",
      "dueDate": "2026-12-15",
      "time": "10:30 AM"
    },
    {
      "id": "todo-1",
      "type": "todo",
      "title": "Pick up prescription refill",
      "subtitle": "",
      "dueDate": null,
      "time": null
    }
  ]
}
```

## 4. Functional Requirements (V1)
1. **Dynamic Countdown Calculation:** Compute relative days (`Today`, `Tomorrow`, `In X days`, `Overdue`) in local device time from `dueDate` (`YYYY-MM-DD`).
2. **Local Completion State:** Tapping a card toggles a local completed state stored in `localStorage` (keyed by item `id`), dimming and moving completed items to a collapsible "Completed" section at the bottom.
3. **Auto-Refresh & Power Awareness:** Poll `DATA_URL` every 15 minutes and on `visibilitychange` (whenever the phone screen turns on); pause clock/polling timers while screen is off (`document.hidden`).
4. **PWA Installability:** Include `manifest.json` and `sw.js` so Chrome 101's **Add to Home screen** installs it in standalone mode without address bars.

## 5. V1 Acceptance Checklist
- [ ] Renders cleanly at `360×640` (portrait) and `640×360` (landscape) with zero horizontal overflow.
- [ ] Uses `#11141A` / `#1A1F29` IPS-friendly dark surfaces and stays under 50 KB total asset size.
- [ ] Adding or editing an entry in `data/tasks.json` updates the UI on refresh or screen wake.
- [ ] Tapping an item marks it done and persists after closing and reopening the PWA.