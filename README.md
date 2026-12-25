CANVAS_URL=https://utdallas.instructure.com/

# Nothing Due

Your deadlines, grades and tasks in one place.

A browser extension for Chrome and Firefox-based browsers. It saves the Canvas pages you open and shows
them in a workspace of widgets you arrange yourself, including offline. The widgets are Today,
What changed, To-do, Assignments, Courses, Calendar, Notes, Grades, Focus timer and Quick links.

It reads two pages: Courses, and each course's classic Grades page. It makes no requests to Canvas, reads no cookies,
and stores everything in the extension's own IndexedDB. It saves your scores, but not course totals
or instructor comments.

## Build and load

Needs Node 22.1 or later. The Canvas address is in `canvas.config.json`.

    npm install
    npm run build

- **Chrome:** open `chrome://extensions`, turn on Developer mode, choose "Load unpacked" and select `dist/chromium`.
- **Zen or Firefox (140 or later):** open `about:debugging#/runtime/this-firefox`, choose "Load Temporary Add-on" and
  select `dist/firefox/manifest.json`. A temporary add-on and its data are removed when the browser closes. To keep it,
  install a signed version instead, as below.

Then open your Canvas Courses page and the Grades page of each course. Click the extension's toolbar button to open
your workspace. In Chrome, use the puzzle icon to pin the button. Your New Tab page stays as it is.

## Arrange the workspace

- **Bar:** the same on every page. It leads to Workspace, Work, Grades and Settings, and the name leads back to the workspace.
- **Move:** drag a widget by its title bar.
- **Resize:** drag its right edge, bottom edge or bottom right corner, or use the width and height buttons in its ⋮ menu.
- **Keyboard:** focus the dots beside the title. Arrow keys move the widget, Shift and arrow keys resize it.
- **Add or reset:** "Add widgets". To remove a widget, use its ⋮ menu. "Settings" in the bar
  at the top opens a page with five sections: Personal (earlier semesters, backup, "Clear Canvas data"), Appearance, Courses, Widgets and Grades.
- **Courses:** in Settings, give a course a nickname, a color and details, or hide it. Hidden courses still count in the GPA.
- **Today:** what is overdue, due today, tomorrow and soon. "Plan today" puts something on today's list without touching its due date.
- **What changed:** new assignments, moved due dates and new grades, found by comparing each Grades page with your last visit to it.
  Its button opens the Grades pages that are more than a day old in new tabs, where they are read as usual.
- **To-do:** "Edit" adds your own target date, estimate, notes and steps. They never change the Canvas due date.
- **Work page:** "Work" in the bar. A focus timer with breaks, your tasks, notes and quick links, and a history of your focus time.
- **Quick links:** the common Canvas pages are always there. Add your own below them.
- **Backup:** saves what you made to a file, and loads it in another browser. The file is not encrypted and has no Canvas data.
- **Grades page:** "Grades" in the bar. It starts on your overall GPA, and the list beside it has a page for each course. Each page has a
  graph, a calculator, what-if scores and "What do I need?". A course page ends with that course's weights and cutoffs, the same
  ones as in Settings. What-if scores last while the page is open and are never saved.
- **Grades widget:** switch between List, Graph and GPA at its top. "Weights" in its ⋮ menu opens Settings, Grades, where you set each course's
  weights, dropped scores, letter cutoffs and credit hours, and copy them to other courses. Weights that Canvas shows are filled in.
  Course grades and the GPA are estimates from graded work. The GPA graph goes by due dates, because Canvas does not say when
  work was graded.

Wide windows have 12 columns, windows under about 1000 pixels have 6, and very narrow ones have 1. Each remembers its own arrangement.

## Keep it in Zen or Firefox

Mozilla signs the extension without listing it publicly. The upload contains the code and your Canvas address, not your data.

1. For an update, first raise `version` in `package.json`. Commit, then run `npm run package:firefox` and
   `npm run package:source`. Both files are saved in `release`.
2. Sign in at <https://addons.mozilla.org/developers/addon/submit/distribution> with your own Mozilla account, choose
   "On your own", and upload `nothing-due-<version>.zip`.
3. When asked about source code, answer yes and upload `source-<version>.zip`, because the build bundles files.
4. When Mozilla's email arrives, open the version in the Developer Hub and save its `.xpi` file.
5. Remove the temporary add-on, then in `about:addons` use the gear menu, "Install Add-on From File", and pick the `.xpi`.

To reproduce the build for review (any OS, Node 22.1 or later, npm): `npm ci`, then `npm run build`. The result is `dist/firefox`.

## How it fits together

1. `src/content.ts` runs on the two Canvas pages and calls `src/readers`.
2. `src/readers` has one reader per page type. A page that does not look as expected is rejected whole.
3. `src/background.ts` checks where the message came from, `src/validate.ts` checks its contents.
4. `src/store.ts` saves it in one transaction. Records Canvas stops listing are marked, never deleted.
5. `src/personal-store.ts` saves what you create, such as tasks, notes and the layout, in a separate database that syncing never touches.
6. `src/newtab.tsx` opens the workspace in `src/app`, which loads the data and gives it to the widgets in `src/widgets`.

To add a widget: write its file in `src/widgets` and list it in `src/widgets/index.ts`.

To support another page: add its type to `src/types.ts`, a reader to `src/readers`, a check to `src/validate.ts`,
its saving to `src/store.ts`, and its address to `content_scripts` in `build.mjs`.

## Tests

    npm test
    npm run typecheck
    npm run e2e:chromium
    npm run e2e:firefox

The e2e tests use the installed Chrome and Zen (or Firefox) with throwaway profiles and mock pages. Set `CHROME_PATH` or
`FIREFOX_PATH` to use another browser. `e2e/layout.mjs` moves and resizes widgets in pages
served from a local address, because extension pages cannot be reached in Firefox. Starting Zen this way installs an update it has already downloaded.

## Known limits

- Data is as fresh as your last visit to each Grades page.
- The newer Canvas Grades page is not supported and is reported as unreadable.
- Exact due dates come from undocumented data inside the page. Canvas can change it at any time.
- Scores were checked against one real course. Course totals are not read, because that course hides them.
- Being signed out is not shown as such, because the sign-in pages are outside what the extension may read. The list shows how old each course's data is.
- Canvas mobile, observer and teacher views are not supported.
