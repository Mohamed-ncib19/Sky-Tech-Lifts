# Design system: "Machine Room"

The look, the layout and the behaviour of every screen of the elevator platform.
Built on the Astryx design system (`@astryxdesign/core` 0.7.19), whose rules it
follows and does not repeat: run `pnpm exec astryx docs principles` and
`pnpm exec astryx docs layout` for them. This file says how Astryx is used *here*:
which theme, which frame, which pattern for which job, and for which person.

Status, 2026-12-06: in the code: theme, state tokens, grouped sidebar with the
New menu, command palette (Ctrl K), tables out of cards with page numbers past
25 rows, page header reference line, five tabs then More, the stage indicator
above the project tabs, the next-step strip (project page), long forms in a
drawer, Today in two columns, loading skeletons, photos in a lightbox, the
wording pass (Clients & buildings, People). Still to do: next-step strips on
the other record pages, the phone pass (sticky primary action at 360 px) and
relative dates.

---

## Contents

1. What is wrong today
2. Direction
3. Foundations: color, type, spacing, shape, elevation, motion, icons
4. The theme file
5. The frame: sidebar, top bar, phone bars
6. Page templates
7. Components and patterns
8. Each person's application
9. Writing
10. States: loading, empty, error, saved
11. Accessibility and phones
12. Rules: do and don't
13. Order of work
14. Review checklist

---

## 1. What is wrong today

Read from the code on 2026-12-06 (`src/ui/app-frame.tsx`, `src/ui/shell.tsx`,
`src/ui/status-badge.tsx`, the pages under `src/app/admin`).

| # | Problem | Where | Effect on people |
|---|---|---|---|
| 1 | The sidebar is one flat list of up to 13 entries, no groups | `NAVIGATION.admin` | Nothing stands out; the eye reads every entry every time |
| 2 | Status is shown with `Badge` | `StatusBadge` | Astryx keeps Badge for counts. Status and counts look the same; every row is full of coloured pills |
| 3 | Every table sits inside a `Card` | most list pages | Box inside box inside page; wasted padding; "card soup" |
| 4 | One width cap (1280) for every page | `AppFrame` `contentWidth={1280}` | Tables are squeezed on big screens while short forms stretch across them |
| 5 | The project page has up to 11 tabs | `projects/[id]/page.tsx` | People cannot find what they came for; the tab bar wraps on a laptop |
| 6 | Several buttons of equal weight in page headers | finance, inventory, invoice pages | No clear next step |
| 7 | Long forms open in a small dialog | invoice lines, elevator profile | Scrolling inside a modal; lost context |
| 8 | No global search shortcut; search is a separate page | header icon | Finding a record takes three clicks |
| 9 | Numbers use proportional figures | money, quantities, references | Columns of amounts do not line up |
| 10 | The dashboard stacks KPI tiles and lists in one long column | `admin/page.tsx` | The first screen shows totals, not what the person must do |
| 11 | No visual identity beyond a navy rail and a blue accent | theme | Looks like a template |

The rest of this file answers these eleven points.

---

## 2. Direction

### The idea

An elevator is run from a **machine room**: steel, painted metal, labelled
switches, a floor indicator that tells you exactly where the car is, and one
lit call button that tells you someone is waiting. That is the whole look:

- **Calm steel surfaces.** Cool grey page, white working surfaces, ink-navy
  rail. No gradients, no decoration.
- **Engraved labels.** Plex Sans, set like an equipment plate: condensed
  for titles, references and figures; regular for reading.
- **One lit signal.** Amber means *waiting on you*, and nothing else.
  A screen holds very few amber marks, so they are always seen.
- **A floor indicator.** Progress through stages (a project, a request, an
  invoice) is drawn as a row of numbered landings with the current one lit.
  This is the one memorable element of the product; everything around it
  stays quiet.

### Principles

1. **Next step first.** Every screen answers "what do I do now?" before
   "what is the state?". One primary action per region, in the same place.
2. **Rows, not boxes.** Records are rows in tables and lists. Cards are for
   widgets (a figure, a chart, a photo), never for structure.
3. **Show less, reveal on demand.** Five tabs at most, then "More". Filters
   folded until used. Details in a side panel, not a new page.
4. **One signal per meaning.** A color, an icon or a word means one thing
   across the whole product (tables in sections 3.1 and 3.7).
5. **Built for the hand that holds it.** Office people use a mouse on a wide
   screen; chiefs and technicians use a phone on a site; clients use a phone
   at home. Each gets a frame made for that.

---

## 3. Foundations

Every value below is a token of the theme (section 4). Pages never write a
color, a size or a radius: they use component props and token-backed
Tailwind utilities (`pnpm exec astryx docs tokens`).

### 3.1 Color

#### Base palette

