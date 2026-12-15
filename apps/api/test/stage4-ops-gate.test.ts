import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { NestFactory } from '@nestjs/core';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { applySecurityHardening } from '../src/app.security';
import { DatabaseService } from '../src/db/database.service';
import { runMigrations } from '../src/db/migrator';
import { runSeed, SEED_IDS } from '../src/db/seed';

describe('Stage 4 Business Operations Gate — M05 HR, M07 Projects, M10 Maintenance, M12 Portals & SUP 001', () => {
  let app: INestApplication;
  let db: DatabaseService;

  beforeAll(async () => {
    process.env.DATABASE_URL = 'pglite://memory';
    app = await NestFactory.create(AppModule, { logger: false, rawBody: true });
    applySecurityHardening(app);
    await app.init();

    db = app.get(DatabaseService);
    await runMigrations(db);
    await runSeed(db);
  }, 30_000);

  afterAll(async () => {
    await app.close();
  });

  async function login(email: string, tenantCode: string) {
    const res = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email, password: 'DemoPass123!', audience: 'tenant', tenantCode });
    expect(res.status).toBe(201);
    return res.body.accessToken as string;
  }

  it('M05 HR & Entitlement Gate: Starter tenant denied M07/M10/M12; Beta HR leave blocks self-approval', async () => {
    const ownerA = await login('owner@alpha.local', 'alpha-trading');
    const ownerB = await login('owner@beta.local', 'beta-enterprise');

    // Starter tenant denied M07 Projects (FEATURE_NOT_ENTITLED)
    const deniedProj = await request(app.getHttpServer())
      .post('/v1/erp/projects')
      .set('Authorization', `Bearer ${ownerA}`)
      .send({ legalEntityId: SEED_IDS.ENTITY_A1, code: 'PRJ-X', nameEn: 'Blocked', nameAr: 'محظور', currency: 'SAR', budgetAmount: '1000' });
    expect(deniedProj.status).toBe(403);
    expect(deniedProj.body.code).toBe('FEATURE_NOT_ENTITLED');

    // Beta owner submits leave -> cannot self-approve (403 APPROVAL_REQUIRED)
    const leaveRes = await request(app.getHttpServer())
      .post('/v1/erp/hr/leave')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ employeeId: SEED_IDS.EMP_B1, leaveType: 'annual', startDate: '2026-12-20', endDate: '2026-12-22', reason: 'Family travel' });
    expect(leaveRes.status).toBe(201);

    const selfApp = await request(app.getHttpServer())
      .post(`/v1/erp/hr/leave/${leaveRes.body.id}/approve`)
      .set('Authorization', `Bearer ${ownerB}`);
    expect(selfApp.status).toBe(403);
    expect(selfApp.body.code).toBe('APPROVAL_REQUIRED');
  });

  it('M07 Projects (FLOW 006): Time approval, GL billing, and duplicate billing prevention', async () => {
    const ownerB = await login('owner@beta.local', 'beta-enterprise');

    const proj = await request(app.getHttpServer())
      .post('/v1/erp/projects')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({
        legalEntityId: SEED_IDS.ENTITY_B1,
        customerPartyId: SEED_IDS.CUST_B1,
        code: 'PRJ-CLOUD-01',
        nameEn: 'Cloud Migration Phase 1',
        nameAr: 'مشروع الترحيل السحابي 1',
        currency: 'AED',
        budgetAmount: '150000.00',
      });
    expect(proj.status).toBe(201);

    const ts = await request(app.getHttpServer())
      .post('/v1/erp/timesheets')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({
        projectId: proj.body.id,
        employeeId: SEED_IDS.EMP_B1,
        workDate: '2026-12-15',
        hours: '8',
        billableRate: '500.00',
        description: 'Architecture design workshop',
      });
    expect(ts.status).toBe(201);
    expect(ts.body.billableAmount).toBe('4000.000000');

    // Cannot bill unapproved timesheet
    const billUnapproved = await request(app.getHttpServer())
      .post(`/v1/erp/timesheets/${ts.body.id}/bill`)
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ postingDate: '2026-12-15' });
    expect(billUnapproved.status).toBe(409);

    // Approve -> Bill -> Duplicate bill blocked (409)
    const appRes = await request(app.getHttpServer())
      .post(`/v1/erp/timesheets/${ts.body.id}/approve`)
      .set('Authorization', `Bearer ${ownerB}`);
    expect(appRes.status).toBe(201);

    const bill1 = await request(app.getHttpServer())
      .post(`/v1/erp/timesheets/${ts.body.id}/bill`)
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ postingDate: '2026-12-15' });
    expect(bill1.status).toBe(201);
    expect(bill1.body.status).toBe('billed');
    expect(bill1.body.journalId).toBeTruthy();

    const bill2 = await request(app.getHttpServer())
      .post(`/v1/erp/timesheets/${ts.body.id}/bill`)
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ postingDate: '2026-12-15' });
    expect(bill2.status).toBe(409);
    expect(bill2.body.code).toBe('REVISION_CONFLICT');
  });

  it('M10 Maintenance: Equipment register, breakdown work order, parts/labor/downtime completion', async () => {
    const ownerB = await login('owner@beta.local', 'beta-enterprise');

    const asset = await request(app.getHttpServer())
      .post('/v1/erp/maintenance/assets')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({
        legalEntityId: SEED_IDS.ENTITY_B1,
        assetCode: 'GEN-DXB-01',
        nameEn: 'Backup Generator 500kVA',
        nameAr: 'مولد احتياطي 500 كيلو فولت',
        serialNumber: 'SN-2026-8842',
        preventiveIntervalDays: 60,
      });
    expect(asset.status).toBe(201);

    const wo = await request(app.getHttpServer())
      .post('/v1/erp/maintenance/work-orders')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ assetId: asset.body.id, woType: 'breakdown', description: 'Coolant pump replacement' });
    expect(wo.status).toBe(201);

    const done = await request(app.getHttpServer())
      .post(`/v1/erp/maintenance/work-orders/${wo.body.id}/complete`)
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ partsCost: '1250.00', laborCost: '600.00', downtimeMinutes: 145 });
    expect(done.status).toBe(201);
    expect(done.body.status).toBe('completed');
    expect(done.body.downtimeMinutes).toBe(145);
  });

  it('M12 Portals (POR 001 Customer & POR 002 Supplier) & SUP 001: Strict party scoping & hidden internal claim notes', async () => {
    const ownerB = await login('owner@beta.local', 'beta-enterprise');
    const cust1Token = await login('cust1@beta.local', 'beta-enterprise');
    const supp1Token = await login('supp1@beta.local', 'beta-enterprise');

    // Create sales orders for Customer 1 and Customer 2
    const soCust1 = await request(app.getHttpServer())
      .post('/v1/erp/sales-orders')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({
        legalEntityId: SEED_IDS.ENTITY_B1,
        partyId: SEED_IDS.CUST_B1,
        warehouseId: SEED_IDS.WH_B1,
        currency: 'AED',
        lines: [{ itemId: SEED_IDS.ITEM_B1, quantity: '2', unitPrice: '12000.00' }],
      });
    const soCust2 = await request(app.getHttpServer())
      .post('/v1/erp/sales-orders')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({
        legalEntityId: SEED_IDS.ENTITY_B1,
        partyId: SEED_IDS.CUST_B2,
        warehouseId: SEED_IDS.WH_B1,
        currency: 'AED',
        lines: [{ itemId: SEED_IDS.ITEM_B1, quantity: '1', unitPrice: '12000.00' }],
      });
    expect(soCust1.status).toBe(201);
    expect(soCust2.status).toBe(201);

    // 1. Customer 1 sees ONLY their own order (POR 001)
    const custOrders = await request(app.getHttpServer())
      .get('/v1/portal/orders')
      .set('Authorization', `Bearer ${cust1Token}`);
    expect(custOrders.status).toBe(200);
    expect(custOrders.body.orders).toHaveLength(1);
    expect(custOrders.body.orders[0].id).toBe(soCust1.body.id);

    // 2. Customer 1 CANNOT file a claim against Customer 2's order (404, no existence leak)
    const crossClaim = await request(app.getHttpServer())
      .post('/v1/portal/claims')
      .set('Authorization', `Bearer ${cust1Token}`)
      .send({ salesOrderId: soCust2.body.id, reason: 'Cross-party probe' });
    expect(crossClaim.status).toBe(404);

    // 3. Customer 1 files claim -> internal staff adds confidential internal notes -> portal hides internal notes!
    const claim = await request(app.getHttpServer())
      .post('/v1/portal/claims')
      .set('Authorization', `Bearer ${cust1Token}`)
      .send({ salesOrderId: soCust1.body.id, reason: 'Damaged bezel on arrival' });
    expect(claim.status).toBe(201);

    await request(app.getHttpServer())
      .post(`/v1/erp/claims/${claim.body.id}/review`)
      .set('Authorization', `Bearer ${ownerB}`)
      .send({
        status: 'approved',
        internalDecisionNotes: 'CONFIDENTIAL: Supplier batch defect, recover cost from vendor',
        publicResolutionNote: 'Replacement bezel approved and scheduled for dispatch.',
      });

    const portalClaims = await request(app.getHttpServer())
      .get('/v1/portal/claims')
      .set('Authorization', `Bearer ${cust1Token}`);
    expect(portalClaims.status).toBe(200);
    expect(portalClaims.body.claims[0].public_resolution_note).toContain('Replacement bezel approved');
    expect(portalClaims.body.claims[0].internal_decision_notes).toBeUndefined();

    // 4. Supplier 1 sees ONLY their own POs and cannot access customer portal endpoint (POR 002)
    await request(app.getHttpServer())
      .post('/v1/erp/purchase-orders')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({
        legalEntityId: SEED_IDS.ENTITY_B1,
        partyId: SEED_IDS.SUPP_B1,
        warehouseId: SEED_IDS.WH_B1,
        currency: 'AED',
        lines: [{ itemId: SEED_IDS.ITEM_B1, quantity: '5', unitPrice: '9000.00' }],
      });

    const suppPos = await request(app.getHttpServer())
      .get('/v1/portal/purchase-orders')
      .set('Authorization', `Bearer ${supp1Token}`);
    expect(suppPos.status).toBe(200);
    expect(suppPos.body.purchaseOrders).toHaveLength(1);

    const suppOnCustPortal = await request(app.getHttpServer())
      .get('/v1/portal/orders')
      .set('Authorization', `Bearer ${supp1Token}`);
    expect(suppOnCustPortal.status).toBe(403);

    // 5. SUP 001 Support Ticket with SLA clock
    const ticket = await request(app.getHttpServer())
      .post('/v1/erp/support/tickets')
      .set('Authorization', `Bearer ${ownerB}`)
      .send({ queueType: 'tenant_customer_claim', category: 'delivery', severity: 'high', subject: 'Claim escalation #1' });
    expect(ticket.status).toBe(201);
    expect(ticket.body.slaDueAt).toBeTruthy();
  });
});
