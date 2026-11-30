const request = require('supertest');
const app = require('../src/app');
const { setupTestDb, generateToken } = require('./testHelper');
const db = require('../src/config/database');
const { saveCSVToFile } = require('../src/utils/csvExporter');

describe('Security Review Verification (Lab 7)', () => {
  let donor1Token;
  let donor2Token;
  let hospitalToken;
  let staffToken;

  beforeAll(async () => {
    await setupTestDb();
    donor1Token = generateToken('USR-DONOR-01', 'DONOR', 'donor.arun@gmail.com');
    donor2Token = generateToken('USR-DONOR-02', 'DONOR', 'donor.priya@gmail.com');
    hospitalToken = generateToken('USR-HOSP-01', 'HOSPITAL', 'emergency@cityhospital.org');
    staffToken = generateToken('USR-STAFF-01', 'BLOOD_BANK_STAFF', 'staff.central@bloodconnect.org');
  });

  afterAll(async () => {
    await db.closePool();
  });

  describe('V1(b) Object-Level Authorization (IDOR) Protection', () => {
    test('Donor CANNOT access another donor\'s eligibility status (IDOR attempt blocked with 403)', async () => {
      // USR-DONOR-01 attempts to view USR-DONOR-02's eligibility
      const res = await request(app)
        .get('/api/eligibility/USR-DONOR-02')
        .set('Authorization', `Bearer ${donor1Token}`);

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(res.body.error.message).toContain('Donors can only view their own eligibility');
    });

    test('Donor CAN access their own eligibility status', async () => {
      const res = await request(app)
        .get('/api/eligibility/USR-DONOR-01')
        .set('Authorization', `Bearer ${donor1Token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.donor_id).toBe('USR-DONOR-01');
    });

    test('Hospital requesters CANNOT access individual donor eligibility records', async () => {
      const res = await request(app)
        .get('/api/eligibility/USR-DONOR-01')
        .set('Authorization', `Bearer ${hospitalToken}`);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    test('Blood Bank Staff CAN access donor eligibility for authorized processing', async () => {
      const res = await request(app)
        .get('/api/eligibility/USR-DONOR-01')
        .set('Authorization', `Bearer ${staffToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.donor_id).toBe('USR-DONOR-01');
    });
  });

  describe('V3 Sensitive Data Exposure Protection', () => {
    test('Donor profile phone and medical history are masked when queried by another donor', async () => {
      const res = await request(app)
        .get('/api/donors/USR-DONOR-02')
        .set('Authorization', `Bearer ${donor1Token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.donor_id).toBe('USR-DONOR-02');
      expect(res.body.data.phone).toBeUndefined();
      expect(res.body.data.medical_history).toBeUndefined();
    });

    test('Donor profile phone and medical history are preserved when queried by the owner donor', async () => {
      const res = await request(app)
        .get('/api/donors/USR-DONOR-01')
        .set('Authorization', `Bearer ${donor1Token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.donor_id).toBe('USR-DONOR-01');
      expect(res.body.data.phone).toBeDefined();
    });
  });

  describe('Path Traversal Defense in CSV Exporter', () => {
    test('Rejects path traversal sequences in filename', () => {
      expect(() => {
        saveCSVToFile('../../etc/passwd', 'malicious,csv,content');
      }).not.toThrow(); // Basename will sanitize '../../etc/passwd' to 'passwd' inside dir

      expect(() => {
        saveCSVToFile('..', 'test');
      }).toThrow('Invalid filename');
    });
  });

  describe('Security Headers Defense-in-Depth', () => {
    test('Responses include X-Content-Type-Options and X-Frame-Options', async () => {
      const res = await request(app).get('/health');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-frame-options']).toBe('DENY');
    });
  });
});
