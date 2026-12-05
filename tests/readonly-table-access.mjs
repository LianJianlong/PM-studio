import assert from 'node:assert/strict';import {pool} from '../server/db.ts';import {tableAccess} from '../server/auth.ts';
const a=await pool.connect(),b=await pool.connect();
try{
 const user=(await a.query('SELECT id FROM users WHERE system_admin AND active LIMIT 1')).rows[0].id,table=(await a.query("SELECT id FROM data_tables WHERE lifecycle='active' LIMIT 1")).rows[0].id;
 await a.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');const result=await tableAccess(user,table,a);assert.equal(result.table.id,table);assert.equal((await a.query('SHOW transaction_read_only')).rows[0].transaction_read_only,'on');await a.query('ROLLBACK');
 await a.query('BEGIN');await tableAccess(user,table,a);await b.query('BEGIN');let blocked=false;try{await b.query('SELECT id FROM data_tables WHERE id=$1 FOR UPDATE NOWAIT',[table])}catch(e){assert.equal(e.code,'55P03');blocked=true}assert(blocked);await b.query('ROLLBACK');await a.query('ROLLBACK');
 console.log('PASS actual PostgreSQL READ ONLY access and preserved write-transaction FOR SHARE locking. No data writes.');
}finally{await a.query('ROLLBACK').catch(()=>{});await b.query('ROLLBACK').catch(()=>{});a.release();b.release();await pool.end();}