| Name | Hex | Role |
|---|---|---|
| Shaft ink | `#14213D` | Navigation rail, page titles on light ground, primary text tint |
| Steel | `#EEF1F5` | Page background (`--color-background-body`) |
| Cabin white | `#FFFFFF` | Working surfaces: sections, tables, dialogs (`--color-background-surface`) |
| Hoist blue | `#1F5FD1` | Accent: primary buttons, links, selected items, focus (`--color-accent`) |
| Call amber | `#E8A317` | "Waiting on you" only: the indicator, the count in the sidebar, the next-action strip edge |
| Machined grey | `#5B6676` | Secondary text and icons (`--color-text-secondary`) |

Rules:

- Amber is never text on white (contrast 2.1:1). It is a fill with Shaft ink
  on it, or a 4 px edge, or a dot.
- Blue is for what can be clicked or is selected. A blue word that is not a
  link is a bug.
- Status colors come from Astryx (`--color-success`, `--color-warning`,
  `--color-error`, `--color-info` and their `-muted` and `on-` pairs).
  Do not invent more.

#### State colors

Each record state maps to one Token color (`Token color=…`) or one StatusDot
variant. This table replaces the `STYLE` map of `StatusBadge`.

| Meaning | Token color | StatusDot | Examples |
|---|---|---|---|
| Not started, draft, to come | `gray` | `neutral` | draft invoice, task to do, milestone to come |
| Moving, in progress | `blue` | `accent` | project active, task in progress, visit started |
| Waiting on someone | `orange` | `warning` | pending approval, report submitted, invoice partly paid |
| Done, approved, paid | `green` | `success` | task approved, invoice paid, visit closed |
| Wrong, late, refused | `red` | `error` | overdue, rejected, stock low, report returned |
| Stopped, archived | `gray` | `neutral` (with the word) | on hold, cancelled, deactivated |
| Out of service (elevator) | `red` | `error` + `isPulsing` on the elevator page only | elevator out of order |

- In a table, state is a **Token** (word plus color). In a dense list or a
  sidebar, a **StatusDot** with a tooltip.
- **Badge is for counts only**: unread notifications, tasks waiting, items in
  a tab.
- Color never carries meaning alone: the word or the icon is always there.

#### The rail

The sidebar is drawn in dark mode of the same theme (as today, through
`NavyRail`): Shaft ink ground, white labels, Hoist blue selection, amber
counts for "waiting on you".

### 3.2 Type

| Family | Use |
|---|---|
| **IBM Plex Sans** (400, 500, 600) | Everything people read: body, labels, tables, forms |
| **IBM Plex Sans Condensed** (500, 600) | Page titles, record references (`PRJ-2026-0042`), KPI figures, the floor indicator, table figures in money columns |

Both are loaded with `next/font/google` in `src/app/layout.tsx` and handed to
the theme as `--font-plex` and `--font-plex-condensed`. Condensed is applied
through the heading family token and one Tailwind utility (`font-condensed`)
registered against that variable; no page sets a font itself.

Scale: Astryx's geometric scale, base 14, ratio 1.2 (`typography.scale`).

| Use | Component | Notes |
|---|---|---|
| Page title | `Heading level={1}` | Condensed 600. One per page |
| Region title | `Heading level={3}` | Plex 600. Sections and panels |
| Body | `Text` with no props | Never shrink body copy |
| Support | `Text color="secondary"` | Demote with color, not size |
| Metadata | `Text type="supporting"` | Dates, authors, counts in rows |
| Figure | `Text` + `tabular-nums` | All money, quantities, counts, references |
| KPI figure | KPI tile (7.3) | Condensed 600, heading-2 size |

Rules:

- **Tabular figures everywhere a number can sit above another number.**
  Money, quantities, percentages, references, dates in tables.
- Money aligns right, with the currency after the amount (`12 450,000 TND`)
  as `formatMoney` already does.
- No all-caps labels, no letter-spaced eyebrows above headings.

### 3.3 Spacing and rhythm

Astryx's 4 px scale (`--spacing-0` to `--spacing-12`). Components take steps
(`gap={4}` is 16 px).

| Where | Step | px |
|---|---|---|
| Inside one item (label and value, icon and text) | `gap={1}`–`{2}` | 4–8 |
| Between fields of a form | `gap={4}` | 16 |
| Between groups inside a region | `gap={5}` | 20 |
| Between regions of a page | `gap={6}`–`{8}` | 24–32 |
| Page padding, wide screen | `padding={6}` | 24 |
| Page padding, phone | `padding={4}` | 16 |
| Section padding (text content) | `padding={4}` | 16 |
| Section padding around a Table or List | `padding={0}` | The component owns its inset |

One content line per region (Astryx "layout spacing"): every label in a region
starts on the same vertical line; only hover and selection backgrounds cross it.

### 3.4 Shape

Squarer than the neutral theme, like machined panels.

