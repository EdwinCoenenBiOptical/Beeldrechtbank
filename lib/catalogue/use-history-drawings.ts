'use client';
import {useEffect,useState} from 'react';
import type {Drawing} from './types';
export function useHistoryDrawings(ids:string[],provided:Drawing[]){
 const [rows,setRows]=useState<Drawing[]>([]);
 const key=[...new Set(ids.filter(id=>/^[a-f0-9-]{36}$/i.test(id)))].slice(0,20).sort().join(',');
 useEffect(()=>{
  const c=new AbortController();setRows([]);if(!key)return()=>c.abort();
  // Small concurrency avoids a page of history causing a burst. Only owned/admin histories are allowed server-side.
  const list=key.split(','),found:Drawing[]=[];
  async function load(){
   while(list.length&&!c.signal.aborted){const id=list.shift();try{const r=await fetch('/api/drawings/'+id+'?mode=history',{cache:'no-store',signal:c.signal});if(r.ok){const d=await r.json();if(d.drawing){found.push(d.drawing);if(!c.signal.aborted)setRows([...found]);}}}catch{/* Existing order snapshot remains available if a current preview cannot be read. */}}
  }
  void Promise.all([load(),load()]);return()=>c.abort();
 },[key]);
 return [...provided.filter(d=>d.detailsLoaded),...rows];
}
