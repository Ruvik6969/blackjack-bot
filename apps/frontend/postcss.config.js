import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

/**
 * The Tailwind config is passed by absolute path on purpose. Tailwind otherwise looks
 * for it relative to the working directory, and a dev server started from the repo root
 * would quietly fall back to an empty config — the app then renders with no utility
 * classes at all, which looks like a CSS bug rather than a resolution one.
 */
export default {
  plugins: {
    tailwindcss: { config: join(here, 'tailwind.config.js') },
    autoprefixer: {},
  },
};
