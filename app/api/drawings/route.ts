import {requireApproved,privateHeaders,portalFailure} from '../../../lib/portal/server';
export async function GET(){try{await requireApproved();return Response.json({error:'De volledige catalogus wordt niet meer aangeboden. Gebruik de beveiligde zoekfunctie.'},{status:410,headers:privateHeaders})}catch(error){return portalFailure(error)}}
