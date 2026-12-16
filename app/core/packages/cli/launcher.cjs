#!/usr/bin/env node
"use strict";

const supported = ["linux-x64", "linux-arm64", "darwin-arm64", "darwin-x64", "win32-x64"];
const minimumNodeMajor = 18;

function validateLauncher(version, platform, arch) {
  const major = Number(String(version).split(".")[0]);
  if (!Number.isInteger(major) || major < minimumNodeMajor) {
    return {
      code: "LAUNCHER_NODE_TOO_OLD",
      message: `O Node.js ${version} é antigo demais para instalar a CLI. Use Node.js >= ${minimumNodeMajor}.`,
    };
  }
  const target = `${platform}-${arch}`;
  if (!supported.includes(target)) {
    return {
      code: "UNSUPPORTED_PLATFORM",
      message: `Plataforma ${target} não suportada. Plataformas suportadas: ${supported.join(", ")}.`,
    };
  }
  return null;
}

module.exports = { validateLauncher };

if (require.main === module) {
  const error = validateLauncher(process.versions.node, process.platform, process.arch);
  if (error) {
    process.stderr.write(`[INTERNAL/${error.code}] ${error.message}\n`);
    process.exitCode = 1;
  } else {
    require("./launcher-bootstrap.cjs").start();
  }
}
