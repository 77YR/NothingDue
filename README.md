CANVAS_URL=https://utdallas.instructure.com/

# Canvas Done Better

A browser extension for Chrome and Firefox-based browsers. It saves the Canvas pages you open and shows
them on a New Tab workspace of widgets you arrange yourself, including offline. The widgets are To-do,
Assignments, Courses, Calendar and Notes.

It reads two pages: Courses, and each course's classic Grades page. It makes no requests to Canvas, reads no cookies,
and stores everything in the extension's own IndexedDB. It does not save scores or instructor comments.

## Build and load

Needs Node 22.1 or later. The Canvas address is in `canvas.config.json`.

    npm install
    npm run build

- **Chrome:** open `chrome://extensions`, turn on Developer mode, choose "Load unpacked" and select `dist/chromium`.
- **Zen or Firefox (140 or later):** open `about:debugging#/runtime/this-firefox`, choose "Load Temporary Add-on" and
  select `dist/firefox/manifest.json`. A temporary add-on and its data are removed when the browser closes. Keeping it
  needs a version signed by Mozilla.

Then open your Canvas Courses page and the Grades page of each course. Open a new tab, or click the toolbar button.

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
`FIREFOX_PATH` to use another browser. Starting Zen this way installs an update it has already downloaded.

## Known limits

- Data is as fresh as your last visit to each Grades page.
- The newer Canvas Grades page is not supported and is reported as unreadable.
- Exact due dates come from undocumented data inside the page. Canvas can change it at any time.
- Being signed out is not shown as such. The list shows how old each course's data is.
- Canvas mobile, observer and teacher views are not supported.
