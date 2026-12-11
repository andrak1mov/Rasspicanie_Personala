import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import express from 'express';
import {createScheduleApi} from '../server/schedule.mjs';

test('CRUD: сохранение, перенос, отмена и отклонение конфликтов', async t => {
  const app = express();
  app.use('/api/external-schedule',createScheduleApi());
  const server=app.listen(0,'127.0.0.1');
  t.after(()=>server.close());
  await once(server,'listening');
  const endpoint=`http://127.0.0.1:${server.address().port}/api/external-schedule`;
  const send=(method,body,id)=>fetch(id?`${endpoint}/${id}`:endpoint,{method,...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  const initial=await (await send('GET')).json();
  const day=initial.days[0], shift=day.staff[0];
  const slots=[];
  for(let start=480;start<=1115;start+=5){
    if([shift.break,...shift.visits].every(v=>v.end<=start||v.start>=start+25))slots.push(start);
  }
  assert.ok(slots.length>1);
  const input={date:day.date,employeeId:shift.id,patient:'Демо',start:slots[0],si:0,ui:0};
  assert.equal((await send('POST',{...input,start:shift.break.start})).status,409);
  assert.equal((await send('POST',{...input,start:shift.visits[0].start})).status,409);
  assert.equal((await send('POST',{...input,start:1135})).status,422);
  const created=await send('POST',input);
  assert.equal(created.status,201);
  const {id,days}=await created.json();
  const lookup=days=>days[0].staff[0].visits.find(v=>v.id===id);
  assert.equal(lookup(days).end,input.start+25);
  const moved=await send('PUT',{...input,start:slots[1],patient:'Демо 2'},id);
  assert.equal(moved.status,200);
  assert.equal(lookup((await (await send('GET')).json()).days).start,slots[1]);
  assert.equal((await send('DELETE',null,id)).status,200);
  assert.equal(lookup((await (await send('GET')).json()).days),undefined);
  assert.equal((await send('DELETE',null,id)).status,404);
});
