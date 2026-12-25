// Makes the files of a release in release/<version>. See DEVELOPING.md.
// Usage: npm run release                     before signing: the Chrome zip, and the two files to upload to Mozilla
//        npm run release -- signed.xpi       after signing: the .xpi under its final name, and updates.json
import { execFileSync, execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/**
 * Gives Chrome the same extension ID, and so the same saved data, wherever the unzipped folder is.
 * It is left out of dist/chromium, whose data already belongs to an ID made from that folder's path.
 */
const CHROME_KEY = 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA0ad0vDRTo9CLeZrL1/rRDuk223WGM5qgfbw7uYuRgQ96ZQZCfLLsJXR5rItF4lTx44gFFbqfSfITJsDF19lhVPZz1cp/9tEc7JACLz2RsPOZJMv3yRSk96VaY02kQbUH/RffaSPkNYDirYdAo/xMWi0DPCyJ1+oaatcFYZqZal7s5WR8o7Kgvn9LgX86jlYEktlYJ/4atY1f3PsKiaoJaQtFkqtO3mJAzbR8gcru0RXlX+0Ax/AyE3ypI48jkietc2NCAF/G/lnKYfWtnXRIwVSMnhGTADPbSgHVTn1QxBHS8zlgTY32hH3aTr1XoIDsLlwG4DNs9jZumWyxW3/rewIDAQAB';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const { gecko } = JSON.parse(readFileSync('dist/firefox/manifest.json', 'utf8')).browser_specific_settings;
const out = resolve('release', version);
mkdirSync(out, { recursive: true });

const signed = process.argv[2];
if (signed) {
  const name = `nothing-due-${version}.xpi`;
  const xpi = readFileSync(signed);
  // Every add-on file is a zip, and a signed one lists its signature by name.
  if (!xpi.includes('META-INF/mozilla.rsa')) throw new Error(`${signed} is not signed by Mozilla`);
  copyFileSync(signed, join(out, name));
  const update = {
    version,
    update_link: gecko.update_url.replace(/latest\/download\/.*/, `download/v${version}/${name}`),
    update_hash: `sha256:${createHash('sha256').update(xpi).digest('hex')}`,
    applications: { gecko: { strict_min_version: gecko.strict_min_version } },
  };
  writeFileSync(join(out, 'updates.json'), `${JSON.stringify({ addons: { [gecko.id]: { updates: [update] } } }, null, 2)}\n`);
  console.log(`Attach to the release v${version}: ${name}, updates.json and nothing-due-chrome-${version}.zip, all from ${out}`);
} else {
  const temp = mkdtempSync(join(tmpdir(), 'nothing-due-'));
  try {
    cpSync('dist', temp, { recursive: true });
    const manifest = join(temp, 'chromium', 'manifest.json');
    writeFileSync(manifest, `${JSON.stringify({ ...JSON.parse(readFileSync(manifest, 'utf8')), key: CHROME_KEY }, null, 2)}\n`);
    const zip = (target, name) => execSync(
      `npx --yes web-ext build --source-dir "${join(temp, target)}" --artifacts-dir "${out}" --overwrite-dest --filename ${name}`, { stdio: 'inherit' });
    zip('chromium', `nothing-due-chrome-${version}.zip`);
    zip('firefox', `upload-to-mozilla-${version}.zip`);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
  execFileSync('git', ['-c', 'core.autocrlf=false', 'archive', '-o', join(out, `source-for-mozilla-${version}.zip`), 'HEAD',
    'src', 'build.mjs', 'canvas.config.json', 'package.json', 'package-lock.json', 'tsconfig.json', 'DEVELOPING.md']);
}
