// Builds dist/chromium and dist/firefox for the address in canvas.config.json (CANVAS_URL overrides it).
import { build } from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';

const config = JSON.parse(await readFile('canvas.config.json', 'utf8'));
const url = URL.parse(process.env.CANVAS_URL ?? config.canvasUrl ?? '');
const local = url?.hostname === 'localhost';
if (!url || (url.protocol !== 'https:' && !local)) {
  console.error('Set canvasUrl in canvas.config.json to your Canvas address, such as https://yourschool.instructure.com');
  process.exit(1);
}

/** Where releases are. An installed copy keeps the address it was signed with, so a later change does not reach it. */
const REPOSITORY = 'https://github.com/77YR/NothingDue';

// Match patterns cannot carry a port, so the background script also checks the exact origin.
const site = `${url.protocol}//${url.hostname}`;
const { version } = JSON.parse(await readFile('package.json', 'utf8'));

const common = {
  manifest_version: 3,
  name: 'Nothing Due',
  version,
  description: 'Your deadlines, grades and tasks in one place. Reads your Canvas courses and grades, and saves them on this device only.',
  // Keeps the browser from evicting saved notes and tasks when the disk is nearly full.
  // `storage` keeps how the last sync went. Neither makes the browser ask anything.
  permissions: ['unlimitedStorage', 'storage'],
  action: { default_title: 'Open your workspace' },
  options_ui: { page: 'settings.html', open_in_tab: true },
  content_scripts: [
    // Every page, to notice a sign-in wherever Canvas leads after it. Only Courses and Grades pages are read.
    { matches: [`${site}/*`], js: ['content.js'] },
  ],
};

const targets = {
  chromium: {
    engine: 'chrome120',
    manifest: { ...common, minimum_chrome_version: '120', background: { service_worker: 'background.js' } },
  },
  firefox: {
    engine: 'firefox140',
    manifest: {
      ...common,
      // Firefox has no extension service workers, and lets the user withhold site access.
      background: { scripts: ['background.js'] },
      host_permissions: [`${site}/*`],
      browser_specific_settings: {
        gecko: {
          // The app's first name. A new ID would be a new add-on without the saved data.
          id: 'canvas-done-better@local',
          strict_min_version: '140.0',
          // Installed copies look here for a new version. `npm run release` makes the file.
          update_url: `${REPOSITORY}/releases/latest/download/updates.json`,
          data_collection_permissions: { required: ['none'] },
        },
      },
    },
  },
};

const root = process.env.OUT_DIR ?? 'dist';
for (const [target, { engine, manifest }] of Object.entries(targets)) {
  const out = `${root}/${target}`;
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  await build({
    entryPoints: ['src/content.ts', 'src/background.ts', 'src/newtab.tsx', 'src/grades.tsx', 'src/work.tsx', 'src/settings.tsx'],
    bundle: true,
    outdir: out,
    loader: { '.woff2': 'file' },
    assetNames: 'fonts/[name]',
    target: engine,
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"', CANVAS_ORIGIN: JSON.stringify(url.origin), BROWSER: JSON.stringify(target) },
  });
  for (const page of ['newtab.html', 'grades.html', 'work.html', 'settings.html']) await cp(`src/${page}`, `${out}/${page}`);
  for (const font of ['@fontsource/lato', '@fontsource-variable/newsreader', '@fontsource-variable/spline-sans-mono']) {
    await cp(`node_modules/${font}/LICENSE`, `${out}/fonts/LICENSE-${font.split('/')[1]}.txt`);
  }
  await writeFile(`${out}/manifest.json`, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Built ${out} for ${url.origin}`);
}
