import test from 'node:test';import assert from 'node:assert/strict';
import {gridColumnOrder,moveGridColumn} from '../shared/grid-column-order.ts';
test('status is introduced first and explicit moves survive schema changes',()=>{
 const available=['__status','code','name','__plan_free_float'];
 assert.deepEqual(gridColumnOrder(['name','code'],available),['__status','name','code','__plan_free_float']);
 const moved=moveGridColumn(available,'__status','name');
 assert.deepEqual(moved,['code','name','__status','__plan_free_float']);
 assert.deepEqual(gridColumnOrder(moved,[...available,'custom']),[...moved,'custom']);
 assert.deepEqual(moveGridColumn(available,'__plan_free_float','code'),['__status','__plan_free_float','code','name']);
 assert.deepEqual(gridColumnOrder(['removed','code','code'],available),available);
});