`radius: { base: 4, multiplier: 0.75 }` gives:

| Token | px | Use |
|---|---|---|
| `--radius-inner` | 3 | Tokens, checkboxes, small chips |
| `--radius-element` | 6 | Buttons, inputs, menu items |
| `--radius-container` | 9 | Sections, cards, dialogs, drawers |
| `--radius-page` | 21 | Bottom sheets on phones |
| `--radius-full` | 9999 | Avatars, StatusDots, the floor indicator landings |

### 3.5 Elevation

Flat by default. Separation comes from the steel/white contrast and from
dividers, not shadows.

| Token | Use |
|---|---|
| none | Sections, tables, the rail, the top bar |
| `--shadow-low` | Cards that are widgets (KPI tile, photo) |
| `--shadow-med` | Popovers, dropdown menus, the command palette |
| `--shadow-high` | Dialogs, drawers, bottom sheets, toasts |

### 3.6 Motion

Astryx motion tokens, theme `motion: { character: 'crisp' }`: things settle
without bouncing. Motion only answers an action:

- a dialog, drawer or sheet opening and closing;
- a row arriving from a live update (one highlight, `--duration-medium`);
- the floor indicator moving to the next landing after a stage change.

No entrance animation on page load, no hover lift on cards. Reduced motion is
respected by every Astryx component already.

### 3.7 Icons

Lucide, through `src/ui/icons.tsx` only. 20 px in the rail, 16 px inline.
One icon per meaning:

| Meaning | Icon | Meaning | Icon |
|---|---|---|---|
| Dashboard | `LayoutDashboard` | Maintenance | `Wrench` |
| Projects | `FolderKanban` | Contracts | `FileSignature` |
| Elevators | `ChevronsUpDown` | Clients & buildings | `Building2` |
| Tasks | `ListChecks` | Inventory | `Package` |
| Finance | `Wallet` | Reports | `ChartColumn` |
| Employees | `Users` | Audit log | `ScrollText` |
| Settings | `Settings` | Search | `Search` |
| Notifications | `Bell` | Waiting on you | `CircleAlert` (amber) |
| Add | `Plus` | Open record | `ChevronRight` |

An icon alone (no label) appears only in the collapsed rail, the top bar and
icon buttons, and always has a tooltip and an accessible name.

### 3.8 Density

| Area | Control size | Table density | Why |
|---|---|---|---|
| Office (`/admin`) | `md` | `balanced` (40 px rows) | Mouse, many rows |
| Dense registers (audit, movements) | `sm` | `compact` (32 px rows) | Scanning |
| Field (`/field`) and portal (`/portal`) | `lg` | lists, not tables | Thumb on a phone, gloves, sunlight |

Density is a theme decision (section 4, `adaptations`), never a page decision.

---

## 4. The theme file

`src/themes/elev/elevTheme.ts` becomes (verify every key with
`pnpm exec astryx docs author-a-theme definetheme` before writing, then
`pnpm theme:build`):

```ts
import {defineTheme} from '@astryxdesign/core/theme';
import {neutralTheme} from '@astryxdesign/theme-neutral';

// "Machine Room" (docs/DESIGN_SYSTEM.md). Light pages; the rail is drawn in
// the dark mode of this theme, so every dark value is the navy rail.
const INK = '#14213D';

export const elevTheme = defineTheme({
  name: 'elev',
  extends: neutralTheme,
  typography: {
    scale: {base: 14, ratio: 1.2},
    body: {family: 'var(--font-plex)', fallbacks: 'system-ui, sans-serif'},
    heading: {family: 'var(--font-plex-condensed)', fallbacks: 'var(--font-plex), system-ui, sans-serif'},
  },
  radius: {base: 4, multiplier: 0.75},
  motion: {character: 'crisp'},
  tokens: {
    '--color-accent': ['#1f5fd1', '#8ab4ff'],
    '--color-on-accent': ['#ffffff', INK],
    '--color-text-accent': ['#1f5fd1', '#8ab4ff'],
    '--color-text-secondary': ['#5b6676', '#b7c0cd'],
    '--color-background-body': ['#eef1f5', INK],
    '--color-background-surface': ['#ffffff', INK],
    '--color-warning': ['#e8a317', '#f0b93f'],
    '--color-on-warning': [INK, INK],
  },
  components: {
    'side-nav': {base: {backgroundColor: 'var(--color-background-body)', height: '100%'}},
  },
  // Phones and tablets in the field: larger text and controls.
  // adaptations: [{when: {pointer: 'coarse'}, tokens: {...}}]  ← fill from
  // `pnpm exec astryx docs author-a-theme theme-adaptations`.
});
```

Checks after a theme change: contrast of `--color-text-secondary` on steel and
on white (at least 4.5:1), amber with ink on it (at least 4.5:1), focus ring
visible on the navy rail.

---

