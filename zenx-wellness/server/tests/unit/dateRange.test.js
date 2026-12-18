import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dateRangeQuerySchema} from '../../src/schemas/dateRange.schema.js';
import {listEnquiriesQuerySchema} from '../../src/schemas/enquiry.schema.js';

test('date range allows inclusive endpoints and one-sided ranges',()=>{
  for(const value of [{},{from:'2026-12-18'},{to:'2026-12-18'},{from:'2026-12-18',to:'2026-12-18'}]) assert.equal(dateRangeQuerySchema.safeParse(value).success,true);
});
test('date range rejects impossible, malformed and reversed dates',()=>{
  for(const value of [{from:'2026-02-30'},{to:'not-a-date'},{from:'2026-12-19',to:'2026-12-18'},{from:'2026-12-18T00:00:00Z'}]) assert.equal(dateRangeQuerySchema.safeParse(value).success,false);
  assert.equal(listEnquiriesQuerySchema.safeParse({from:'2026-12-19',to:'2026-12-18',page:1}).success,false);
});
