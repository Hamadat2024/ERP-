import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { NestFactory } from '@nestjs/core';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/db/database.service';
import { runMigrations } from '../src/db/migrator';
import { runSeed, SEED_IDS } from '../src/db/seed';

describe('Stage 1 Foundation Gate — Adversarial & Policy Verification', () => {
  let app: INestApplication;
  let db: DatabaseService;

  beforeAll(async () => {
    process.env.DATABASE_URL = 'pglite://memory';
    app = await NestFactory.create(AppModule, { logger: false });
    await app.init();

    db = app.get(DatabaseService);
    await runMigrations(db);
    await runSeed(db);
  }, 30_000);

  afterAll(async () => {
    await app.close();
  });

  async function login(email: string, audience: 'provider' | 'tenant', tenantCode?: string, supportGrantId?: string) {
    const res = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email, password: 'DemoPass123!', audience, tenantCode, supportGrantId });
    expect(res.status).toBe(201);
    return res.body.accessToken as string;
  }

  it('AT04 (RLS & Cross-Tenant Isolation): Tenant A cannot read Tenant B records, spoof x-tenant-id, or bypass PostgreSQL RLS', async () => {
    const tokenA = await login('owner@alpha.local', 'tenant', 'alpha-trading');

    // 1. Direct list returns ONLY Tenant A employees
    const listRes = await request(app.getHttpServer())
      .get('/v1/erp/employees')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.employees).toHaveLength(2);
    expect(listRes.body.employees.every((e: { employeeCode: string }) => e.employeeCode.startsWith('EMP-A'))).toBe(true);

    // 2. Direct ID lookup for Tenant B employee returns 404 without leaking existence
    const directRes = await request(app.getHttpServer())
      .get(`/v1/erp/employees/${SEED_IDS.EMP_B1}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(directRes.status).toBe(404);
    expect(directRes.body.code).toBe('NOT_FOUND');

    // 3. Spoofing x-tenant-id header for Tenant B is denied with 403
    const spoofRes = await request(app.getHttpServer())
      .get('/v1/erp/employees')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('x-tenant-id', SEED_IDS.TENANT_B);
    expect(spoofRes.status).toBe(403);
    expect(spoofRes.body.code).toBe('ACCESS_DENIED');

    // 4. Direct SQL query under erp_runtime WITHOUT app.tenant_id returns 0 rows (FORCE ROW LEVEL SECURITY + NOBYPASSRLS)
    const rawCount = await db.withControlTx(async (c) => {
      const r = await c.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM erp.employee_records');
      return Number(r.rows[0].cnt);
    });
    expect(rawCount).toBe(0);
  });

  it('Denied Field Masking (Server Serializer): HR officer & Sales receive no salary and masked IBAN/National ID; Payroll Officer receives full values', async () => {
    const hrToken = await login('hr@beta.local', 'tenant', 'beta-enterprise');
    const payrollToken = await login('payroll@beta.local', 'tenant', 'beta-enterprise');

    const hrRes = await request(app.getHttpServer())
      .get('/v1/erp/employees')
      .set('Authorization', `Bearer ${hrToken}`);
    expect(hrRes.status).toBe(200);
    const hrEmp = hrRes.body.employees[0];
    expect(hrEmp.baseSalary).toBeUndefined();
    expect(hrEmp.medicalNotes).toBeUndefined();
    expect(hrEmp.bankIban).toMatch(/^\*\*\*\*/);
    expect(hrEmp.nationalId).toMatch(/^\*\*\*\*/);

    // Export also enforces server-side field masking
    const exportRes = await request(app.getHttpServer())
      .post('/v1/exports')
      .set('Authorization', `Bearer ${hrToken}`)
      .send({ dataset: 'employees' });
    expect(exportRes.status).toBe(201);
    expect(exportRes.body.rows[0].baseSalary).toBeUndefined();
    expect(exportRes.body.rows[0].bankIban).toMatch(/^\*\*\*\*/);

    // Payroll officer has explicit hr.salary.read / hr.bank.read_full / hr.pii.read_full
    const payRes = await request(app.getHttpServer())
      .get('/v1/erp/employees')
      .set('Authorization', `Bearer ${payrollToken}`);
    expect(payRes.status).toBe(200);
    const payEmp = payRes.body.employees[0];
    expect(Number(payEmp.baseSalary)).toBeGreaterThan(0);
    expect(payEmp.bankIban).toMatch(/^AE|^SA/);
    expect(payEmp.nationalId).not.toMatch(/^\*\*\*\*/);
  });

  it('AT01 (Entitlement Gate): Starter tenant denied M06 Payroll API even with payroll_officer role; Enterprise tenant allowed', async () => {
    const starterPayrollToken = await login('payroll@alpha.local', 'tenant', 'alpha-trading');
    const entPayrollToken = await login('payroll@beta.local', 'tenant', 'beta-enterprise');

    const deniedRes = await request(app.getHttpServer())
      .get('/v1/erp/payroll/runs')
      .set('Authorization', `Bearer ${starterPayrollToken}`);
    expect(deniedRes.status).toBe(403);
    expect(deniedRes.body.code).toBe('FEATURE_NOT_ENTITLED');

    const allowedRes = await request(app.getHttpServer())
      .get('/v1/erp/payroll/runs')
      .set('Authorization', `Bearer ${entPayrollToken}`);
    expect(allowedRes.status).toBe(200);
  });

  it('AT02 (Module Dependency Conflict): Disabling M04 Inventory while M09 Manufacturing is active is blocked with 409', async () => {
    const providerToken = await login('submgr@erpplus.local', 'provider');

    const previewRes = await request(app.getHttpServer())
      .post(`/v1/control/subscriptions/${SEED_IDS.CONTRACT_B}/preview`)
      .set('Authorization', `Bearer ${providerToken}`)
      .send({ disableModules: ['M04'] });
    expect(previewRes.status).toBe(201);
    expect(previewRes.body.canApply).toBe(false);
    expect(previewRes.body.dependencyConflicts.some((c: { module: string; missingDependency: string }) => c.module === 'M09' && c.missingDependency === 'M04')).toBe(true);

    const changeRes = await request(app.getHttpServer())
      .post(`/v1/control/subscriptions/${SEED_IDS.CONTRACT_B}/changes`)
      .set('Authorization', `Bearer ${providerToken}`)
      .send({ expectedRevision: 1, disableModules: ['M04'], reason: 'Test unsafe disable' });
    expect(changeRes.status).toBe(409);
    expect(changeRes.body.code).toBe('MODULE_DEPENDENCY_CONFLICT');
  });

  it('AT07 (Concurrent Seat Reservation): Two concurrent invitations against 1 remaining seat yield exactly 1 success and 1 QUOTA_EXCEEDED', async () => {
    const ownerToken = await login('owner@alpha.local', 'tenant', 'alpha-trading');

    // Tenant A starts with 4/5 internal_user seats used (1 remaining)
    const [res1, res2] = await Promise.all([
      request(app.getHttpServer())
        .post('/v1/erp/invitations')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ email: 'new1@alpha.local', roleKey: 'accountant', seatClass: 'internal_user', idempotencyKey: 'at07-1' }),
      request(app.getHttpServer())
        .post('/v1/erp/invitations')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ email: 'new2@alpha.local', roleKey: 'accountant', seatClass: 'internal_user', idempotencyKey: 'at07-2' }),
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([201, 409]);
    const failed = res1.status === 409 ? res1 : res2;
    expect(failed.body.code).toBe('QUOTA_EXCEEDED');

    // Verify quota bucket consistency: used=4, reserved=1, limit=5
    const caps = await request(app.getHttpServer())
      .get('/v1/me/capabilities')
      .set('Authorization', `Bearer ${ownerToken}`);
    const seatQuota = caps.body.quotas.find((q: { resourceKey: string }) => q.resourceKey === 'internal_user');
    expect(seatQuota.usedValue).toBe(4);
    expect(seatQuota.reservedValue).toBe(1);
    expect(seatQuota.limitValue).toBe(5);
  });

  it('ENT 004 (Immediate Revocation) & Support Grant Read-Only Enforcement', async () => {
    const ownerToken = await login('owner@alpha.local', 'tenant', 'alpha-trading');
    const salesToken = await login('sales@alpha.local', 'tenant', 'alpha-trading');

    // Sales can initially access capabilities
    const beforeRes = await request(app.getHttpServer())
      .get('/v1/me/capabilities')
      .set('Authorization', `Bearer ${salesToken}`);
    expect(beforeRes.status).toBe(200);

    // Owner deactivates sales user -> immediate session revocation (< 60s SLA)
    const deactRes = await request(app.getHttpServer())
      .post(`/v1/erp/users/${SEED_IDS.USER_A_SALES}/deactivate`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(deactRes.status).toBe(201);

    const afterRes = await request(app.getHttpServer())
      .get('/v1/me/capabilities')
      .set('Authorization', `Bearer ${salesToken}`);
    expect(afterRes.status).toBe(401);
    expect(afterRes.body.code).toBe('SESSION_REVOKED');

    // Provider support grant: read-only default, cannot write, revoked immediately on revoke
    const superToken = await login('superadmin@erpplus.local', 'provider');
    const grantRes = await request(app.getHttpServer())
      .post('/v1/control/support-grants')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        tenantId: SEED_IDS.TENANT_A,
        providerUserId: SEED_IDS.PROVIDER_SUPPORT,
        reason: 'Investigate ticket #101',
        permissionScope: ['org.read', 'users.invite'],
        ttlMinutes: 15,
        readOnly: true,
      });
    expect(grantRes.status).toBe(201);
    const grantId = grantRes.body.id;

    const supportTenantToken = await login('support@erpplus.local', 'tenant', 'alpha-trading', grantId);
    const orgReadRes = await request(app.getHttpServer())
      .get('/v1/erp/organisation')
      .set('Authorization', `Bearer ${supportTenantToken}`);
    expect(orgReadRes.status).toBe(200);

    // Write blocked because support grant is read-only
    const writeBlockedRes = await request(app.getHttpServer())
      .post('/v1/erp/invitations')
      .set('Authorization', `Bearer ${supportTenantToken}`)
      .send({ email: 'x@alpha.local', roleKey: 'accountant', idempotencyKey: 'sg-write' });
    expect(writeBlockedRes.status).toBe(403);

    // Revoke grant -> immediately denied
    await request(app.getHttpServer())
      .post(`/v1/control/support-grants/${grantId}/revoke`)
      .set('Authorization', `Bearer ${superToken}`);

    const afterRevokeRes = await request(app.getHttpServer())
      .get('/v1/erp/organisation')
      .set('Authorization', `Bearer ${supportTenantToken}`);
    expect(afterRevokeRes.status).toBe(403);
  });

  it('AT08 (Suspended Tenant Mode): Writes are denied while explicitly allowed read & export paths remain scoped', async () => {
    const providerToken = await login('submgr@erpplus.local', 'provider');
    const ownerTokenA = await login('owner@alpha.local', 'tenant', 'alpha-trading');

    // Suspend Tenant A
    const suspendRes = await request(app.getHttpServer())
      .post(`/v1/control/subscriptions/${SEED_IDS.CONTRACT_A}/changes`)
      .set('Authorization', `Bearer ${providerToken}`)
      .send({ expectedRevision: 1, newStatus: 'suspended', reason: 'Grace period expired' });
    expect(suspendRes.status).toBe(201);

    // Write is denied with TENANT_SUSPENDED
    const writeRes = await request(app.getHttpServer())
      .post('/v1/erp/invitations')
      .set('Authorization', `Bearer ${ownerTokenA}`)
      .send({ email: 'blocked@alpha.local', roleKey: 'accountant', idempotencyKey: 'susp-1' });
    expect(writeRes.status).toBe(403);
    expect(writeRes.body.code).toBe('TENANT_SUSPENDED');

    // Authorised read & export remain allowed under retention policy
    const exportRes = await request(app.getHttpServer())
      .post('/v1/exports')
      .set('Authorization', `Bearer ${ownerTokenA}`)
      .send({ dataset: 'employees' });
    expect(exportRes.status).toBe(201);
    expect(exportRes.body.rowCount).toBe(2);
  });
});
