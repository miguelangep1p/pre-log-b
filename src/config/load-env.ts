import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { config as loadDotenv } from 'dotenv';

function resolveEnvFilePaths(): string[] {
  const nodeEnv = process.env.NODE_ENV ?? 'development';

  return ['.env', `.env.${nodeEnv}`, '.env.local', `.env.${nodeEnv}.local`];
}

export function loadEnvFiles(): void {
  if (process.env.NODE_ENV === 'production') {
    return;
  }

  const cwd = process.cwd();

  for (const file of resolveEnvFilePaths()) {
    const path = resolve(cwd, file);

    if (existsSync(path)) {
      loadDotenv({ path, override: true });
    }
  }
}

loadEnvFiles();