## 5. The frame

### 5.1 Office frame (`/admin`, wide screen)

```
┌───────────┬─────────────────────────────────────────────────────────────┐
│ ▣ Elev    │ Projects / Tower B      [ Search…   Ctrl K ]   ● Live  🔔3  (A)│  top bar 56
│ Office    ├─────────────────────────────────────────────────────────────┤
│ [+ New ▾] │                                                             │
│           │   page (template A–F, section 6)                            │
│ WORK      │                                                             │
│ ▸ Today 4 │                                                             │
│   Projects│                                                             │
│   Tasks  2│                                                             │
│   Elevators                                                             │
│ SERVICE   │                                                             │
│   Maintenance 1                                                         │
│   Contracts                                                             │
│ BUSINESS  │                                                             │
│   Clients & buildings                                                   │
│   Inventory                                                             │
│   Finance │                                                             │
│   Reports │                                                             │
│ ADMIN     │                                                             │
│   People  │                                                             │
│   Audit log                                                             │
│   Settings│                                                             │
│ ───────── │                                                             │
│ « Collapse│                                                             │
└───────────┴─────────────────────────────────────────────────────────────┘
  rail 256 (collapsed 64)
```

(The group names above are drawn in capitals only in this sketch; on screen
they are sentence case, secondary color.)

### 5.2 Sidebar

Component: `SideNav` inside `NavyRail`, with `SideNavHeading`, `SideNavSection`,
`SideNavItem`.

| Part | Spec |
|---|---|
| Width | 256; `collapsible` with button, collapsed rail 64 showing icons with tooltips. Choice remembered per browser |
| Header | `SideNavHeading heading="Elev" subheading="Office"`: the product name and the area. Links home |
| Top content | One **"New"** button (`DropdownMenu`, primary) listing only what this person may create: project, task, maintenance request, invoice, purchase, employee. Replaces the scattered "New …" buttons as the fastest path |
| Sections | Four groups, titles visible: **Work**, **Service**, **Business**, **Admin**. A group with no visible item is not drawn |
| Items | Label, icon, `endContent` count. Selected item: blue tint, never only color (the item also gets `aria-current`) |
| Counts | `Badge` with the number of things **waiting on this person** in that module (tasks to review, requests to triage, invoices overdue). Amber when it is the person's own action, neutral otherwise. No count when zero |
| Footer | The account (avatar, name, role) with Change password and Sign out, moved out of the top bar to free it for search |
| Order inside groups | Most used first, as listed below |

Groups and their items (each item still appears only to people allowed to use it):

| Group | Items |
|---|---|
| Work | Today (the dashboard, renamed: it is a work list), Projects, Tasks, Elevators |
| Service | Maintenance, Contracts |
| Business | Clients & buildings, Inventory, Finance, Reports |
| Admin | People (employees), Audit log, Settings |

A person with five items or fewer (finance, a project manager) sees no group
titles: the list is short enough.

### 5.3 Top bar

Component: `TopNav` (`label="Workspace"`), 56 high, white, divider at the bottom.

| Slot | Content |
|---|---|
| `startContent` | Breadcrumbs of the current page (moved up from the page header) |
| `centerContent` | Search field that opens the **command palette** (`CommandPalette`, width 640). Shortcut `Ctrl K` / `⌘ K`, shown with `Kbd` |
| `endContent` | Live state (`StatusDot`, `accent` and pulsing while connected, `neutral` with "Offline" when not), Notifications (`IconButton` + `Badge` count), Help (`IconButton`, opens a short "How do I…" drawer) |

The command palette (one place to go anywhere):

- With no text: the last 8 records opened, then actions ("New project",
  "New task", "Record a payment"…) allowed to the person.
- With text: results from `searchEverything` grouped by kind (projects, tasks,
  elevators, customers, invoices), and matching actions. References match
  exactly (`PRJ-2026-0042`, `INV-2026-0007`).
- Enter opens the record; the `/admin/search` page stays for long result lists.

### 5.4 Phone frames

| Area | Phone frame |
|---|---|
| Office | Top bar with a menu button; the sidebar opens as a drawer from the start edge (`AppShell mobileNav`). Search icon opens the palette full screen |
| Field (chief, technician) | Top bar: area name, Live dot, bell. **Bottom bar** of 3 destinations: Today, Projects, Alerts (as today, `TabList size="lg" layout="fill"`). Primary action of a screen sits in a sticky footer above the bottom bar |
| Portal (client) | Same as field: Overview, Buildings, Requests; the bell in the top bar; "Report a problem" as the sticky primary action on Overview |

Breakpoint: 768 (`PHONE` in `app-frame.tsx`). Between 768 and 1024 the rail
starts collapsed.

---

## 6. Page templates

Every page is one of these. Region budgets follow Astryx "scaffold":
tables fill their region; forms and text cap.

