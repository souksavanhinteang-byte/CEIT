# CEIT Campus Planner

A local frontend demo for CEIT, Faculty of Engineering, National University of Laos. HTML, Tailwind CSS, vanilla JavaScript; no login or backend.

## Run locally

Open PowerShell in this folder and run:

```powershell
python -m http.server 8080
```

Visit http://localhost:8080. Stop with Ctrl+C. Internet access loads Tailwind's demo CDN and Google Fonts (Noto Sans Lao). Custom layout CSS remains available without the CDN, but the full appearance requires those resources. No npm install/build is required.

## Edit

- `index.html`: application shell and font/Tailwind imports.
- `styles.css`: palette, layout, responsive sidebar and cards.
- `app.js`: seed data, shared state, rendering, forms and actions. Start with `seed()` to change sample data.
- `test.cjs`: dependency-free state/render checks; run `node test.cjs`.

Dates are generated relative to the first launch/reset. Classes are individual dated occurrences across four weeks, not an infinite recurring schedule. Empty weeks/months are intentional. localStorage key: `ceit-planner-v1`. Data is specific to this browser and origin; reset requires confirmation. Occupancy is a timestamped simulated observation, separate from scheduled reservations. Future occupancy is unknown. Closed rooms cannot be booked; occupied rooms are blocked on the observation date. Personal overlaps produce warnings and may still be saved.

## Verification

`node --check app.js` and `node test.cjs` passed. Checks cover rendering all views, overlap boundaries, reservation cancellation, rescheduled class propagation, personal event isolation, persistence serialization, pending classes and presence of the mobile breakpoint. These tests use a small DOM harness, not a browser. Browser automation could not be installed because the environment's npm network/cache policy blocked Playwright; actual browser clicks and mobile visual checks remain manual.

Manual acceptance checklist:
1. Visit all four navigation items. At 390px width, open/close the mobile menu and check the horizontally scrolling timetable.
2. Confirm, reschedule and cancel a class; check dashboard, calendar and room availability. Reload and verify persistence.
3. Book CEIT 206, then attempt an overlapping booking. Check the Lao error; adjacent bookings are allowed. Cancel and retry.
4. Create a personal event overlapping a class; check the warning. Edit/delete it and verify classes are unchanged.
5. Submit empty fields and an end time before the start time. Check inline Lao errors.
6. Browse empty weeks/months and reset demo data, first declining and then accepting confirmation.

## Future backend work

Real accounts and permissions, shared schedules, concurrent booking transactions, authoritative occupancy feeds, audit logs, notifications and cross-device synchronization require a backend. This demo makes no shared/live-data claims. Before production, compile and self-host Tailwind CSS and fonts, and add full browser/accessibility testing and server-side validation.

## UI refinement verification

Room actions now use full-width shared controls with 48px minimum height and generous Lao text spacing. Dialogs use an 800px desktop maximum, mobile viewport margins, a scrollable form body, separate Cancel/Save footer, native modal semantics, focus cycling/restoration and background scroll locking. The original CDN Tailwind setup is retained; essential component sizing is in local CSS.

After these changes, JavaScript syntax checks and the existing state/render regression checks passed. Chrome remote debugging did not connect; Edge headless failed with Windows access-denied errors. Consequently runtime Tailwind loading, rendered text clipping, desktop/mobile overflow and keyboard interactions could not be verified in a browser here. Check at 1440px and 390px widths, including a short viewport, keyboard Tab/Shift+Tab/Escape, long Lao activity names, inline errors and scrolling to all footer actions.
