import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const assertBuild = process.env.ASSERT_BUILD_OUTPUT === '1';

describe('agent-experience bundle (poteto-mode perf)', () => {
  it('defines agent-experience manual chunk ahead of utils', () => {
    const config = readFileSync(join(process.cwd(), 'astro.config.mjs'), 'utf8');
    expect(config).toMatch(/['"]agent-experience['"]/);
    const agentIdx = config.indexOf("'agent-experience'");
    const utilsIdx = config.indexOf("['utils'");
    expect(agentIdx).toBeGreaterThan(-1);
    expect(utilsIdx).toBeGreaterThan(agentIdx);
  });

  it('lazy-loads agent-experience from MainLayout instead of static import', () => {
    const mainLayout = readFileSync(join(process.cwd(), 'src/layouts/MainLayout.astro'), 'utf8');
    expect(mainLayout).not.toMatch(
      /import\s+\{\s*initAgentExperience\s*\}\s+from\s+['"]\.\.\/scripts\/agent-experience['"]/,
    );
    expect(mainLayout).toMatch(/void\s+import\(['"]\.\.\/scripts\/agent-experience['"]\)/);
    expect(mainLayout).toMatch(/requestIdleCallback/);
    expect(mainLayout).toMatch(/agentExperiencePageLoadSeen/);
    expect(mainLayout).toMatch(/__agentLandingAttribution/);
    expect(mainLayout).not.toMatch(
      /addEventListener\(['"]astro:page-load['"],\s*bootAgentExperience\)/,
    );
  });

  it('layout agent-experience bootstrap uses dynamic import on /about', () => {
    const astroDir = join(process.cwd(), 'dist/client/_astro');
    if (!existsSync(astroDir)) {
      if (assertBuild) {
        throw new Error(`Expected production build at ${astroDir}. Run npm run build first.`);
      }
      return;
    }

    const layoutAgent = readdirSync(astroDir).find(
      (name) =>
        name.startsWith('MainLayout.astro_astro_type_script_index_') &&
        name.endsWith('.js') &&
        readFileSync(join(astroDir, name), 'utf8').includes('agent-experience.'),
    );
    expect(layoutAgent).toBeTruthy();

    const source = readFileSync(join(astroDir, layoutAgent!), 'utf8');
    expect(source).toMatch(/import\([^)]*agent-experience/);
    expect(source).not.toMatch(/^import\{[^}]*\}from"\.\/agent-experience/);
  });
});
