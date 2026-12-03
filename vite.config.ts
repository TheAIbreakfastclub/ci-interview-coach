import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';

function publicCorpusBoundary(): Plugin {
  const publicFile = new URL('./resources/public-corpus.json', import.meta.url);

  function isPrivatePath(id: string): boolean {
    const path = id.replaceAll('\\', '/').split(/[?#]/, 1)[0] ?? '';
    return /(?:^|\/)(?:scripts\/browser(?:\/|[-.]|$)|scripts\/(?:private-server|windows-tts)\.|src\/ui\/private-mvp\.)/i.test(path) ||
      /(?:^|\/)(?:private-sources|docs|\.j1b)(?:\/|$)|(?:^|\/)(?:README_PRIVATE|SPECIFICATIONS|J0_KICKOFF)\.md$/i.test(path);
  }

  return {
    name: 'public-corpus-boundary',
    apply: 'build',
    enforce: 'pre',
    buildStart() {
      const corpus: unknown = JSON.parse(readFileSync(publicFile, 'utf8').replace(/^\uFEFF/, ''));
      if (typeof corpus !== 'object' || corpus === null || !('version' in corpus) ||
          corpus.version !== '1.0.0' || !('sources' in corpus) || !Array.isArray(corpus.sources) ||
          corpus.sources.length || !('resources' in corpus) || !Array.isArray(corpus.resources) ||
          corpus.resources.length || Object.keys(corpus).length !== 3) {
        this.error('The J2 public corpus must be empty until publication is authorized');
      }
    },
    resolveId(id) {
      if (isPrivatePath(id)) this.error('Protected project material cannot enter the public build');
      return null;
    },
    load(id) {
      if (isPrivatePath(id)) this.error('Protected project material cannot enter the public build');
      return null;
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [publicCorpusBoundary()],
  publicDir: false,
  preview: { host: '127.0.0.1' },
  server: {
    host: '127.0.0.1',
    fs: {
      deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.j1b/**', '**/private-sources/**',
        '**/docs/**', '**/README_PRIVATE.md', '**/SPECIFICATIONS.md', '**/J0_KICKOFF.md'],
    },
  },
});
