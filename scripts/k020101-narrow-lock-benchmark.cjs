'use strict';
// Synthetic, independent numbers; does not measure the real PK1 workflow.
const assert=require('node:assert/strict');
const {Pool}=require('pg');
const {performance}=require('node:perf_hooks');
const {lockPk1Write}=require('../dist/accounting/k020101/pk1-write-lock');
const {lockPk1VoucherNumber,lockPk1PayableIds}=require('../dist/accounting/k020101/pk1-narrow-lock');
async function main(){
  if(process.env.PGHOST!=='127.0.0.1'||process.env.PGPORT!=='55433'||process.env.PGUSER!=='awa_auth_test'||!/^awa_auth_test[0-9]+$/.test(process.env.PGDATABASE||''))throw new Error('Dedicated local fixture required');
  const pool=new Pool({max:10,connectionTimeoutMillis:10000});
  try{
    assert.deepEqual((await pool.query('SELECT current_database() AS name,host(inet_server_addr()) AS host,inet_server_port() AS port')).rows[0],{name:process.env.PGDATABASE,host:'127.0.0.1',port:55433});
    if((await pool.query("SELECT 1 FROM pg_namespace WHERE nspname='dbo'")).rowCount)throw new Error('Fixture database must be empty');
    await pool.query('CREATE SCHEMA dbo; CREATE EXTENSION citext; CREATE TABLE dbo.pk1_benchmark(id integer,value text)');
    async function scenario(workers,mode){
      const count=100,durations=[],start=performance.now();let next=0;
      await Promise.all(Array.from({length:workers},async()=>{
        while(true){
          const id=next++;if(id>=count)break;const began=performance.now(),c=await pool.connect();
          try{
            await c.query('BEGIN');
            if(mode==='global')await lockPk1Write(c);
            if(mode==='narrow')await lockPk1VoucherNumber(c,`BENCH-${id}`);
            await c.query('SELECT 1'); await c.query('SELECT pg_sleep(0.004)');
            if(mode==='narrow')await lockPk1PayableIds(c);
            await c.query('SELECT pg_sleep(0.001)');
            await c.query('INSERT INTO dbo.pk1_benchmark(id,value) VALUES($1,$2)',[id,'fixture']);
            await c.query('COMMIT');
          }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
          durations.push(performance.now()-began);
        }
      }));
      durations.sort((a,b)=>a-b);const elapsed=performance.now()-start;
      return {workers,mode,count,pool:10,simulatedBeforeIdMs:4,simulatedAfterIdMs:1,
        p50_ms:+durations[Math.ceil(count*.5)-1].toFixed(2),p95_ms:+durations[Math.ceil(count*.95)-1].toFixed(2),
        elapsed_ms:+elapsed.toFixed(2),per_second:+(count*1000/elapsed).toFixed(2)};
    }
    for(const n of [1,10,50])for(const mode of ['none','global','narrow'])console.log(JSON.stringify(await scenario(n,mode)));
  }finally{await pool.end();}
}
main().catch(e=>{console.error('PK1 narrow benchmark failed:',e.code||e.message);process.exitCode=1;});
