import {createClient} from '@supabase/supabase-js';
export const config={schedule:'15 * * * *'};
export default async()=>{
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SECRET_KEY;
 if(!url||!key){console.error('catalogue-security-maintenance: configuration unavailable');return;}
 const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error}=await client.rpc('catalogue_security_maintenance');
 if(error)console.error('catalogue-security-maintenance: database unavailable');else console.info('catalogue-security-maintenance',data);
};
