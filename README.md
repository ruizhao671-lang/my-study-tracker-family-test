# Study Tracker

A full-stack study planning and progress-tracking web app for students.

The project started as a personal tool for organizing university courses, exam preparation, study tasks, and focused study time. It has grown into a browser-based study workspace with account-based cloud sync, progress visualization, templates, timers, calendar items, and read-only sharing.

## Highlights

- Multi-level study structure: study stages, courses, categories, and tasks.
- Bulk creation for repeated courses, categories, and tasks.
- Course and study-stage templates.
- Copy and paste across study stages, courses, categories, and tasks.
- Task notes and attachment metadata fields.
- Progress views:
  - list view with progress bars
  - pie chart view
  - early garden / field visualization
- Study timer:
  - count-up timer
  - countdown timer for exam practice and timed exercises
  - pause countdown
  - manual study time entry
  - day calendar and daily timeline
- Study timetable with month, week and day views, course filters, task bricks, and shared planned/actual records.
- Calendar items:
  - exams with subject, time, location, and requirements
  - general calendar items
- Account system with private study spaces.
- Automatic cloud sync through a FastAPI backend.
- Read-only family sharing with privacy filtering.
- Backup export and import.
- Editable study-plan imports with per-item before/after review and explicit apply/keep choices.
- Incremental plan updates by stable source ID: append new IDs, retain omitted tasks and fields, and preserve actual study records.
- Fixed and flexible scheduling modes, with protected fixed sessions and reusable flexible task bricks.
- Semester calendar weeks alongside ISO calendar week (KW) numbers, without changing course-specific Week labels.
- Per-course plan history with comparison and protected restore (up to 20 recent versions, subject to storage limits).
- Chinese-first interface with English language support.

## Tech Stack

- Frontend: HTML, CSS, vanilla JavaScript
- Backend: Python, FastAPI
- Database:
  - SQLite for local development
  - PostgreSQL for deployment
- Deployment-ready with Docker and Render-style configuration
- Automated checks with Node.js scripts and Python syntax checks

## Architecture

```text
public/
  index.html          Main frontend app
  i18n.js             Chinese / English translation layer
  api-sync.js         Account, sync, auth, and sharing client
  cloud-core.js       State sanitization and sharing helpers

backend/
  app.py              FastAPI app, auth, workspace API, sharing API

check.mjs             Frontend and static behavior checks
cloud-core.test.mjs   Privacy and account-isolation tests
api-test.py           Backend API tests
open-source-check.mjs Public release readiness checks
```

## Privacy Model

The app separates three kinds of data:

- Private account data: saved in the user's own workspace.
- Local browser cache: used for quick loading and offline-ish protection.
- Read-only shared data: generated as a sanitized copy for family viewing.

Read-only sharing intentionally removes private notes, attachments, templates, and personal study timer records from the shared copy.

## Local Development

Create a Python virtual environment and install dependencies:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt httpx==0.28.1
```

Start the app locally:

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.app:app --host 127.0.0.1 --port 8090
```

Open:

```text
http://127.0.0.1:8090
```

## Environment Variables

For local development, the app can run with SQLite without setting `DATABASE_URL`.

For deployed PostgreSQL usage, set:

```text
DATABASE_URL=your-postgresql-connection-string
REGISTRATION_INVITE_CODE=your-development-invite-code
```

Do not commit real secrets. Use `.env.example` as the template.

## Checks

```powershell
node check.mjs
node cloud-core.test.mjs
node degree-plan.test.mjs
node study-plan.test.mjs
node study-plan-update.test.mjs
node study-scheduling-mode.test.mjs
node study-month.test.mjs
node study-bricks.test.mjs
node study-calendar-overview.test.mjs
node open-source-check.mjs
.\.venv\Scripts\python.exe api-test.py
```

The checks cover frontend structure, translation coverage, timer behavior, task windows and multiple planned sessions, account isolation, sharing privacy, backend API behavior, and public-release safety basics.

Browser checks (with `PLAYWRIGHT_MODULE`, `BROWSER_EXECUTABLE` and `STUDY_TRACKER_TEST_URL` configured) include `study-plan-browser.test.mjs`, `study-plan-review-browser.test.mjs`, `study-plan-update-browser.test.mjs`, `study-plan-hierarchy-browser.test.mjs`, `study-scheduling-mode-browser.test.mjs`, `calendar-status-browser.test.mjs`, `study-bricks-browser.test.mjs` and `study-calendar-overview-browser.test.mjs`. The task-brick check exercises imports, split sessions, dragging, resizing, unscheduling, timing, manual completion, reload persistence and mobile layout.

Import previews use the new plan by default. Bulk actions apply or keep matched items, with editable individual overrides. Completion, actual timer records and unmentioned tasks are retained. Both v1 and v2 import links remain compatible.

All progress courses and tasks automatically appear in the planner, including courses outside an ECTS plan. Progress is the sole task store; old standalone plan tasks migrate with their IDs, completion, notes and actual records intact. Schedule metadata for progress-only courses stays on the existing course, without creating graduation modules.

