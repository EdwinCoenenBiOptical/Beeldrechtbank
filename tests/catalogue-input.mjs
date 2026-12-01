import {test} from 'node:test';
import assert from 'node:assert/strict';
import {searchInput} from '../lib/security/catalogue-input.mjs';
test('catalogue input rejects bulk-size/user overrides, invalid dates and control characters',()=>{
 for(const body of [[],null,{limit:1600},{page:0},{page:'1'},{user_id:'other'},{from:'2026-02-31'},{q:'a\nname'},{q:'x'.repeat(201)},{sort:'random'},{from:'2026-12-01',to:'2026-11-01'}])assert.throws(()=>searchInput(body));
 const value=searchInput({q:'  O\'Brien %_  ',page:2,from:'2026-11-01',to:'2026-12-01'});assert.equal(value.q,"O'Brien %_");assert.equal(value.page,2);assert.equal(value.sort,'new');
});
