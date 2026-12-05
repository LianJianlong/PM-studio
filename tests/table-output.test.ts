import test from 'node:test';import assert from 'node:assert/strict';
import {orderedOutputColumns,parseOutputOrder} from '../shared/table-output.ts';
test('output reconciles reordered columns with new fields and current authorization',()=>{
 const fields=[{id:'code'},{id:'name'},{id:'custom'}];
 assert.deepEqual(orderedOutputColumns(fields,['name','hidden','code','name']).map(f=>f.id),['name','code','custom']);
 assert.deepEqual(orderedOutputColumns(fields).map(f=>f.id),['code','name','custom']);
 assert.deepEqual(parseOutputOrder('name,custom,code'),['name','custom','code']);
 assert.throws(()=>parseOutputOrder(['code']));
});
