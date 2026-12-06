// Run after npm run build. The only permitted target is a fresh, disposable loopback database.
import assert from 'node:assert/strict';
import { Pool } from 'pg';
import { DatabaseService } from '../dist/database/database.service.js';
import { K020125CalculationRepository } from '../dist/accounting/k020125/k020125-calculation.repository.js';

assert.equal(process.env.AWA_K020125_INTEGRATION, '1');
assert.equal(process.env.PGHOST, '127.0.0.1');
assert.ok(['55436', '55437'].includes(process.env.PGPORT ?? ''));
assert.equal(process.env.PGDATABASE, 'awa_k020125_synthetic');
assert.equal(process.env.PGUSER, 'awa_fixture');

const pool = new Pool();
const db = new DatabaseService();
const repository = new K020125CalculationRepository(db);

try {
  assert.equal((await pool.query("SELECT to_regnamespace('dbo') AS schema")).rows[0].schema, null);
  await pool.query(`
    CREATE EXTENSION citext;
    CREATE SCHEMA dbo;
    CREATE TABLE dbo.dmstt (ngay_dn date);
    CREATE TABLE dbo.dmtk (tk citext, tk_cn int, loai_tk int);
    CREATE TABLE dbo.cdkh (
      nam int, ma_dvcs citext, ma_kh citext, tk citext, du_no00 numeric, du_co00 numeric,
      du_no_nt00 numeric, du_co_nt00 numeric, du_no1 numeric, du_co1 numeric, du_no_nt1 numeric, du_co_nt1 numeric
    );
    CREATE TABLE dbo.cdkh11 (LIKE dbo.cdkh, ngay_ks date);
    CREATE VIEW dbo.v_cdkh AS SELECT * FROM dbo.cdkh;
    CREATE VIEW dbo.v_cdkh11 AS SELECT * FROM dbo.cdkh11;
    CREATE TABLE dbo.v_ct00 (ngay_ct date, ma_dvcs citext, ma_kh citext, tk citext, ps_no numeric,
      ps_co numeric, ps_no_nt numeric, ps_co_nt numeric);
    CREATE TABLE dbo.dmkho (ma_kho citext, ton_kho_vv int);
    CREATE TABLE dbo.dmvt (ma_vt citext, gia_ton int, vt_ton_lot int, dvt citext);
    CREATE TABLE dbo.cdvtvv (nam int, ma_kho citext, ma_vt citext, ma_vv citext, lot_nbr citext, dvt citext,
      dvt_hai citext, ton00 numeric, ton00_dvt_hai numeric, du00 numeric, du_nt00 numeric);
    CREATE TABLE dbo.cdvtvv11 (LIKE dbo.cdvtvv, ngay_ks date);
    CREATE VIEW dbo.v_cdvtvv AS SELECT * FROM dbo.cdvtvv;
    CREATE VIEW dbo.v_cdvtvv11 AS SELECT * FROM dbo.cdvtvv11;
    CREATE TABLE dbo.ct70 (ngay_ct date, ma_kho citext, ma_vt citext, ma_vv citext, lot_nbr citext, dvt citext,
      dvt_hai citext, sl_nhap numeric, sl_xuat numeric, sl_nhap_dvt_hai numeric, sl_xuat_dvt_hai numeric,
      tien_nhap numeric, tien_xuat numeric, tien_nt_n numeric, tien_nt_x numeric);
    CREATE VIEW dbo.v_ct70 AS SELECT * FROM dbo.ct70;
    CREATE TABLE dbo.cdvtvv13 (ma_kho citext, ma_vt citext, ma_vv citext, dvt citext, lot_nbr citext,
      ton13 numeric, du13 numeric, du_nt13 numeric);
    CREATE TABLE dbo.options (name citext, value citext);
    CREATE TABLE dbo.sysvar (name citext, value citext);
    CREATE TABLE dbo.userlogs (date timestamp, time citext, user_id citext, menu_id citext, action citext, host citext);
    CREATE TABLE dbo.userlog2 (date timestamp, date0 timestamp, user_name citext CHECK (user_name <> 'fail'),
      menu_id citext, action citext, count int DEFAULT 1);
    INSERT INTO dbo.dmstt VALUES ('2024-04-01');
    INSERT INTO dbo.dmtk VALUES ('131', 1, 1);
    INSERT INTO dbo.cdkh VALUES (2024, 'D', 'C', '131', 100, 10, 40, 20, 0, 0, 0, 0);
    INSERT INTO dbo.cdkh11 (nam, ma_dvcs, ma_kh, tk, du_no00, du_co00, du_no_nt00, du_co_nt00, ngay_ks)
      VALUES (2024, 'D', 'C', '131', 80, 8, 40, 20, '2025-01-01');
    INSERT INTO dbo.v_ct00 VALUES ('2025-02-10','D','C','131', 4, 24, 10, 0);
    INSERT INTO dbo.dmkho VALUES ('BASE',0), ('PROJ',1);
    INSERT INTO dbo.dmvt VALUES ('UNIT',0,0,'ea'), ('PROJECT',0,0,'ea'), ('LOT',0,1,'ea'), ('FIFO',3,0,'ea');
    INSERT INTO dbo.options VALUES ('M_QL_LOT_CK','1');
    INSERT INTO dbo.sysvar VALUES ('M_ROUND_SL','2'), ('M_ROUND','2'), ('M_ROUND_NT','2'), ('M_DETAIL_USERLOG','1');
    INSERT INTO dbo.cdvtvv VALUES
      (2024,'BASE','UNIT','P','L','ea','box',2,4,12,6), (2024,'PROJ','PROJECT','P','L','ea','box',3,6,13,5),
      (2024,'PROJ','LOT','P','L','ea','box',4,8,14,7), (2025,'BASE','FIFO','','','ea','box',1,2,1,2);
    INSERT INTO dbo.ct70 VALUES ('2025-04-15','BASE','UNIT','P','','ea','box',2,0,4,0,6,0,3,0);
  `);

  const run = (userName) => repository.calculate({ year: 2025, tk1: '131', tk2: '', userName });
  await run('fixture');
  const customer = (await pool.query('SELECT du_no00::text, du_no_nt00::text FROM dbo.cdkh WHERE nam = 2025')).rows;
  assert.deepEqual(customer, [{ du_no00: '52', du_no_nt00: '30' }]);
  const stock = (await pool.query(`SELECT ma_vt, ma_vv, lot_nbr, ton00::text FROM dbo.cdvtvv
    WHERE nam = 2025 ORDER BY ma_vt`)).rows;
  assert.deepEqual(stock, [
    { ma_vt: 'FIFO', ma_vv: '', lot_nbr: '', ton00: '1' },
    { ma_vt: 'LOT', ma_vv: '', lot_nbr: 'L', ton00: '4.00' },
    { ma_vt: 'PROJECT', ma_vv: 'P', lot_nbr: null, ton00: '3.00' },
    { ma_vt: 'UNIT', ma_vv: '', lot_nbr: null, ton00: '2.00' },
  ]);
  assert.equal(Number((await pool.query("SELECT ton13 FROM dbo.cdvtvv13 WHERE ma_vt = 'UNIT'")).rows[0].ton13), 8);
  assert.equal((await pool.query('SELECT count(*)::int AS count FROM dbo.userlogs')).rows[0].count, 1);

  await pool.query("UPDATE dbo.v_ct00 SET ps_no = 100");
  await assert.rejects(run('fail'), { status: 503 });
  assert.deepEqual((await pool.query('SELECT du_no00::text, du_no_nt00::text FROM dbo.cdkh WHERE nam = 2025')).rows, customer);
  assert.equal((await pool.query('SELECT count(*)::int AS count FROM dbo.userlogs')).rows[0].count, 1);
  console.log('K020125 synthetic balances and audit rollback passed');
} finally {
  await db.onApplicationShutdown();
  await pool.end();
}
