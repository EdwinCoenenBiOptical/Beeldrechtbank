import 'server-only';
import {createHmac} from 'node:crypto';
import {isIP} from 'node:net';
import {serviceClient} from '../supabase/service';
import {PortalError,privateHeaders} from '../portal/server';
export async function catalogueAccess(request:Request,user:string,action:string,data:Record<string,unknown>={}){
 const raw=process.env.NETLIFY==='true'?request.headers.get('x-nf-client-connection-ip'):null;
 const key=process.env.SUPABASE_SECRET_KEY;
 const ip=raw&&isIP(raw)&&key?createHmac('sha256',key).update('catalogue-ip-v1|'+new Date().toISOString().slice(0,10)+'|'+raw).digest('hex'):null;
 const {data:result,error}=await serviceClient().rpc('server_catalogue_access',{p_user_id:user,p_action:action,p_data:data,p_ip_hash:ip});
 if(error)throw new PortalError(error.message.includes('APPROVAL_REQUIRED')?'Je account moet zijn goedgekeurd.':error.message.includes('DOWNLOAD_RIGHT_REQUIRED')?'Deze gegevens horen niet bij je bestelgeschiedenis.':'De beveiligde catalogus is nog niet beschikbaar. Controleer of beveiligingsscript 023 is uitgevoerd.',error.message.includes('APPROVAL_REQUIRED')||error.message.includes('DOWNLOAD_RIGHT_REQUIRED')?403:503);
 if(result?.limited)throw new PortalError('Je hebt veel verzoeken gedaan. Wacht even en probeer opnieuw.',429);
 return result;
}
export function catalogueFailure(error:unknown){
 return Response.json({error:error instanceof PortalError?error.message:'De catalogus is tijdelijk niet beschikbaar.'},{status:error instanceof PortalError?error.status:503,headers:{...privateHeaders,...(error instanceof PortalError&&error.status===429?{'Retry-After':'60'}:{})}});
}
