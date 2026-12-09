import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !path.extname(specifier) &&
      context.parentURL?.startsWith('file:')
    ) {
      const baseDir = path.dirname(fileURLToPath(context.parentURL));
      for (const candidate of [`${specifier}.ts`, `${specifier}/index.ts`]) {
        const fullPath = path.resolve(baseDir, candidate);
        if (fs.existsSync(fullPath)) {
          return { url: pathToFileURL(fullPath).href, shortCircuit: true };
        }
      }
    }
    return nextResolve(specifier, context);
  },
});
