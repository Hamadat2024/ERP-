import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { applySecurityHardening } from '../src/app.security';
import { DatabaseService } from '../src/db/database.service';
import { runMigrations } from '../src/db/migrator';
import { runSeed } from '../src/db/seed';

describe('Public Homepage Conversion API — Catalogue, Trial Registration, Demo Requests & Contact', () => {
  let app: INestApplication;
  let db: DatabaseService;

  beforeAll(async () => {
    process.env.DATABASE_URL = 'pglite://memory';
    process.env.JWT_SECRET = 'test-public-conversion-secret-32b!';
    app = await NestFactory.create(AppModule, { rawBody: true, logger: false });
    applySecurityHardening(app);
    await app.init();
    db = app.get(DatabaseService);
    await runMigrations(db);
    await runSeed(db);
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /v1/public/catalogue exposes Value Plus Ltd operator metadata, approved plans/quotas, and hides unapproved commercial prices', async () => {
    const res = await request(app.getHttpServer()).get('/v1/public/catalogue');
    expect(res.status).toBe(200);
    expect(res.body.operator).toEqual({
      name: 'Value Plus Ltd',
      statementEn: 'ERP+ is operated by Value Plus Ltd.',
      statementAr: 'تتولى شركة Value Plus Ltd تشغيل منصة ERP+.',
      website: 'https://www.valueplus-sd.com',
      email: 'info@valueplus-sd.com',
    });
    expect(res.body.commercialPricingApproved).toBe(false);
    expect(res.body.plans.length).toBe(3);
    expect(res.body.plans.map((p: { code: string }) => p.code)).toEqual(['starter', 'business', 'enterprise']);
    for (const plan of res.body.plans) {
      expect(plan.pricingMode).toBe('contact_sales');
      expect(plan.trialDays).toBe(14);
      expect(plan.monthlyUsd).toBeUndefined();
    }
    expect(res.body.modules.length).toBe(16);
  });

  it('POST /v1/public/trials validates terms, blocks honeypot spam, provisions idempotently, and allows immediate sign-in', async () => {
    // Reject missing terms acceptance
    const noTerms = await request(app.getHttpServer())
      .post('/v1/public/trials')
      .send({
        fullName: 'Sara Ahmed',
        workEmail: 'sara@niletrading.example',
        companyName: 'Nile Trading Co',
        password: 'StrongPassword123!',
        country: 'SD',
        planCode: 'business',
        acceptedTerms: false,
      });
    expect(noTerms.status).toBe(400);

    // Reject honeypot spam
    const spam = await request(app.getHttpServer())
      .post('/v1/public/trials')
      .send({
        fullName: 'Bot User',
        workEmail: 'bot@spam.example',
        companyName: 'Spam Corp',
        password: 'StrongPassword123!',
        country: 'SD',
        planCode: 'starter',
        acceptedTerms: true,
        website: 'https://spam.invalid',
      });
    expect(spam.status).toBe(400);

    // Valid trial registration with idempotency key
    const idem = 'trial-idem-nile-001';
    const payload = {
      fullName: 'Sara Ahmed',
      workEmail: 'sara@niletrading.example',
      companyName: 'Nile Trading Co',
      password: 'StrongPassword123!',
      country: 'SD',
      currency: 'USD',
      planCode: 'business',
      billingInterval: 'annual',
      acceptedTerms: true,
      termsVersion: '2026-12',
    };
    const res1 = await request(app.getHttpServer())
      .post('/v1/public/trials')
      .set('x-idempotency-key', idem)
      .send(payload);
    expect(res1.status).toBe(201);
    expect(res1.body.status).toBe('provisioned');
    expect(res1.body.planCode).toBe('business');
    expect(res1.body.billingInterval).toBe('annual');
    expect(res1.body.subscriptionStatus).toBe('trial');
    expect(res1.body.tenantCode).toMatch(/^nile-trading-co-/);

    // Idempotent replay returns same tenantCode
    const res2 = await request(app.getHttpServer())
      .post('/v1/public/trials')
      .set('x-idempotency-key', idem)
      .send(payload);
    expect(res2.status).toBe(201);
    expect(res2.body.tenantCode).toBe(res1.body.tenantCode);

    // Newly registered owner can immediately sign in via /v1/auth/login
    const loginRes = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({
        email: 'sara@niletrading.example',
        password: 'StrongPassword123!',
        audience: 'tenant',
        tenantCode: res1.body.tenantCode,
      });
    expect(loginRes.status).toBe(201);
    expect(loginRes.body.accessToken).toBeTruthy();

    // Capabilities reflect subscribed Business plan in trial state
    const capsRes = await request(app.getHttpServer())
      .get('/v1/me/capabilities')
      .set('Authorization', `Bearer ${loginRes.body.accessToken}`);
    expect(capsRes.status).toBe(200);
    expect(capsRes.body.tenant.planCode).toBe('business');
    expect(capsRes.body.tenant.status).toBe('trial');
    expect(capsRes.body.entitledModules).toContain('M05');
  });

  it('POST /v1/public/demo-requests & /v1/public/contact persist enquiries idempotently and distinguish saved enquiry from confirmed appointment', async () => {
    const demoIdem = 'demo-idem-001';
    const demoPayload = {
      fullName: 'Khalid Osman',
      workEmail: 'khalid@redsealogistics.example',
      companyName: 'Red Sea Logistics',
      country: 'SA',
      companySize: 'enterprise',
      planCode: 'enterprise',
      interestedModules: ['M01', 'M04', 'M15'],
      message: 'Need multi-entity consolidation across 4 branches.',
      phone: '+966500000000',
      locale: 'ar',
      sourceCta: 'pricing_enterprise',
    };
    const d1 = await request(app.getHttpServer())
      .post('/v1/public/demo-requests')
      .set('x-idempotency-key', demoIdem)
      .send(demoPayload);
    expect(d1.status).toBe(201);
    expect(d1.body.status).toBe('enquiry_saved');
    expect(d1.body.appointmentConfirmed).toBe(false);
    expect(d1.body.planCode).toBe('enterprise');
    expect(d1.body.referenceId).toBeTruthy();

    const d2 = await request(app.getHttpServer())
      .post('/v1/public/demo-requests')
      .set('x-idempotency-key', demoIdem)
      .send(demoPayload);
    expect(d2.status).toBe(201);
    expect(d2.body.referenceId).toBe(d1.body.referenceId);

    // Contact enquiry
    const c1 = await request(app.getHttpServer())
      .post('/v1/public/contact')
      .set('x-idempotency-key', 'contact-idem-001')
      .send({
        fullName: 'Mona Ali',
        workEmail: 'mona@almanar.example',
        companyName: 'Al Manar Group',
        topic: 'Enterprise Implementation',
        message: 'We would like to discuss data migration and onboarding timelines.',
        locale: 'en',
      });
    expect(c1.status).toBe(201);
    expect(c1.body.status).toBe('enquiry_saved');
    expect(c1.body.referenceId).toBeTruthy();
    expect(c1.body.notificationRouting.recipient).toBe('info@valueplus-sd.com');
  });
});
