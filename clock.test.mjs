import {test} from 'node:test'
import assert from 'node:assert/strict'
import {shanghai} from './clock.js'
const at=s=>shanghai(new Date(s+'+08:00'))
test('上海时间亮灯、提醒及次日恢复',()=>{
  assert.equal(at('2026-07-01T17:59').night,false)
  assert.equal(at('2026-07-01T18:00').night,true)
  assert.equal(at('2026-07-01T23:44').sleep,false)
  assert.equal(at('2026-07-01T23:45').sleep,true)
  assert.equal(at('2026-07-02T05:59').sleep,true)
  assert.deepEqual(at('2026-07-02T06:00'),{sleep:false,night:false,festival:''})
})
test('跨年、圣诞与农历正月边界',()=>{
  for(const day of ['2026-12-31','2027-01-01'])assert.equal(at(day+'T00:01').festival,'newyear')
  assert.equal(at('2026-12-25T12:00').festival,'christmas')
  assert.equal(at('2026-02-16T23:59').festival,'')
  assert.equal(at('2026-02-17T00:00').festival,'spring')
  assert.equal(at('2026-03-03T16:00').festival,'spring')
  assert.equal(at('2026-03-04T00:00').festival,'')
})