### A. Today (home of each office person)

```
Today, Saturday 6 December                         [ + New ▾ ]
┌─ Waiting on you (amber edge) ─────────────────────────────────┐
│ ● Approve task "Install guide rails"   Tower B   due today  [Review] │
│ ● Triage request MR-2026-0031          Hotel Lac           [Open]   │
│ ● Invoice INV-2026-0004 is 12 days overdue                 [Open]   │
└───────────────────────────────────────────────────────────────┘
┌ figure ┐┌ figure ┐┌ figure ┐┌ figure ┐       ← 4 KPI tiles max, each a link
└────────┘└────────┘└────────┘└────────┘
Due this week (rows)                  │ Recent activity (rows)
                                      │
```

- First region: **Waiting on you**, a `List` of the person's own actions,
  each with its one button. Empty: "Nothing waits on you." in secondary text,
  one line, no illustration.
- Then at most four KPI tiles that matter to this role (section 8), each
  opening the filtered list behind it.
- Then two columns (`Grid columns 2`, one on a phone): what is due this week,
  and recent activity.
- Width: fill, max 1440.

### B. List

```
Projects                                          [ + New project ]
[ Search in projects… ] [Status ▾] [Customer ▾] [Manager ▾]   12 of 48   [Export]
┌──────────────────────────────────────────────────────────────────┐
│ Reference   Project          Customer     Stage       Due     State │
│ PRJ-…0042   Tower B lift 2   Immo Sfax    ▣▣▣▣□□ 4/6  12 Dec  ● In progress│
│ …                                                                  │
└──────────────────────────────────────────────────────────────────┘
                                     ‹ 1 2 3 › 25 per page
```

- Header: title, one primary button.
- `Toolbar` under the title: search field first, then up to three filter
  selects, the result count, then Export (secondary). More filters fold into
  a "Filters" popover.
- Filters live in the address (as today with `next/form`), so a filtered list
  can be shared and the back button works.
- The table sits in a `Section padding={0}`, not a Card. `Table density="balanced" hasHover`.
  The first column is the reference or name and is the link; the whole row
  is clickable on a phone.
- `Pagination` at the bottom (25 per page, `getPageHref`), replacing the fixed
  row limits (300, 500…).
- Width: fill.

### C. Record (project, elevator, task, request, invoice…)

```
Projects / Tower B
PRJ-2026-0042  Tower B lift 2                     [ Move to next stage ]  [⋯]
Immo Sfax, Sfax  ● In progress  Manager: S. Ben Ali
┌─ Next step (amber edge when it is yours) ─────────────────────────┐
│ 3 tasks wait for approval. Review them to move to "Testing".  [Review] │
└──────────────────────────────────────────────────────────────────┘
 ① Contract ─ ② Survey ─ ③ Shaft ─ [④ Installation] ─ ⑤ Testing ─ ⑥ Handover   ← floor indicator
[ Overview | Tasks 12 | Elevators 2 | Documents 5 | Finance | More ▾ ]
┌──────────────────────────────────────────┬───────────────────────┐
│ tab content                              │ Details (side panel)  │
│                                          │ Customer, site, team, │
│                                          │ dates, contract value │
└──────────────────────────────────────────┴───────────────────────┘
```

- **Header**: reference (condensed, tabular), name, then one line of
  context: customer, state Token, owner. One primary action (the next state
  change); every other action in a `MoreMenu` (`⋯`).
