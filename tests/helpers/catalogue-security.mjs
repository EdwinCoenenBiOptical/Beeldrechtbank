import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
export async function catalogueSecurityChecks({db,migration,buyer,pending,outsider,admin,batch,image,purpose,auth,quote,order}){
 await db.exec('reset role');await migration('023_catalogue_access_security');
 const call=async(user,action,data={},ip=null)=>{await db.exec('reset role;set role service_role');return(await db.query('select public.server_catalogue_access($1,$2,$3,$4) r',[user,action,data,ip])).rows[0].r};
 await auth(buyer);await assert.rejects(db.exec('select public.catalogue_public_rows()'),/permission denied/);
 await assert.rejects(db.exec("select public.server_catalogue_access(null,'search')"),/permission denied/);
 await assert.rejects(db.exec('select * from private.catalogue_access_log'),/permission denied/);
 await db.exec('reset role;set role anon');await assert.rejects(db.exec('select public.catalogue_public_rows()'),/permission denied/);
 await db.exec('reset role');await assert.rejects(db.exec('select private.catalogue_public_rows()'),/BULK_DISABLED/);
 await assert.rejects(call(pending,'search'),/APPROVAL_REQUIRED/);
 const ids=[];
 for(let i=0;i<50;i++){
  const id=randomUUID();ids.push(id);
  await db.exec('reset role');await db.query("insert into private.catalogue_entries(batch_id,id,image_key,source_path,metadata,publish_requested,download_allowed,preview_key,preview_fingerprint,preview_status) values($1,$2,$3,$4,$5,true,true,'private-key',$6,'ready')",[batch,id,`private-full-name-${i}.jpg`,`Rechtbanktekeningen/Beelden/private-${i}.jpg`,{title:'Secret court description '+i,date:'2026-11-30',court:'Den Haag',suspects:['Jane SecretSurname'],lawyers:['Secret Lawyer'],caseName:'Confidential Case',keywords:['private'],crimeDescription:'Sensitive private accusation'},'b'.repeat(64)]);
 }
 const one=await call(buyer,'search',{page:1}),two=await call(buyer,'search',{page:2});
 assert.equal(one.drawings.length,24);assert.equal(two.drawings.length,24);assert.ok(one.has_more);assert.ok(!two.drawings.some(d=>one.drawings.some(o=>o.id===d.id)));
 assert.ok(!JSON.stringify(one.drawings).includes('SecretSurname'));assert.ok(!JSON.stringify(one.drawings).includes('Sensitive private accusation'));assert.ok(one.drawings.every(d=>!('key' in d)&&!('crimeDescription' in d)&&d.title==='Rechtbanktekening'));
 const search=await call(buyer,'search',{q:'Sensitive private accusation',page:1});assert.equal(search.total,50);
 const detail=await call(buyer,'detail',{id:ids[0]});assert.equal(detail.suspect,'Jane SecretSurname');assert.equal(detail.crimeDescription,'Sensitive private accusation');assert.ok(detail.detailsLoaded);
 await assert.rejects(call(outsider,'history',{id:ids[0]}),/DOWNLOAD_RIGHT_REQUIRED/);
 const history=await call(admin,'history',{id:ids[0]});assert.ok(!('crimeDescription' in history));
 assert.ok(await call(buyer,'history',{id:image}),'own purchased metadata remains accessible');
 await db.exec('reset role');await db.query('update private.catalogue_entries set publish_requested=false where id=$1',[ids[0]]);assert.equal(await call(buyer,'detail',{id:ids[0]}),null);
 await db.exec('reset role');await db.exec("update private.catalogue_access_limits set per_minute=3 where action='search';delete from private.catalogue_rate_windows;");
 for(let i=0;i<3;i++)assert.ok(!(await call(buyer,'search')).limited);
 assert.equal((await call(buyer,'search')).limited,true,'shared database limits persist across independent calls');
 await db.exec('reset role');await db.exec("delete from private.catalogue_rate_windows;update private.catalogue_access_limits set per_minute=100,ip_per_minute=1 where action='detail';");
 assert.ok(!(await call(buyer,'detail',{id:ids[1]},'a'.repeat(64))).limited);
 assert.equal((await call(outsider,'detail',{id:ids[1]},'a'.repeat(64))).limited,true,'IP budget shared across accounts');
 await db.exec('reset role;set role service_role');await assert.rejects(db.query('select public.admin_catalogue_access_log($1,1)',[buyer]),/ADMIN_REQUIRED/);const audit=(await db.query('select public.admin_catalogue_access_log($1,1) r',[admin])).rows[0].r;assert.ok(audit.events.length>0&&audit.events.length<=40);assert.ok(!JSON.stringify(audit).includes('Sensitive private accusation'));
 await db.exec('reset role');const cols=(await db.query("select column_name from information_schema.columns where table_schema='private' and table_name='catalogue_access_log'")).rows.map(r=>r.column_name);assert.deepEqual(cols.sort(),['id','user_id','action','image_id','created_at'].sort());
 await db.query("insert into private.catalogue_access_log(user_id,action,created_at) values($1,'search',now()-interval '91 days'),($1,'search',now()-interval '89 days')",[buyer]);
 await db.exec('set role service_role');assert.ok((await db.query('select public.catalogue_security_maintenance() r')).rows[0].r.removed>=1);
 await db.exec('reset role');assert.equal((await db.query("select count(*)::int n from private.catalogue_access_log where created_at<now()-interval '90 days'")).rows[0].n,0);assert.equal((await db.query("select count(*)::int n from private.catalogue_access_log where created_at<now()-interval '88 days'")).rows[0].n,1);
 await db.query('update private.catalogue_entries set download_allowed=true where id=$1',[image]);await db.exec("delete from private.catalogue_rate_windows;update private.catalogue_access_limits set per_minute=1 where action='quote';");await auth(buyer);await quote();await assert.rejects(quote(),/CATALOGUE_RATE_LIMIT/);
 await db.exec('reset role');await db.exec("delete from private.catalogue_rate_windows;update private.catalogue_access_limits set per_minute=60 where action='quote'");await auth(buyer);const repeat=await order(await quote());assert.ok(repeat.owned);await db.exec('reset role');assert.equal((await db.query('select count(*)::int n from public.orders')).rows[0].n,1,'security migration preserves existing orders/rights and repeat-download semantics');
 console.log('Security checks passed: bulk RPC disabled, page bounds/minimal list, full detail per request, ownership-scoped history, rate/IP windows, audit minimisation, 90-day deletion and existing rights.');
}
