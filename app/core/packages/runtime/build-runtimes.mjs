import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdtemp, readFile, rm, writeFile, mkdir, rename, cp } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { dirname, join, basename } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const execute = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const archivesFor = (version) => [
  `node-v${version}-linux-x64.tar.xz`,
  `node-v${version}-linux-arm64.tar.xz`,
  `node-v${version}-darwin-arm64.tar.xz`,
  `node-v${version}-darwin-x64.tar.xz`,
  `node-v${version}-win-x64.zip`,
];

async function digest(path) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}

export async function verifyRelease({ checksumsPath, signaturePath, keyringPath, archives }) {
  try {
    await execute("gpgv", ["--keyring", keyringPath, signaturePath, checksumsPath]);
  } catch (error) {
    throw new Error("Node.js release signature verification failed", { cause: error });
  }
  const lines = (await readFile(checksumsPath, "utf8")).split(/\r?\n/);
  for (const { name, path } of archives) {
    const matches = lines.filter((line) => line.endsWith(`  ${name}`));
    const match = matches.length === 1 && /^([a-f0-9]{64})  /.exec(matches[0]);
    if (!match || (await digest(path)) !== match[1])
      throw new Error(`Checksum verification failed for ${name}`);
  }
}

async function download(url, path, fetcher) {
  const response = await fetcher(url);
  if (!response.ok) throw new Error(`Download failed: ${url} (${response.status})`);
  await writeFile(path, new Uint8Array(await response.arrayBuffer()));
}

export async function downloadRelease(version, options = {}) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error("Invalid pinned Node.js version");
  const cache = options.cacheDir ?? join(here, ".cache");
  const keyringPath = options.keyringPath ?? join(here, "keys", "pubring.kbx");
  const fetcher = options.fetcher ?? fetch;
  const names = options.archiveNames ?? archivesFor(version);
  await mkdir(cache, { recursive: true });
  const staging = await mkdtemp(join(cache, "download-"));
  const base = `https://nodejs.org/dist/v${version}`;
  try {
    const checksumsPath = join(staging, "SHASUMS256.txt");
    const signaturePath = join(staging, "SHASUMS256.txt.sig");
    await download(`${base}/SHASUMS256.txt`, checksumsPath, fetcher);
    await download(`${base}/SHASUMS256.txt.sig`, signaturePath, fetcher);
    await verifyRelease({ checksumsPath, signaturePath, keyringPath, archives: [] });
    const lines = (await readFile(checksumsPath, "utf8")).split(/\r?\n/);
    const verified = [];
    for (const name of names) {
      const matches = lines.filter((line) => line.endsWith(`  ${name}`));
      const match = matches.length === 1 && /^([a-f0-9]{64})  /.exec(matches[0]);
      if (!match || basename(name) !== name)
        throw new Error(`Checksum verification failed for ${name}`);
      const checksum = match[1];
      const cached = join(cache, `${checksum}-${name}`);
      let available = true;
      try {
        if ((await digest(cached)) !== checksum)
          throw new Error(`Checksum verification failed for ${name}`);
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
        available = false;
      }
      if (!available) {
        const downloaded = join(staging, name);
        await download(`${base}/${name}`, downloaded, fetcher);
        if ((await digest(downloaded)) !== checksum)
          throw new Error(`Checksum verification failed for ${name}`);
        await rename(downloaded, cached);
      }
      verified.push({ name, path: cached, checksum });
    }
    return verified;
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

const targets = [
  ["linux", "x64"],
  ["linux", "arm64"],
  ["darwin", "arm64"],
  ["darwin", "x64"],
  ["win32", "x64"],
];

export async function generatePackages({ archives, nodeVersion, cliVersion, output }) {
  const staging = await mkdtemp(join(dirname(output), ".runtimes-"));
  try {
    for (const [os, cpu] of targets) {
      const windows = os === "win32";
      const prefix = `node-v${nodeVersion}-${windows ? "win" : os}-${cpu}`;
      const name = `${prefix}.${windows ? "zip" : "tar.xz"}`;
      const archive = archives.find((item) => item.name === name);
      if (!archive) throw new Error(`Missing verified archive: ${name}`);
      const unpack = join(staging, `unpack-${os}-${cpu}`);
      const dir = join(staging, `runtime-${os}-${cpu}`);
      await mkdir(unpack);
      await mkdir(dir);
      const npmDir = windows ? "node_modules/npm" : "lib/node_modules/npm";
      const binary = windows ? "node.exe" : "bin/node";
      if (windows) {
        await execute("unzip", [
          "-q",
          archive.path,
          `${prefix}/${binary}`,
          `${prefix}/LICENSE`,
          `${prefix}/${npmDir}/*`,
          "-d",
          unpack,
        ]);
      } else {
        await execute("tar", [
          "-xJf",
          archive.path,
          "-C",
          unpack,
          `${prefix}/${binary}`,
          `${prefix}/LICENSE`,
          `${prefix}/${npmDir}`,
        ]);
      }
      const source = join(unpack, prefix);
      await mkdir(dirname(join(dir, binary)), { recursive: true });
      await mkdir(dirname(join(dir, npmDir)), { recursive: true });
      await cp(join(source, binary), join(dir, binary));
      await cp(join(source, "LICENSE"), join(dir, "LICENSE"));
      await cp(join(source, npmDir), join(dir, npmDir), { recursive: true });
      const npm = JSON.parse(await readFile(join(dir, npmDir, "package.json"), "utf8"));
      await writeFile(
        join(dir, "runtime.json"),
        JSON.stringify(
          {
            nodeVersion,
            npmVersion: npm.version,
            platform: `${os}-${cpu}`,
            sourceChecksum: archive.checksum,
          },
          null,
          2,
        ) + "\n",
      );
      await writeFile(
        join(dir, "package.json"),
        JSON.stringify(
          {
            name: `@modular-cli/runtime-${os}-${cpu}`,
            version: cliVersion,
            os: [os],
            cpu: [cpu],
            files: [binary, npmDir, "LICENSE", "runtime.json"],
            ...(windows ? { dependencies: { npm: npm.version }, bundleDependencies: ["npm"] } : {}),
          },
          null,
          2,
        ) + "\n",
      );
      await rm(unpack, { recursive: true, force: true });
    }
    await rm(output, { recursive: true, force: true });
    await rename(staging, output);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

export async function verifyRuntimeVersions(output, expected) {
  for (const [os, cpu] of targets) {
    const metadata = JSON.parse(
      await readFile(join(output, `runtime-${os}-${cpu}`, "runtime.json"), "utf8"),
    );
    if (metadata.nodeVersion !== expected)
      throw new Error(
        `CLI requires Node ${expected}; runtime ${os}-${cpu} contains Node ${metadata.nodeVersion}`,
      );
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cli = JSON.parse(await readFile(join(here, "../cli/package.json"), "utf8"));
  const output = join(here, "dist");
  if (process.argv[2] !== "--verify") {
    const archives = await downloadRelease(cli.modularCli?.nodeVersion);
    await generatePackages({
      archives,
      nodeVersion: cli.modularCli.nodeVersion,
      cliVersion: cli.version,
      output,
    });
  }
  await verifyRuntimeVersions(output, cli.modularCli?.nodeVersion);
}