- **Next step strip**: one sentence and one button saying what moves this
  record forward, from its state. Amber edge when the action belongs to the
  viewer, neutral when it belongs to someone else ("Waiting for Karim to
  submit the report"). Hidden when nothing is pending.
- **Floor indicator** (section 7.4) for records that move through stages.
- **Tabs**: five at most, by use. Projects: Overview, Tasks, Elevators,
  Documents, Finance (finance people only); Milestones, Materials, Completion,
  Handover and Activity go under "More". The tab label carries a count when
  useful.
- **Side panel** on wide screens (`LayoutPanel width={340}` at the end): the
  record's facts (`MetadataList`). On a phone the facts move to the top of
  Overview.
- Width: fill; the side panel has its own budget.

### D. Forms

| Size of the form | Container |
|---|---|
| Up to 5 fields, one decision (approve, reject with reason, record payment) | `Dialog`, width 480 |
| 6 to 15 fields, or a form that needs the page behind it (edit elevator profile, add supplier, record expense) | `Drawer side="end" width={560} purpose="form"` |
| A document with lines or several steps (invoice, purchase, new project, final completion) | Full page, `Layout contentWidth={720}`, sticky footer with Cancel and Save |
| On a phone | Dialogs become `BottomSheet`; drawers and full pages become full screen |

Inside every form: `FormLayout`, labels above fields, hints under them,
required fields marked by the field component, errors at the field
(`FieldStatus`) and a summary `Banner` at the top when the server refuses.
The primary button names the result ("Record the payment"), never "Submit".
Saving closes the container and shows a `Toast`.

### E. Settings and reference data

`Layout contentWidth={720}`, settings tabs on top (as today), each group a
`Section` with a heading and a short sentence; tables of reference data in
`Section padding={0}`.

### F. Field task (phone)

```
‹ Tower B                                 ● Live  🔔
Install guide rails
● In progress   Due today   Elevator E-2
──────────────────────────────────
What to do
Text of the instructions…
Photos  [+ Add]   ▢ ▢ ▢
Checklist
 ☑ Brackets fixed
 ☐ Rails aligned
──────────────────────────────────
[        Submit for approval        ]   ← sticky, lg, full width
 Today      Projects      Alerts        ← bottom bar
```

One large button, the one the state allows. Everything else is reading.
Photos are taken straight from the camera (`FileInput accept="image/*"`).

---

## 7. Components and patterns

The shared building blocks in `src/ui`, and what each must look like.

### 7.1 Page header (`Page`)

- Props stay: `title`, `crumbs`, `actions`. New: `reference` (shown before
  the title in condensed tabular figures), `context` (the one line under the
  title), `primary` (one button) and `more` (menu items).
- Crumbs move to the top bar (5.3). On a phone the page shows a back link
  instead ("‹ Tower B").
- Only one primary button. `actions` with more than one primary is a review
  failure.

### 7.2 Next-step strip

New component `NextStep({ text, action, isMine })`: a `Section` with a 4 px
start edge (amber when `isMine`, border color otherwise), one sentence, one
button. Used on Today (one per item) and on every record page. Its text comes
from a function per record kind in `src/domain` (for example
`nextStepOfProject(project, ctx)`), so the rule is written once and tested.

### 7.3 KPI tile

`KpiCard` keeps its props. Look: `Card` with `--shadow-low`, label in
secondary text, the figure in condensed tabular heading-2, one line of note,
the whole tile a link. At most four per page; a figure that cannot be acted
on is not a tile.

### 7.4 Floor indicator (signature element)

New component `FloorIndicator({ stages, current, label })` built from
`Stepper` (or `Indicator` if it fits better; read both with
`pnpm exec astryx component`).

- Each stage is a landing: a round number (`--radius-full`), its name under it
  on wide screens and only the current name on a phone.
- Passed landings: ink outline, check. Current: filled Hoist blue with white
  number, name in semibold. Next landings: grey outline.
- When the stage changes (live update), the fill moves to the next landing
  with `--duration-medium` (crisp ease). Reduced motion: no movement, instant.
- Used for project stages, maintenance request lifecycle, invoice lifecycle
  (draft, issued, paid), final completion review.

### 7.5 State: `StatusToken` and `StatusDot`

`StatusBadge` is replaced by `StatusToken({ status })` (Token with the color
of table 3.1) and, for dense lists, `StatusDot` with `tooltip`. The status map
moves to `src/domain/status-colors.ts`, keyed by the same status keys, so the
mapping is written once.

### 7.6 Tables (`DataTable`)

- In `Section padding={0}`, never in a Card.
- `density="balanced"`, `hasHover`, `textOverflow="truncate"` for names with
  the full text in a tooltip.
- Columns: identity first (reference or name, linked), then what people sort
  by, state near the end, actions last and right-aligned.
- Numbers right-aligned, tabular. Dates `12 Dec 2026`; within 7 days, relative
  ("in 2 days", "yesterday") with the exact date in a tooltip.
- Row actions: one visible ghost button at most; more in a row `MoreMenu`.
- Empty table: `EmptyState isCompact` inside the section with one action.
- Long lists: `Pagination` (B).

### 7.7 Lists (`RecordRows`, `TaskRows`)

For single-line records on narrow regions and on phones: `List hasDividers`,
title in semibold, one line of metadata in supporting text, state as
`StatusDot`, chevron at the end when it opens something. Row height 48 on
phones (touch), 40 on wide screens.

### 7.8 Tabs (`PageTabs`)

Five visible, the rest in "More" (`MoreMenu` at the end of the `TabList`).
Counts as `Badge` only for things to act on (tasks open), not for totals.
Tabs are links in the address (as today).

### 7.9 Facts (`MetadataList`)

Record facts in the side panel: `MetadataList` single column, labels at the
start (width 120). Empty values shown as "Not recorded" in secondary text,
never a dash.

### 7.10 Buttons

| Kind | Variant | Rule |
|---|---|---|
| The next step of a region | `primary` | One per region |
| Other actions | `secondary` | At most two visible, the rest in `MoreMenu` |
| Row and inline actions | `ghost`, `sm` | One per row visible |
| Destructive | `destructive` in the confirming dialog only | The first button that leads there is `secondary` ("Cancel invoice"), the dialog's button is destructive |

Icons on buttons only for Add (`Plus`) and Export (`Download`).

### 7.11 Dialogs, drawers, sheets (`ActionDialog`)

`ActionDialog` grows a `container` prop: `dialog` (default), `drawer`. On a
phone both become a `BottomSheet` or full screen (as today for dialogs). The
title repeats the button that opened it; the description says what will
happen in one sentence.

### 7.12 Feedback

| Situation | Component |
|---|---|
| Saved, sent, deleted | `Toast` (info), 4 s, with "Undo" when the action can be undone |
| Server refused a form | `Banner` at the top of the form + field errors |
| Something about the whole page (read-only, blocked, offline) | `Banner` under the page header |
| Live change by someone else on this record | `Toast` "Updated by Karim just now" and the row highlights once |

### 7.13 Files and photos

Galleries: `Grid` of `Thumbnail` (small copies, X-007), 4 per row on wide
screens, 3 on phones; a click opens `Lightbox` with next and previous, not a
new browser tab. Documents: rows with file kind, size, author, date.

### 7.14 Activity

`ActivityRows` as a vertical timeline: time on the start, a small dot, the
sentence, the person in supporting text. Grouped by day ("Today",
"Yesterday", "3 December").

### 7.15 Numbers, money, dates

- `formatMoney`, `formatQuantity`, `formatDate`, `formatDateTime` stay the
  only formatters; add `formatRelative` for the 7-day window.
- Totals rows in tables: semibold, top divider.
- Negative money in error color with a minus sign, never parentheses.

---

## 8. Each person's application

| Person | Device | Home ("Today") shows first | KPI tiles (max 4) | Sidebar |
|---|---|---|---|---|
| Super Admin | Laptop | Accounts to approve, system warnings, waiting-on-you of every module | Active projects, delayed projects, open requests, money owed | All groups |
| Admin | Laptop | Tasks to review, requests to triage, deadlines this week | Active projects, delayed, open requests, low stock | Work, Service, Business (no finance unless granted), Admin (people) |
| Project Manager | Laptop, sometimes phone | Tasks of their projects to review, blocked tasks, milestones late | Their projects, tasks overdue, waiting approval, due this week | Work, Service |
| Finance | Laptop | Invoices overdue, expenses to pay this week, drafts to issue | Owed to us, received this month, expenses unpaid, projects with negative margin | Business (Clients, Finance, Reports), no groups (short) |
| Project Chief | Phone on site | Today's tasks and visits in order, then what was returned to them | none (phone) | Bottom bar: Today, Projects, Alerts |
| Technician | Phone on site | Today's visits, each with address and a "Start" button | none | Bottom bar: Today, Projects, Alerts |
| Client | Phone or laptop | Their elevators' state (in service / out of service), open requests with next appointment, one "Report a problem" button | none | Bottom bar: Overview, Buildings, Requests |

Rules that follow:

- **Nobody sees a module they cannot use**: as today, and also no group title
  for an empty group, no tile for a figure they may not read.
- **The phone areas never show tables.** Lists of 48 px rows.
- **The client never sees internal words** (task, chief, approval,
  intervention): they see "visit", "technician", "done".

---

## 9. Writing

- Sentence case everywhere. No capitals for labels.
- Buttons say what happens: "Record the payment", "Approve task",
  "Send for approval". The toast repeats it: "Payment recorded."
- Empty states invite the next action: "No invoice yet. Create the first one
  from a project." with a button.
- Errors say what to change: "The amount is more than what is owed
  (1 200,000 TND)." Never "Invalid input".
- Dates as people say them: "today", "tomorrow", "in 3 days", "12 December".
- Names of things are the same on every screen: a "request" is never also a
  "ticket"; "Clients & buildings" everywhere, not "Customers" on one page.
  A glossary of these words lives at the end of this file (to fill as screens
  are reworked).
- No "Please", no exclamation marks, no apologies.

---

## 10. States

| State | Look |
|---|---|
| Loading a page | `Skeleton` shaped like the template (header line, toolbar, 8 rows), from `loading.tsx` of each route |
| Loading a button's action | The button shows a `Spinner` and stays the same width; other buttons are disabled |
| Empty list | `EmptyState` with one action (or none if the person cannot act) |
| Nothing waits on you | One line of secondary text, no illustration |
| Error loading | `Banner` error with "Try again" |
| Offline (live stream lost) | Live dot turns neutral "Offline"; a `Banner` after 30 s: "Changes by others will show when the connection is back." |
| Saved | `Toast` |
| Not allowed | The action is not shown. A page the person may not open answers "not found" (as today) |

---

## 11. Accessibility and phones

- Contrast: text 4.5:1, large figures and icons 3:1, checked on steel, on
  white and on the navy rail.
- Every icon-only button has an accessible name and a tooltip.
- Focus ring visible on every interactive element, also on the rail.
- Keyboard: `Ctrl K` palette, `Esc` closes, `/` focuses the list search,
  tab order follows reading order; tables navigable by keyboard (Astryx Table).
- Touch targets 44 px minimum in field and portal (control size `lg`).
- Phone layout tested at 360 px width; no horizontal scroll except inside a
  table region.
- Live regions: toasts announced politely; the Live dot state has text for
  screen readers.
- Reduced motion respected (Astryx default).

---

## 12. Rules: do and don't

| Do | Don't |
|---|---|
| One primary action per region | Two blue buttons side by side |
| Tables in `Section padding={0}` | Tables inside Cards |
| Token or StatusDot for state | Badge for state |
| Badge for counts of things to act on | Badge as decoration |
| Five tabs, then More | Eleven tabs in a wrapping row |
| Drawer for long forms | Scrolling forms inside small dialogs |
| Tabular figures for numbers | Proportional digits in money columns |
| Amber only for "waiting on you" | Amber for warnings, highlights or brand |
| Color + word for every state | Color alone |
| Theme tokens and component props | `style={{}}`, hex values, raw `<div>`/`<span>` (AGENTS.md) |
| Density set in the theme | Gaps and paddings changed page by page |

---

## 13. Order of work

Each step leaves the product usable. Times are for one developer.

| # | Step | Files | Fixes (section 1) | Time |
|---|---|---|---|---|
| 1 | Theme: palette, condensed font, radius, motion; build | `src/themes/elev/elevTheme.ts`, `src/app/layout.tsx` | 11, 9 | 2 h |
| 2 | State tokens: `status-colors.ts`, `StatusToken`, replace `StatusBadge` | `src/domain`, `src/ui/status-badge.tsx` and its users | 2 | 3 h |
| 3 | Sidebar: groups, "New" menu, account in footer, collapsible, counts of waiting work | `src/ui/shell.tsx`, `src/ui/app-frame.tsx` | 1 | 4 h |
| 4 | Top bar: breadcrumbs, command palette with `Ctrl K` | `app-frame.tsx`, new `src/ui/command-palette.tsx`, a server action over `searchEverything` | 8 | 5 h |
| 5 | Tables out of Cards; `Section padding={0}`; Pagination on lists | every list page, `DataTable` | 3, 4 | 6 h |
| 6 | Page header with one primary + More; Next-step strip | `Page`, new `NextStep`, `src/domain/next-step.ts` | 6 | 6 h |
| 7 | Record template: five tabs + More, side panel with facts, floor indicator | project, elevator, request, invoice pages, `PageTabs`, new `FloorIndicator` | 5 | 8 h |
| 8 | Forms: Drawer container, full-page invoice and purchase | `ActionDialog`, finance and inventory pages | 7 | 5 h |
| 9 | Today page per role | `src/app/admin/page.tsx`, `src/modules/dashboard` | 10 | 6 h |
| 10 | Phone pass: field and portal at 360 px, sticky primary, Lightbox | field and portal pages | – | 5 h |
| 11 | Loading skeletons, toasts, writing pass with the glossary | `loading.tsx` per route, all copy | – | 4 h |

About 54 hours in all. Steps 1 to 3 change how every screen feels and take
about a day and a half: start there.

After each step: `pnpm exec tsc --noEmit`, `pnpm exec eslint src --quiet`,
`pnpm exec astryx doctor --built <build dir>`, and a look at the touched
screens on a wide screen and at 360 px.

---

## 14. Review checklist

For any new or changed screen, answer each with yes:

1. Is it one of the templates A to F?
2. Does the first region say what this person should do next?
3. Is there exactly one primary button per region?
4. Are records rows (Table or List) and not Cards?
5. Is every state a Token or a StatusDot with a word, and every Badge a count?
6. Are numbers tabular and right-aligned in tables?
7. Are there five tabs or fewer before "More"?
8. Does a long form open in a Drawer or its own page?
9. Is amber used only for "waiting on you"?
10. Does it work at 360 px with no horizontal page scroll?
11. Can it be used with the keyboard alone, with visible focus?
12. Does the text use the glossary words and name the result on each button?
13. Does it use only components, props and token-backed utilities (no `style`, no hex, no raw `div`)?

---

## Glossary

| Word on screen | Means | Not |
|---|---|---|
| Project | An installation job for a customer | job, order |
| Elevator | One lift unit, with its reference | lift, unit, device |
| Task | A piece of project work given to a person | job, todo |
| Request | A client's or office's call for maintenance | ticket, case |
| Visit | A technician's trip for a request | intervention (internal only) |
| Clients & buildings | Customers and their sites | accounts, customers (alone) |
| People | Employees with an account | users, staff |
| Waiting on you | An action only you (or your role) can take | pending, todo |