The sidebar is only for incomplete tasks with no allocated session. Each course and each task category can be collapsed independently; counts and weekly scheduling stay in their headings. The existing details-state mechanism preserves folds during timetable redraws, and direct task navigation opens the containing headings. The course filter defaults to the user’s progress stages (for example, “My fifth semester”) and can switch to degree-plan time blocks. Existing block assignments appear only as reference labels in stage mode; no date, name or academic-semester inference reassigns courses. The same selection survives switching grouping modes. Courses without a linked progress stage remain available in a separate collapsed “Other degree-plan courses” section, including unused template courses. Checkboxes support individual courses, complete groups, cross-group multi-selection, search, select all and clear. It applies the same course selection to pending tasks, calendar plans, exams, actual timer records, totals and monthly task counts. Shared courses are selected once even when listed in multiple periods; independent progress courses appear under no assigned period. Filtering is a read-only view and never edits task content or schedules. Any allocation removes a task from the shelf, including partial allocations; the calendar dialog shows remaining hours and offers another session. Canceling the last allocation returns the task. Fixed classes cannot be moved by dragging, but can be canceled or edited. A calendar × deletes the shared task; canceling a session keeps it. Deleted planned blocks leave the active calendar and are archived; actual timer records are retained.

Weekly category scheduling keeps one weekday/time slot per operation. Selected tasks follow the progress-list order; changing checkboxes immediately fills gaps in consecutive weeks. Manual date/time edits survive this reflow and have a restore-automatic button. Unselected tasks remain pending. Each opening creates an independent batch, and reusing saved time settings also creates a new batch; five separate operations can fill five weekly work slots without moving earlier saved sessions. Extending a rule to future tasks is optional and off by default; if enabled, conflicts remain pending. The category picker includes only categories with flexible tasks, with a calendar shortcut for fixed-only courses. The editable preview supports skipped weeks and explicit overlap confirmation. Existing appointments, fixed classes and completed tasks remain protected, and older course-week anchor rules remain compatible.

Progress task rows always show the user’s second-field detail verbatim, including dates, independently of calendar allocations. Notes and attachments stay on the original task. Calendar information appears separately only when there is an allocation, explicit time window, deadline or fixed-time designation; plain progress records do not acquire scheduling prompts. Timer names and PDF reports also retain the original detail. Existing fixed task IDs take precedence over inferred week numbers. Timer completion remains a user choice and updates this same task. Check with `node study-progress-view.test.mjs` and `node study-progress-view-browser.test.mjs`. `node study-progress-detail-browser.test.mjs` verifies literal date/text details, completed records, collapsed notes, attachments, schedule changes, editing, PDF output and reload preservation.

Run `node study-simple-planner.test.mjs` and `node study-simple-planner-browser.test.mjs` for the simplified planner and progress-only course coverage. The browser check covers scheduling, splitting, canceling, dragging back, task deletion, fixed classes, weekly dates, imports through the editor, task timers, reloads and mobile layout.

Run `node study-weekly-sync.test.mjs` and `node study-weekly-sync-browser.test.mjs` (with the same browser environment) for batch scheduling and cross-panel synchronization checks. `node study-weekly-compaction.test.mjs` and `node study-weekly-compaction-browser.test.mjs` cover live refill, manual overrides, five independent 20-hour workweek batches, saved-session protection and mobile controls. `study-weekly-picker-browser.test.mjs` covers usable category defaults, saved setting reuse and stale task lists.

Week labels show the local period week beside ISO KW in month rows, week/day headings and task windows. The week containing each configured period’s start is week 1; numbers advance on Mondays, with study periods and semester breaks counted separately. User-defined date ranges take priority over the built-in TUM fallback; course Week IDs and descriptions remain unchanged. Unknown periods stay unset instead of inventing a week number. Run `node study-schedule-filter.test.mjs` and `node study-schedule-filter-browser.test.mjs` for grouping, combined filters, custom/official/break weeks, ISO year changes, unchanged data and responsive controls.

Dragging a task or session over the week/day grid now shows a time-sized drop preview with the target date, start/end time and duration. Both hover and save use the same 15-minute snapping calculation; moving a session retains its duration and the position where it was grabbed. The native drag image is suppressed so it does not obscure the preview. Hover does not write data; canceling clears the preview, and crossing midnight opens the existing editor instead of silently truncating a session. Check `node study-drag-preview.test.mjs` and `node study-drag-preview-browser.test.mjs`.

`node study-personal-stages-browser.test.mjs` checks stage/period switching, unused template courses, same-name courses in separate stages, out-of-period study and exam dates, multi-selection and unchanged task details/notes/records.

The timer calendar now includes a Plan review panel inspired by the separate planned/actual time in Sunsama and daily/weekly task review in Todoist. It reads the existing canonical tasks, planned occurrences and actual records; no copied task list is introduced. Linked sessions and learning progress now share the canonical task completion checkbox; actual time stays separate. Existing execution ticks migrate once to task completion (workspace taskCompletionVersion = 1), retaining all notes, attachments, IDs and actual records. Later unchecking uses only the canonical task flag, so old execution flags cannot re-complete a task. Independent unlinked plans retain their own completion. It supports day/week/month/whole-stage views, stage filters, deduplicated tasks across split sessions, week-specific task links, live active time and direct shared-task timing/completion. Pauses and midnight overlap are counted from actual segments, future records are excluded, and undated tasks stay outside a dated task denominator until planned or worked on. Old daily targets and target history are retained in a disclosure section. Check `node study-review.test.mjs` and `node study-review-browser.test.mjs`.

## Current Limitations

- This is still a prototype / test version, not a finished commercial product.
- Attachments are currently represented inside app state and are not yet stored in a dedicated object-storage service.
- Password reset and email verification are planned but not implemented yet.
- Shared editing permissions are planned but not implemented yet.
- The garden visualization is an early prototype and needs visual design work.

## Roadmap

Planned directions include:

- Study time planning based on expected and actual task duration.
- Exam-based study planning.
- Pomodoro timer mode.
- Better visual themes.
- Course-specific AI tutor.
- Optional import from university learning platforms, when allowed by the user and platform rules.

## License

MIT License.
