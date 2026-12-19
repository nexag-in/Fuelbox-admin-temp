# TFBC / Meal Box — Client Management & Dashboard

## What you get
A mobile-friendly app with three main screens, styled to your brief (forest green, cream background, wine-red top strip, serif headings + clean sans text).

### 1. New Client (onboarding form)
- Auto client ID: TFBC001, TFBC002... (read-only, never reused or recreated)
- Name, 10-digit mobile, delivery address
- Step 1 Goal: Weight Loss / Weight Gain / Muscle Gain / Healthy Meal (pick one)
- Step 2 Meals: Breakfast / Lunch / Dinner (pick many), each with a free time box (any time like 6:15 AM); boxes per day shown live
- Step 3 Plan: Trial (1–6 days) or Package (1–26 days); Mon–Fri or Mon–Sat; start date; skip dates; end date auto-calculated (skips Sundays, Saturdays in Mon–Fri mode, and every skip date)
- Step 4 Payment: total, paid, balance (auto, editable), balance due date (when balance > 0)
- Sticky summary card (boxes/day, end date, balance)

### 2. Dashboard
- Filters: month dropdown + specific date
- Cards: total / active / completed clients, **clients skipped on chosen date**
- Kitchen count for chosen date: net boxes after removing skipped clients, with breakfast/lunch/dinner split; boxes for the month
- Money: month revenue vs collected, collected on chosen date, pending balance, trial vs package revenue
- Client table: search by ID, name or mobile; status tag (Active / Completed / Skipped Today)
- Actions: Convert to Package, Renew, Skip Dates, Record Payment

### 3. Client profile (one per person, many plans)
- All plans for that client listed (trial, packages, renewals) with dates and status
- **Convert to Package**: closes the trial as "converted", opens a new package under the same client ID, asks for duration, dates and payment; trial payments kept
- **Renew**: adds a new package under the same client ID (start defaults to day after current end)
- Payment ledger: trial payments, each package's total/paid/balance, and lifetime paid vs outstanding

### Layout
Collapsible sidebar (Dashboard, New Client, Clients), becomes a menu on phones.

## Data storage
Lovable Cloud database so data is saved and shared across devices. No login for now (staff login can be added later) — without login, anyone with the link can see data.

## Technical details
- Tables per the provided schema: clients (code via sequence + trigger, unique), subscriptions (type, goal, meals jsonb [{meal,time}], schedule, start/duration/end, status active/completed/converted/paused), skip_dates (unique per subscription+date), payments (client_id, subscription_id, total/paid/balance, due date, kind). Plus payment_entries for each recorded collection with a date, so "collected today" is exact. Grants + RLS.
- Shared date utils: delivery-day check, end date with skips, "delivering on date X?", net box counts — used by form, profile and dashboard. Skipping a date recomputes end date.
- Status computed from dates (active/completed) unless converted.
- Routes: / (dashboard), /clients, /clients/new, /clients/$id. Fonts Playfair Display + Plus Jakarta Sans; colours as tokens in styles.css.
