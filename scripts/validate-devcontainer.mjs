#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

class Report {
  constructor() {
    this.passed = [];
    this.warnings = [];
    this.errors = [];
  }

  pass(message) {
    this.passed.push(message);
  }

  warn(message) {
    this.warnings.push(message);
  }

  error(message) {
    this.errors.push(message);
  }
}

export function validateDevContainer(rootDir = ROOT_DIR) {
  const report = new Report();
  const resolvePath = (...parts) => path.join(rootDir, ...parts);

  const dockerfilePath = resolvePath('.devcontainer/Dockerfile');
  const devcontainerPath = resolvePath('.devcontainer/devcontainer.json');

  if (!fs.existsSync(dockerfilePath)) {
    report.error('Falta archivo requerido: .devcontainer/Dockerfile');
  } else {
    const dockerfile = fs.readFileSync(dockerfilePath, 'utf8');

    const hasNode24From =
      /FROM\s+node:24\b/i.test(dockerfile) ||
      (/ARG\s+NODE_VERSION=24\b/.test(dockerfile) &&
        /FROM\s+node:\$\{?NODE_VERSION\}?/i.test(dockerfile));
    if (hasNode24From) {
      report.pass('.devcontainer/Dockerfile usa imagen base Node.js 24');
    } else {
      report.error('.devcontainer/Dockerfile debe basarse en Node.js 24');
    }

    for (const pkg of ['git', 'git-lfs', 'curl', 'ca-certificates', 'gh']) {
      if (new RegExp(`(^|[\\s/])${pkg}([\\s\\\\]|$)`, 'm').test(dockerfile)) {
        report.pass(`.devcontainer/Dockerfile incluye "${pkg}"`);
      } else {
        report.error(`.devcontainer/Dockerfile debe instalar "${pkg}"`);
      }
    }

    if (/(temurin-25-jre|temurin-25-jdk|openjdk-25-jre|openjdk-25-jdk)/.test(dockerfile)) {
      report.pass('.devcontainer/Dockerfile instala Java 25+ para emuladores de Firebase (firebase-tools >=16)');
    } else {
      report.error(
        '.devcontainer/Dockerfile debe instalar Java 25+ (p. ej. temurin-25-jre) requerido por firebase-tools >=16'
      );
    }

    if (/npm\s+install\s+-g\s+[^\n]*firebase-tools\b/.test(dockerfile)) {
      report.pass('.devcontainer/Dockerfile instala firebase-tools');
    } else {
      report.error('.devcontainer/Dockerfile debe instalar firebase-tools globalmente');
    }

    if (/WORKDIR\s+\/workspace\b/.test(dockerfile) && /USER\s+node\b/.test(dockerfile)) {
      report.pass('.devcontainer/Dockerfile define WORKDIR /workspace y USER node');
    } else {
      report.error('.devcontainer/Dockerfile debe definir WORKDIR /workspace y USER node');
    }

    if (/antigravity\.google\/cli\/install\.sh/.test(dockerfile)) {
      report.pass('.devcontainer/Dockerfile instala Antigravity CLI (agy)');
    } else {
      report.error('.devcontainer/Dockerfile debe instalar Antigravity CLI (agy)');
    }

    if (/\/home\/node\/\.local\/bin/.test(dockerfile)) {
      report.pass('.devcontainer/Dockerfile agrega /home/node/.local/bin al PATH');
    } else {
      report.error('.devcontainer/Dockerfile debe incluir /home/node/.local/bin en PATH');
    }
  }

  if (!fs.existsSync(devcontainerPath)) {
    report.error('Falta archivo requerido: .devcontainer/devcontainer.json');
  } else {
    let devcontainerJson = null;
    try {
      devcontainerJson = JSON.parse(fs.readFileSync(devcontainerPath, 'utf8'));
      report.pass('JSON válido: .devcontainer/devcontainer.json');
    } catch (err) {
      report.error(
        `Error al parsear .devcontainer/devcontainer.json: ${err.message}`
      );
    }

    if (devcontainerJson) {
      if (devcontainerJson.build?.dockerfile === 'Dockerfile') {
        report.pass('.devcontainer/devcontainer.json referencia Dockerfile');
      } else {
        report.error('.devcontainer/devcontainer.json debe definir build.dockerfile');
      }

      const postCreate = devcontainerJson.postCreateCommand;
      if (typeof postCreate === 'string' && postCreate.trim().length >= 3) {
        report.pass('.devcontainer/devcontainer.json define postCreateCommand');
        if (/\bnpm\s+ci\b/.test(postCreate)) {
          report.pass('.devcontainer/devcontainer.json usa "npm ci" en postCreateCommand');
        } else {
          report.error(
            '.devcontainer/devcontainer.json debe usar "npm ci" en postCreateCommand para no mutar package-lock.json'
          );
        }
      } else {
        report.error('.devcontainer/devcontainer.json debe definir postCreateCommand');
      }

      const mounts = Array.isArray(devcontainerJson.mounts)
        ? devcontainerJson.mounts
        : [];
      const hasNodeModulesVolume = mounts.some(
        (m) =>
          typeof m === 'string' &&
          m.includes('/workspace/node_modules') &&
          m.includes('type=volume')
      );
      if (hasNodeModulesVolume) {
        report.pass('.devcontainer/devcontainer.json aísla node_modules con volumen');
      } else {
        report.error(
          '.devcontainer/devcontainer.json debe montar /workspace/node_modules como volume'
        );
      }

      const hasGeminiVolume = mounts.some(
        (m) =>
          typeof m === 'string' &&
          m.includes('/home/node/.gemini') &&
          m.includes('type=volume')
      );
      if (hasGeminiVolume) {
        report.pass(
          '.devcontainer/devcontainer.json persiste /home/node/.gemini con volumen'
        );
      } else {
        report.error(
          '.devcontainer/devcontainer.json debe montar /home/node/.gemini como volume'
        );
      }

      const forwardPorts = Array.isArray(devcontainerJson.forwardPorts)
        ? devcontainerJson.forwardPorts
        : [];
      const requiredPorts = [4321, 4000, 5000, 5001, 8080, 9099];
      for (const port of requiredPorts) {
        if (forwardPorts.includes(port)) {
          report.pass(`.devcontainer/devcontainer.json reenvía el puerto ${port}`);
        } else {
          report.error(
            `.devcontainer/devcontainer.json debe incluir el puerto ${port} en forwardPorts`
          );
        }
      }

      const extensions = devcontainerJson.customizations?.vscode?.extensions ?? [];
      for (const ext of [
        'google.google-antigravity',
        'astro-build.astro-vscode',
        'unifiedjs.vscode-mdx',
        'bradlc.vscode-tailwindcss',
        'redhat.vscode-yaml',
      ]) {
        if (extensions.includes(ext)) {
          report.pass(`.devcontainer/devcontainer.json incluye extensión ${ext}`);
        } else {
          report.error(`.devcontainer/devcontainer.json falta extensión ${ext}`);
        }
      }
    }
  }

  return report;
}

function main() {
  const report = validateDevContainer(ROOT_DIR);

  console.log('\n=== Syllabus Booster — Validación de Dev Container ===');
  console.log(`Comprobaciones exitosas: ${report.passed.length}`);
  console.log(`Advertencias: ${report.warnings.length}`);
  console.log(`Errores: ${report.errors.length}`);

  for (const msg of report.passed) {
    console.log(`  [PASS] ${msg}`);
  }
  for (const msg of report.warnings) {
    console.log(`  [WARN] ${msg}`);
  }
  for (const msg of report.errors) {
    console.error(`  [FAIL] ${msg}`);
  }

  if (report.errors.length > 0) {
    process.exitCode = 1;
    return;
  }

  console.log('\nEstado general: OK');
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isMain) {
  main();
}
