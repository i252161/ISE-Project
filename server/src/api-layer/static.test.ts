import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from './index';

describe('built client hosting', () => {
  let app: Awaited<ReturnType<typeof buildApp>> | undefined;
  let clientDist: string | undefined;

  afterEach(async () => {
    await app?.close();
    app = undefined;
    if (clientDist) await rm(clientDist, { recursive: true, force: true });
    clientDist = undefined;
  });

  it('serves static assets and SPA routes while keeping the API reachable', async () => {
    clientDist = await mkdtemp(path.join(os.tmpdir(), 'planner-client-'));
    await mkdir(path.join(clientDist, 'assets'));
    await writeFile(path.join(clientDist, 'index.html'), '<main>planner shell</main>');
    await writeFile(path.join(clientDist, 'assets', 'app.js'), 'window.planner = true;');
    app = await buildApp({ logger: false, clientDist });

    const home = await app.inject({ method: 'GET', url: '/' });
    expect(home.statusCode).toBe(200);
    expect(home.body).toContain('planner shell');

    const spaRoute = await app.inject({ method: 'GET', url: '/assignments/example' });
    expect(spaRoute.statusCode).toBe(200);
    expect(spaRoute.body).toContain('planner shell');

    const asset = await app.inject({ method: 'GET', url: '/assets/app.js' });
    expect(asset.statusCode).toBe(200);
    expect(asset.body).toContain('window.planner = true');

    const health = await app.inject({ method: 'GET', url: '/api/health' });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toMatchObject({ status: 'ok' });
  });
});
