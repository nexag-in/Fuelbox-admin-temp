<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Data access goes through `src/lib/data.ts` (browser client + one `["all"]` query); delivery/end-date math lives only in `src/lib/schedule.ts` so form, profile and dashboard always agree.

- Client lifecycle: clients.status (active/inactive) gates kitchen box counts; delete cascades manually in deleteClient(); every mutation writes to audit_log via logAction() and the profile page renders that history.
- Meal-level skip/reject (from 2026-11-26) lives in meal_logs; legacy skip_dates are frozen full-day shifts. A skip adds an is_carry_forward row on the n-th working day after the base end date (per meal type); reject never extends. Plan days/kitchen counts come from planDays()/kitchenMeals() in schedule.ts.
- Client editing uses a shared editor for profile and table actions; update existing subscription/payment IDs, retain converted status and frozen legacy skips, and validate/recalculate extensions through editedSchedule() so tracking history remains attached.
- Delivery day summaries use daySummary() on subDays() output: count dates rather than meals, fully delivered days only, any skipped meal as a skipped day, and any upcoming meal as remaining; this keeps Dashboard and Tracking consistent without changing stored schedules.
- Delivery outcomes use explicit non-carry meal_logs marks only; deliveryRows()/deliverySummary() share date-filtered boxes between Status and Dashboard, while unmarked past meals remain pending. This avoids date-based completion and keeps both screens consistent.
- New-client meal customisation saves one existing-format subscription/payment per selected meal under one client; keep independent schedules and payments so tracking, kitchen counts, conversion and renewal reuse the established subscription logic without changing legacy plans.
