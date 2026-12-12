import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile, mkdir, rename } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const execute = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const archivesFor = version => [
  `node-v${version}-linux-x64.tar.xz`, `node-v${version}-linux-arm64.tar.xz`,
  `node-v${version}-darwin-arm64.tar.xz`, `node-v${version}-darwin-x64.tar.xz`,
  `node-v${version}-win-x64.zip`,
];

async function digest(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

export async function verifyRelease({ checksumsPath, signaturePath, keyringPath, archives }) {
  try {
    await execute('gpgv', ['--keyring', keyringPath, signaturePath, checksumsPath]);
  } catch (error) {
    throw new Error('Node.js release signature verification failed', { cause: error });
  }
  const lines = (await readFile(checksumsPath, 'utf8')).split(/\r?\n/);
  for (const { name, path } of archives) {
    const matches = lines.filter(line => line.endsWith(`  ${name}`));
    const match = matches.length === 1 && /^([a-f0-9]{64})  /.exec(matches[0]);
    if (!match || await digest(path) !== match[1]) throw new Error(`Checksum verification failed for ${name}`);
  }
}

async function download(url, path) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Download failed: ${url} (${response.status})`);
  await writeFile(path, new Uint8Array(await response.arrayBuffer()));
}

export async function downloadRelease(version) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Invalid pinned Node.js version');
  const cache = join(here, '.cache');
  await mkdir(cache, { recursive: true });
  const staging = await mkdtemp(join(cache, 'download-'));
  const base = `https://nodejs.org/dist/v${version}`;
  try {
    const names = ['SHASUMS256.txt', 'SHASUMS256.txt.sig', ...archivesFor(version)];
    for (const name of names) await download(`${base}/${name}`, join(staging, name));
    const archives = archivesFor(version).map(name => ({ name, path: join(staging, name) }));
    await verifyRelease({ checksumsPath: join(staging, names[0]), signaturePath: join(staging, names[1]), keyringPath: join(here, 'keys', 'pubring.kbx'), archives });
    const verified = [];
    for (const archive of archives) {
      const checksum = await digest(archive.path);
      const path = join(cache, `${checksum}-${basename(archive.name)}`);
      await rename(archive.path, path);
      verified.push({ ...archive, path, checksum });
    }
    return verified;
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cli = JSON.parse(await readFile(join(here, '../cli/package.json'), 'utf8'));
  await downloadRelease(cli.modularCli?.nodeVersion);
}
