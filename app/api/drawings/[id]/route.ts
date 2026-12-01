import {requireApproved,PortalError,privateHeaders} from '../../../../lib/portal/server';
import {catalogueAccess,catalogueFailure} from '../../../../lib/security/catalogue';
import {uuid} from '../../../../lib/moneybird/server';
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){try{
 const {user}=await requireApproved();const {id}=await params;if(!uuid(id))throw new PortalError('Tekening niet gevonden.',404);
 const mode=new URL(request.url).searchParams.get('mode');if(mode&&mode!=='history')throw new PortalError('Ongeldige aanvraag.',400);
 const drawing=await catalogueAccess(request,user.id,mode==='history'?'history':'detail',{id});if(!drawing)throw new PortalError('Tekening niet gevonden of niet beschikbaar.',404);
 return Response.json({drawing},{headers:privateHeaders});
}catch(error){return catalogueFailure(error)}}
