import {requireAdmin} from '../../../../lib/onedrive/server';
import {serviceClient} from '../../../../lib/supabase/service';
import {privateHeaders} from '../../../../lib/portal/server';
export async function GET(request:Request){try{
 const raw=new URL(request.url).searchParams.get('page')||'1';if(!/^\d+$/.test(raw)||Number(raw)<1||Number(raw)>10000)return Response.json({error:'Ongeldige pagina.'},{status:400,headers:privateHeaders});
 const {user}=await requireAdmin();const {data,error}=await serviceClient().rpc('admin_catalogue_access_log',{p_actor:user.id,p_page:Number(raw)});if(error)throw Error('DATABASE_REQUIRED');return Response.json(data,{headers:privateHeaders});
}catch(error){const c=error instanceof Error?error.message:'';return Response.json({error:c==='LOGIN_REQUIRED'?'Log in met je beheeraccount.':c==='ADMIN_REQUIRED'?'Alleen beheerders kunnen dit log bekijken.':'Het toegangslog is nog niet beschikbaar. Controleer beveiligingsscript 023.'},{status:c==='LOGIN_REQUIRED'?401:c==='ADMIN_REQUIRED'?403:503,headers:privateHeaders})}}
