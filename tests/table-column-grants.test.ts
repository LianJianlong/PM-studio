import test from 'node:test';
import assert from 'node:assert/strict';
import {visibleColumns,canRecordAction} from '../server/auth.ts';

test('table-specific column revocation stays within the table and preserves legacy project-wide rules',()=>{
  const columns=[{id:'name'},{id:'cost'},{id:'internal'}];
  const grant={role:'editor',hidden_columns:['table-a:cost','internal']};
  assert.deepEqual(visibleColumns(grant,{id:'table-a',columns}).map((column:{id:string})=>column.id),['name']);
  assert.deepEqual(visibleColumns(grant,{id:'table-b',columns}).map((column:{id:string})=>column.id),['name','cost']);
});
test('table rule overrides its department, then falls back to the project default',()=>{
  const allow={read:true,create:true,update:true,delete:true};
  const readOnly={...allow,create:false,update:false,delete:false};
  const permission={role:'editor',crud_permissions:{$data:allow,'department:engineering':readOnly}};
  assert.equal(canRecordAction(permission,{id:'a',department_id:'engineering'},'update'),false);
  assert.equal(canRecordAction({...permission,crud_permissions:{...permission.crud_permissions,a:allow}},{id:'a',department_id:'engineering'},'update'),true);
  assert.equal(canRecordAction(permission,{id:'b',department_id:'quality'},'update'),true);
});

test('multi-department role restricts table access and legacy single department still applies',async()=>{
  const {tableAllowed}=await import('../server/auth.ts');
  const grant={role:'editor',table_ids:[],department_ids:['engineering','quality']};
  const table=(department_id:string)=>({id:'table',department_id,lifecycle:'active'});
  assert.equal(tableAllowed(grant,table('engineering')),true);
  assert.equal(tableAllowed(grant,table('quality')),true);
  assert.equal(tableAllowed(grant,table('finance')),false);
  assert.equal(tableAllowed({...grant,table_ids:['another-table']},table('quality')),false);
  assert.equal(tableAllowed({...grant,department_ids:undefined,department_id:'engineering'},table('quality')),false);
  assert.equal(tableAllowed({...grant,department_ids:[]},table('finance')),true);
});
