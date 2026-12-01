import {requireApproved,portalOrigin,PortalError,privateHeaders} from '../../../../lib/portal/server';
import {catalogueAccess,catalogueFailure} from '../../../../lib/security/catalogue';
import {searchInput} from '../../../../lib/security/catalogue-input.mjs';
export async function POST(request:Request){try{
 portalOrigin(request);const {user}=await requireApproved();const raw=await request.text();if(raw.length>4096)throw new PortalError('Ongeldige zoekopdracht.',400);
 let input;try{input=searchInput(JSON.parse(raw))}catch{throw new PortalError('Controleer de zoekfilters en datums.',400)}
 return Response.json(await catalogueAccess(request,user.id,'search',input),{headers:privateHeaders});
}catch(error){return catalogueFailure(error)}}
