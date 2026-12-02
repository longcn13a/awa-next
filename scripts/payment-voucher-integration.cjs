'use strict';
require('reflect-metadata');
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { DatabaseService } = require('../dist/database/database.service');
const { ProceduralDropdownRepository } = require('../dist/catalog/dropdown/procedural-dropdown.repository');
const { VoucherBookRepository } = require('../dist/catalog/voucher-book/voucher-book.repository');

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local database required');
  const db = new Client(); await db.connect(); const service = new DatabaseService();
  try {
    if ((await db.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount) throw new Error('Empty database required');
    await db.query(`CREATE SCHEMA dbo; CREATE SCHEMA sys; CREATE EXTENSION citext;
      CREATE DOMAIN dbo.udt_para_ma_dm AS citext CHECK (length(VALUE::text) <= 32);
      CREATE DOMAIN dbo.udt_tien_nt AS numeric(16,2);
      CREATE TABLE dbo.options (name citext, value citext);
      INSERT INTO dbo.options VALUES ('M_PB_DVCS_CK','1');
      CREATE TABLE dbo.cttt20 (stt_rec citext, stt_rec_tt citext, ma_ct citext, ma_kh citext, ma_dvcs citext, ma_tt numeric, ngay_ct timestamp, han_tt numeric, tien_hd dbo.udt_tien_nt, tien_dt dbo.udt_tien_nt);
      INSERT INTO dbo.cttt20 VALUES
        ('INV1',NULL,'HD1','KH','A',0,'2024-01-01',10,100,999),
        ('INV2',NULL,'HD1','KH','B',0,'2024-01-02',NULL,20,999),
        ('INV3',NULL,'HD1','KH','A',0,'2024-01-01',NULL,15,999),
        ('INV4',NULL,'HD1','KH','A',0,'2024-01-01',NULL,NULL,999),
        ('PAY1','INV1','TT','KH','A',1,'2024-01-02',NULL,NULL,30),
        ('SKIP','INV1','TT','KH','A',1,'2024-01-02',NULL,NULL,7),
        ('PAY2','INV3','TT','KH','A',1,'2024-01-02',NULL,NULL,15);
      CREATE VIEW sys.columns AS SELECT attrelid::integer AS object_id, attname::citext AS name FROM pg_attribute WHERE attnum > 0 AND NOT attisdropped;
      CREATE TABLE dbo.ph_test (ma_qs text, stt_rec text);
      CREATE TABLE dbo.ph_missing (ma_qs text);
      CREATE TABLE dbo.dmct (ma_ct citext, ten_ct citext, ten_ct2 citext, sd_hddt_yn numeric, m_phdbf citext, m_ctdbf citext, stt numeric);
      INSERT INTO dbo.dmct VALUES ('A','A','A2',1,'ph_test','detail',1),('HDX','X','X2',1,'ph_test','detail',2),('HD7','H','H2',1,'ph_test','detail',3),('BAD','B','B2',1,'ph_missing','detail',4),('CMO','C','C2',1,'ph_test','detail',5)`);
    const payment = new ProceduralDropdownRepository(service);
    const rows = await payment.get('payment', { stt_rec: 'SKIP', ma_kh: 'KH', ma_dvcs: 'A', ma_nt: 'USD' });
    assert.deepEqual(rows.map(row => row.stt_rec).sort(), ['INV1','INV4']);
    const invoice = rows.find(row => row.stt_rec === 'INV1');
    assert.equal(invoice.tien_dt, 30); assert.equal(invoice.tien_cl, 70);
    assert.deepEqual(Object.keys(invoice), ['stt_rec','stt_rec_tt','ma_ct','ma_kh','ma_dvcs','ma_tt','ngay_ct','han_tt','tien_hd','tien_dt','ngay_dh','tien_cl']);
    const due = new Date(invoice.ngay_dh);
    assert.deepEqual([due.getFullYear(), due.getMonth() + 1, due.getDate()], [2024, 1, 11]);
    assert.equal(rows.find(row => row.stt_rec === 'INV4').tien_cl, null);
    await db.query(`INSERT INTO dbo.cttt20 VALUES
      ('OVER',NULL,'HD1','KH','B',0,'2024-01-01',0,1,0),
      ('P3','OVER','TT','KH','B',1,'2024-01-01',0,0,60000000000000),
      ('P4','OVER','TT','KH','B',1,'2024-01-01',0,0,60000000000000)`);
    await assert.rejects(payment.get('payment', { stt_rec: 'SKIP', ma_kh: 'KH', ma_dvcs: 'A' }));
    await db.query("DELETE FROM dbo.cttt20 WHERE stt_rec IN ('OVER','P3','P4')");
    // The original procedure computes due dates before filtering out other units or paid invoices.
    await db.query("INSERT INTO dbo.cttt20 VALUES ('BADDATE',NULL,'HD1','KH','B',0,'2024-01-01',1000000000000,0,0)");
    await assert.rejects(payment.get('payment', { stt_rec: 'SKIP', ma_kh: 'KH', ma_dvcs: 'A' }));
    await db.query("DELETE FROM dbo.cttt20 WHERE stt_rec='BADDATE'");
    await db.query("UPDATE dbo.options SET value='0' WHERE name='M_PB_DVCS_CK'");
    assert.deepEqual((await payment.get('payment', { stt_rec: 'SKIP', ma_kh: 'KH', ma_dvcs: 'A' })).map(row => row.stt_rec).sort(), ['INV1','INV2','INV4']);
    const voucher = new VoucherBookRepository(service);
    assert.deepEqual((await voucher.voucherTypes()).map(row => row.ma_ct), ['A','HDX','HD7']);
    await db.query("INSERT INTO dbo.options VALUES ('M_QL_HD','1'),('M_TT_AD_HDDT','2')");
    assert.deepEqual((await voucher.voucherTypes()).map(row => row.ma_ct), ['A']);
    console.log('Payment and voucher type PostgreSQL integration passed');
  } finally { await service.onApplicationShutdown(); await db.end(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
