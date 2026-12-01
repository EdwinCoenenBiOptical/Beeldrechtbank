export function searchInput(value){
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('CATALOGUE_INVALID');
 const allowed=['q','court','suspect','lawyer','caseName','from','to','sort','page'];
 if(Object.keys(value).some(k=>!allowed.includes(k)))throw Error('CATALOGUE_INVALID');
 const out={page:1,sort:'new'};
 for(const field of ['q','court','suspect','lawyer','caseName']){
  const text=value[field]??'';if(typeof text!=='string'||text.length>(field==='q'?200:100)||/[\x00-\x1f]/.test(text))throw Error('CATALOGUE_INVALID');out[field]=text.trim();
 }
 for(const field of ['from','to']){const text=value[field]??'';if(typeof text!=='string'||text&&!/^\d{4}-\d{2}-\d{2}$/.test(text))throw Error('CATALOGUE_INVALID');if(text&&new Date(text+'T12:00:00Z').toISOString().slice(0,10)!==text)throw Error('CATALOGUE_INVALID');out[field]=text;}
 if(out.from&&out.to&&out.from>out.to)throw Error('CATALOGUE_INVALID');
 out.page=value.page??1;if(!Number.isSafeInteger(out.page)||out.page<1||out.page>10000)throw Error('CATALOGUE_INVALID');
 out.sort=value.sort??'new';if(!['new','old','title'].includes(out.sort))throw Error('CATALOGUE_INVALID');return out;
}
