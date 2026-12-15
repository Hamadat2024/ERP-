import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { NestFactory } from '@nestjs/core';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { AppModule } from '../src/app.module';
import { applySecurityHardening } from '../src/app.security';
import { DatabaseService } from '../src/db/database.service';
import { runMigrations } from '../src/db/migrator';
import { hashPassword, runSeed, SEED_IDS, verifyPassword } from '../src/db/seed';

describe('Stage 1 Full QA & Security Test Suite', () => {
  let app: INestApplication;
  let db: DatabaseService;

  beforeAll(async () => {
    process.env.DATABASE_URL = 'pglite://memory';
    app = await NestFactory.create(AppModule, { logger: false });
    applySecurityHardening(app);
    await app.init();

    db = app.get(DatabaseService);
    await runMigrations(db);
    await runSeed(db);
  }, 30_000);

  afterAll(async () => {
    await app.close();
  });

  async function login(email: string, audience: 'provider' | 'tenant', tenantCode?: string) {
    const res = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email, password: 'DemoPass123!', audience, tenantCode });
    expect(res.status).toBe(201);
    return res.body.accessToken as string;
  }

  it('SEC-01: Per-user random salt & timing-safe password verification', () => {
    const h1 = hashPassword('StrongPass!2026');
    const h2 = hashPassword('StrongPass!2026');
    expect(h1).not.toBe(h2);
    expect(verifyPassword('StrongPass!2026', h1)).toBe(true);
    expect(verifyPassword('StrongPass!2026', h2)).toBe(true);
    expect(verifyPassword('WrongPass', h1)).toBe(false);
    expect(verifyPassword('StrongPass!2026', 'scrypt$salt$not-hex')).toBe(false);
  });

  it('SEC-02: JWT hardening rejects alg:none, tampered payloads, malformed base64, and logged-out sessions', async () => {
    // 1. alg: none attack
    const noneHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const fakePayload = Buffer.from(
      JSON.stringify({ sub: SEED_IDS.PROVIDER_SUPER_ADMIN, aud: 'provider', sid: crypto.randomUUID(), iat: 1, exp: 9999999999 }),
    ).toString('base64url');
    const noneRes = await request(app.getHttpServer())
      .get('/v1/control/overview')
      .set('Authorization', `Bearer ${noneHeader}.${fakePayload}.`);
    expect(noneRes.status).toBe(401);
    expect(noneRes.body.code).toBe('UNAUTHENTICATED');

    // 2. Malformed garbage token returns 401 (never 500)
    const garbageRes = await request(app.getHttpServer())
      .get('/v1/control/overview')
      .set('Authorization', 'Bearer not.valid.json!!!');
    expect(garbageRes.status).toBe(401);
    expect(garbageRes.body.code).toBe('UNAUTHENTICATED');

    // 3. Tampered payload on real token
    const realToken = await login('owner@alpha.local', 'tenant', 'alpha-trading');
    const [h, , s] = realToken.split('.');
    const tamperedBody = Buffer.from(
      JSON.stringify({ sub: SEED_IDS.USER_B_OWNER, aud: 'tenant', tid: SEED_IDS.TENANT_B, sid: crypto.randomUUID(), iat: 1, exp: 9999999999 }),
    ).toString('base64url');
    const tamperRes = await request(app.getHttpServer())
      .get('/v1/me/capabilities')
      .set('Authorization', `Bearer ${h}.${tamperedBody}.${s}`);
    expect(tamperRes.status).toBe(401);

    // 4. Logout revokes session immediately
    const logoutRes = await request(app.getHttpServer())
      .post('/v1/auth/logout')
      .set('Authorization', `Bearer ${realToken}`);
    expect(logoutRes.status).toBe(201);

    const postLogoutRes = await request(app.getHttpServer())
      .get('/v1/me/capabilities')
      .set('Authorization', `Bearer ${realToken}`);
    expect(postLogoutRes.status).toBe(401);
    expect(postLogoutRes.body.code).toBe('SESSION_REVOKED');
  });

  it('SEC-03: Strict Provider vs Tenant audience isolation & least-privilege provider RBAC', async () => {
    const tenantToken = await login('owner@alpha.local', 'tenant', 'alpha-trading');
    const providerToken = await login('superadmin@erpplus.local', 'provider');
    const supportToken = await login('support@erpplus.local', 'provider');
    const auditorToken = await login('auditor@erpplus.local', 'provider');

    // Tenant token rejected on provider endpoints
    const tToP = await request(app.getHttpServer())
      .get('/v1/control/overview')
      .set('Authorization', `Bearer ${tenantToken}`);
    expect(tToP.status).toBe(403);
    expect(tToP.body.code).toBe('AUDIENCE_MISMATCH');

    // Provider token rejected on tenant endpoints (no default tenant access)
    const pToT = await request(app.getHttpServer())
      .get('/v1/erp/employees')
      .set('Authorization', `Bearer ${providerToken}`);
    expect(pToT.status).toBe(403);
    expect(pToT.body.code).toBe('AUDIENCE_MISMATCH');

    // Support agent cannot self-issue support grants
    const selfGrant = await request(app.getHttpServer())
      .post('/v1/control/support-grants')
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ tenantId: SEED_IDS.TENANT_A, providerUserId: SEED_IDS.PROVIDER_SUPPORT, reason: 'Self-issue attempt', permissionScope: ['org.read'] });
    expect(selfGrant.status).toBe(403);
    expect(selfGrant.body.code).toBe('ACCESS_DENIED');

    // Provider auditor can read audit log but cannot create tenants
    const auditRead = await request(app.getHttpServer())
      .get('/v1/control/audit')
      .set('Authorization', `Bearer ${auditorToken}`);
    expect(auditRead.status).toBe(200);

    const auditWrite = await request(app.getHttpServer())
      .post('/v1/control/tenants')
      .set('Authorization', `Bearer ${auditorToken}`)
      .send({ code: 'rogue', name: 'Rogue', countryCode: 'SA', billingCurrency: 'USD', termsVersion: 'v1', planCode: 'starter', ownerEmail: 'r@r.local', ownerName: 'R', onboardingKey: 'rogue-1' });
    expect(auditWrite.status).toBe(403);
  });

  it('SEC-04: PostgreSQL RLS blocks cross-tenant INSERT, composite FK blocks cross-tenant entity refs, and published plan_versions trigger blocks mutation', async () => {
    // 1. Cross-tenant INSERT blocked by RLS WITH CHECK
    await expect(
      db.withTenantTx(SEED_IDS.TENANT_A, async (tc) => {
        await tc.query(
          `INSERT INTO erp.legal_entities (id, tenant_id, code, name_en, name_ar, country_code, functional_currency)
           VALUES ($1, $2, 'EVIL', 'Evil Co', 'شرير', 'SA', 'SAR')`,
          [crypto.randomUUID(), SEED_IDS.TENANT_B],
        );
      }),
    ).rejects.toThrow(/row-level security/i);

    // 2. Cross-tenant composite FK blocked when referencing Tenant B's legal entity inside Tenant A
    await expect(
      db.withTenantTx(SEED_IDS.TENANT_A, async (tc) => {
        await tc.query(
          `INSERT INTO erp.branches (id, tenant_id, legal_entity_id, code, name_en, name_ar)
           VALUES ($1, $2, $3, 'CROSS-FK', 'Cross Branch', 'فرع')`,
          [crypto.randomUUID(), SEED_IDS.TENANT_A, SEED_IDS.ENTITY_B1],
        );
      }),
    ).rejects.toThrow(/foreign key/i);

    // 3. Published plan_versions immutability trigger (BRD PKG 001)
    await expect(
      db.withControlTx(async (c) => {
        await c.query('UPDATE control.plan_versions SET trial_days = 99 WHERE id = $1', [SEED_IDS.PV_STARTER_V1]);
      }),
    ).rejects.toThrow(/immutable/i);
  });

  it('SEC-05: Input validation, self-deactivation lockout prevention, and defensive HTTP security headers', async () => {
    const ownerTokenA = await login('owner@alpha.local', 'tenant', 'alpha-trading');
    const subMgrToken = await login('submgr@erpplus.local', 'provider');

    // Security headers present & x-powered-by stripped
    const healthRes = await request(app.getHttpServer()).get('/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers['x-content-type-options']).toBe('nosniff');
    expect(healthRes.headers['x-frame-options']).toBe('DENY');
    expect(healthRes.headers['referrer-policy']).toBe('no-referrer');
    expect(healthRes.headers['cache-control']).toBe('no-store');
    expect(healthRes.headers['x-powered-by']).toBeUndefined();

    // Non-UUID employee lookup returns clean 404 (not 500)
    const badEmp = await request(app.getHttpServer())
      .get('/v1/erp/employees/not-a-valid-uuid')
      .set('Authorization', `Bearer ${ownerTokenA}`);
    expect(badEmp.status).toBe(404);

    // Non-UUID contract preview returns clean 400 (not 500)
    const badContract = await request(app.getHttpServer())
      .post('/v1/control/subscriptions/not-a-uuid/preview')
      .set('Authorization', `Bearer ${subMgrToken}`)
      .send({ disableModules: ['M04'] });
    expect(badContract.status).toBe(400);
    expect(badContract.body.code).toBe('VALIDATION_ERROR');

    // Owner cannot deactivate themselves (prevents accidental tenant lockout)
    const selfDeact = await request(app.getHttpServer())
      .post(`/v1/erp/users/${SEED_IDS.USER_A_OWNER}/deactivate`)
      .set('Authorization', `Bearer ${ownerTokenA}`);
    expect(selfDeact.status).toBe(400);
    expect(selfDeact.body.code).toBe('VALIDATION_ERROR');
  });

  it('QA-01: Idempotency (tenant onboarding & seat invite), optimistic revision conflict, downgrade capacity conflict, and kill switch', async () => {
    const superToken = await login('superadmin@erpplus.local', 'provider');
    const ownerTokenB = await login('owner@beta.local', 'tenant', 'beta-enterprise');

    // 1. Idempotent tenant onboarding (SUB 001)
    const onboardPayload = {
      code: 'gamma-services',
      name: 'Gamma Services Co',
      countryCode: 'SA',
      billingCurrency: 'USD',
      termsVersion: '2026-12-v1',
      planCode: 'starter',
      ownerEmail: 'owner@gamma.local',
      ownerName: 'Gamma Owner',
      onboardingKey: 'qa-onboard-gamma-1',
    };
    const first = await request(app.getHttpServer())
      .post('/v1/control/tenants')
      .set('Authorization', `Bearer ${superToken}`)
      .send(onboardPayload);
    expect(first.status).toBe(201);
    expect(first.body.created).toBe(true);

    const replay = await request(app.getHttpServer())
      .post('/v1/control/tenants')
      .set('Authorization', `Bearer ${superToken}`)
      .send(onboardPayload);
    expect(replay.status).toBe(201);
    expect(replay.body.created).toBe(false);
    expect(replay.body.tenant.id).toBe(first.body.tenant.id);

    // 2. Idempotent seat invitation does not double-count reserved_value
    const invPayload = { email: 'dup@beta.local', roleKey: 'accountant', seatClass: 'internal_user', idempotencyKey: 'beta-idem-1' };
    const inv1 = await request(app.getHttpServer()).post('/v1/erp/invitations').set('Authorization', `Bearer ${ownerTokenB}`).send(invPayload);
    const inv2 = await request(app.getHttpServer()).post('/v1/erp/invitations').set('Authorization', `Bearer ${ownerTokenB}`).send(invPayload);
    expect(inv1.status).toBe(201);
    expect(inv1.body.created).toBe(true);
    expect(inv2.status).toBe(201);
    expect(inv2.body.created).toBe(false);

    const capsB = await request(app.getHttpServer()).get('/v1/me/capabilities').set('Authorization', `Bearer ${ownerTokenB}`);
    const seatsB = capsB.body.quotas.find((q: { resourceKey: string }) => q.resourceKey === 'internal_user');
    expect(seatsB.reservedValue).toBe(1);

    // 3. Downgrade capacity conflict preview (BRD PKG 002): Beta has 2 legal entities, Starter allows 1
    const downgradePreview = await request(app.getHttpServer())
      .post(`/v1/control/subscriptions/${SEED_IDS.CONTRACT_B}/preview`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ targetPlanCode: 'starter' });
    expect(downgradePreview.status).toBe(201);
    expect(downgradePreview.body.canApply).toBe(false);
    expect(downgradePreview.body.capacityConflicts.some((c: { resourceKey: string }) => c.resourceKey === 'legal_entity')).toBe(true);

    // 4. Optimistic revision conflict returns 409 REVISION_CONFLICT
    const staleRev = await request(app.getHttpServer())
      .post(`/v1/control/subscriptions/${SEED_IDS.CONTRACT_B}/changes`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ expectedRevision: 99, reason: 'Stale revision test' });
    expect(staleRev.status).toBe(409);
    expect(staleRev.body.code).toBe('REVISION_CONFLICT');

    // 5. Global emergency kill switch halts entitled feature without mutating contract
    await db.withControlTx(async (c) => {
      await c.query(
        `INSERT INTO control.kill_switches (feature_key, is_disabled, reason)
         VALUES ('m16.exports', TRUE, 'Emergency maintenance')
         ON CONFLICT (feature_key) DO UPDATE SET is_disabled = TRUE`,
      );
    });
    const killedRes = await request(app.getHttpServer())
      .post('/v1/exports')
      .set('Authorization', `Bearer ${ownerTokenB}`)
      .send({ dataset: 'employees' });
    expect(killedRes.status).toBe(403);
    expect(killedRes.body.code).toBe('KILL_SWITCH_ACTIVE');
  });

  it('QA-02 (NFR 005 / AT10): Bilingual EN/AR dictionary has 100% key parity and non-empty Arabic translations', () => {
    const i18nPath = path.resolve(__dirname, '../../web/src/lib/i18n.ts');
    const content = fs.readFileSync(i18nPath, 'utf8');
    const enMatch = content.match(/en:\s*\{([\s\S]*?)\},\s*ar:\s*\{/);
    const arMatch = content.match(/ar:\s*\{([\s\S]*?)\},?\s*\};/);
    expect(enMatch).toBeTruthy();
    expect(arMatch).toBeTruthy();

    const extractKeys = (block: string) =>
      [...block.matchAll(/^\s*([a-zA-Z0-9_]+):\s*'([^']+)'/gm)].map((m) => ({ key: m[1], val: m[2] }));

    const enKeys = extractKeys(enMatch![1]);
    const arKeys = extractKeys(arMatch![1]);
    expect(enKeys.length).toBeGreaterThan(20);
    expect(arKeys.map((k) => k.key).sort()).toEqual(enKeys.map((k) => k.key).sort());
    expect(arKeys.every((k) => /[\u0600-\u06FF]/.test(k.val) || k.val === 'English')).toBe(true);
  });
});
