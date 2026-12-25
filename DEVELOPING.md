# Developing Nothing Due

## Build

Needs Node 22.1 or later (any OS) and npm. The Canvas address is in `canvas.config.json`. Change it there to build for another school.

    npm ci
    npm run build

- **Chrome:** in `chrome://extensions` with Developer mode on, choose "Load unpacked" and select `dist/chromium`.
- **Zen or Firefox (140 or later):** in `about:debugging#/runtime/this-firefox`, choose "Load Temporary Add-on" and
  select `dist/firefox/manifest.json`. It and its data are removed when the browser closes.

## How it fits together

1. `src/content.ts` runs on every Canvas page. It reads Courses and Grades pages with `src/readers`, and says when a student is signed in.
2. `src/readers` has one reader per page type. A page that does not look as expected is rejected whole.
3. `src/background.ts` checks where the message came from, `src/validate.ts` checks its contents.
4. `src/sync-run.ts` then opens the pages that are due in background tabs, three at a time, and closes them. `src/sync.ts` decides what is due.
5. `src/store.ts` saves it in one transaction. Records Canvas stops listing are marked, never deleted.
6. `src/personal-store.ts` saves what you create, such as tasks, notes and the layout, in a separate database that syncing never touches.
7. `src/newtab.tsx` opens the workspace in `src/app`, which loads the data and gives it to the widgets in `src/widgets`.

To add a widget: write its file in `src/widgets` and list it in `src/widgets/index.ts`.

To support another page: add its type to `src/types.ts`, a reader to `src/readers`, a check to `src/validate.ts`,
its saving to `src/store.ts`, and when it is due to `src/sync.ts`.

## Tests

    npm test
    npm run typecheck
    npm run e2e:chromium
    npm run e2e:firefox

The e2e tests use the installed Chrome and Zen (or Firefox) with throwaway profiles and mock pages. Set `CHROME_PATH` or
`FIREFOX_PATH` to use another browser. `e2e/layout.mjs` moves and resizes widgets in pages
served from a local address, because extension pages cannot be reached in Firefox. Starting Zen this way installs an update it has already downloaded.

## Release

Zen and Firefox only keep add-ons signed by Mozilla. Signing does not list it publicly. The upload has the code and the Canvas address, no data.

1. Raise `version` in `package.json` (`npm version <version> --no-git-tag-version`), commit, and run `npm run release`. The files are saved in `release/<version>`.
2. Sign in at <https://addons.mozilla.org/developers/addon/submit/distribution>, choose "On your own", and upload
   `upload-to-mozilla-<version>.zip`. When asked about source code, answer yes and upload `source-for-mozilla-<version>.zip`, because the build bundles files.
3. When Mozilla's email arrives, download the signed `.xpi` from the Developer Hub and run `npm run release -- path/to/file.xpi`.
4. On GitHub, make a release with the tag `v<version>` and attach the `.xpi`, `updates.json` and the Chrome zip. Every release needs all three,
   because installed copies read `updates.json` from the latest one.

To reproduce the build for review: `npm ci`, then `npm run build`. The result is `dist/firefox`.
