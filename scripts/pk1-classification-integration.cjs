'use strict';
// Run only on a fresh database in the dedicated local fixture cluster.
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { classifyPostingLines } = require('../dist/accounting/k020101/classify-posting-lines');

async function main() {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGPORT !== '55433' || process.env.PGUSER !== 'awa_auth_test' || !/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE || '')) throw new Error('Dedicated local fixture required');
  const db = new Client(); await db.connect();
  try {
    const identity = await db.query('SELECT current_database() AS name, host(inet_server_addr()) AS host, inet_server_port() AS port');
    assert.deepEqual(identity.rows[0], { name: process.env.PGDATABASE, host: '127.0.0.1', port: 55433 });
    await db.query(`CREATE EXTENSION citext;
      CREATE TEMP TABLE awa_pk1_post_source (
        line_id int, nh_dk citext, ma_nt citext, ps_no numeric, ps_no_nt numeric, ps_co_nt numeric, dien_giai text, dien_giaii text);
      INSERT INTO awa_pk1_post_source VALUES
        (1,'A','VND',100,10,0,'Master','One'), (2,'a','USD',0,0,10,'Master','Two'),
        (3,'B','USD',2,0,0,'Master','Three'), (4,'B','USD',3,0,0,'Master','Four'),
        (5,'B','USD',0,0,5,'Master','Five'), (6,'C','VND',0,0,10,'Master','Six'),
        (7,NULL,'VND',1,1,0,'Master','Seven'), (8,NULL,'USD',0,0,1,'Master','Eight'),
        (9,'D',NULL,NULL,NULL,NULL,NULL,NULL);`);
    const actual = await classifyPostingLines(db, 'vnd');
    // Execute the classification statements from GLCTPK1-Post;2 independently.
    await db.query(`CREATE TEMP TABLE ref_lines AS SELECT *, 0 AS isdebit, 0 AS isheader, 0::bigint AS grcount, 0::bigint AS sgb, 999::bigint AS countps FROM awa_pk1_post_source;
      CREATE TEMP TABLE ref_group AS SELECT nh_dk, count(*) AS grcount FROM awa_pk1_post_source GROUP BY nh_dk;
      UPDATE ref_lines SET isdebit=1 WHERE ps_no<>0 OR ps_no_nt<>0;
      UPDATE ref_lines l SET grcount=g.grcount FROM ref_group g WHERE l.nh_dk=g.nh_dk;
      CREATE TEMP TABLE ref_single AS SELECT nh_dk,isdebit FROM ref_lines GROUP BY nh_dk,isdebit HAVING count(isdebit)=1;
      UPDATE ref_lines l SET isheader=1 FROM ref_single s WHERE l.nh_dk=s.nh_dk;
      UPDATE ref_lines SET isheader=0 WHERE isdebit=0;
      CREATE TEMP TABLE ref_debit AS SELECT nh_dk,count(nh_dk) AS sgb FROM ref_lines WHERE isdebit=1 GROUP BY nh_dk;
      UPDATE ref_lines l SET sgb=d.sgb FROM ref_debit d WHERE l.nh_dk=d.nh_dk;
      UPDATE ref_lines SET ps_no_nt=0,ps_co_nt=0 WHERE ma_nt='vnd'::citext;
      UPDATE ref_lines SET dien_giai=dien_giaii WHERE grcount>2;
      CREATE TEMP TABLE ref_counts AS SELECT nh_dk,isheader,count(*) AS cps FROM ref_lines GROUP BY nh_dk,isheader;
      UPDATE ref_lines l SET countps=c.cps FROM ref_counts c WHERE l.nh_dk=c.nh_dk AND l.isheader=c.isheader;`);
    const expected = (await db.query('SELECT line_id,isdebit,isheader,grcount,sgb,countps,ps_no_nt,ps_co_nt,dien_giai FROM ref_lines ORDER BY line_id')).rows;
    assert.deepEqual(actual.sort((a,b) => a.line_id-b.line_id), expected);
    console.log('PK1 posting classification matches reference on isolated PostgreSQL fixtures');
  } finally { await db.end(); }
}
main().catch(error => { console.error('PK1 classification fixture failed:', error.code || error.message); process.exitCode=1; });
