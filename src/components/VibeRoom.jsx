import React,{useEffect,useMemo,useRef,useState} from 'react';
import {createClient} from '@supabase/supabase-js';
import {Copy,DoorOpen,Link2,Radio,Send,X} from 'lucide-react';

/* Supabase Realtime room: video state and emoji reactions are broadcast, not stored. */
let supabaseClient=null;
function getClient(){
  const url=import.meta.env.VITE_SUPABASE_URL,anon=import.meta.env.VITE_SUPABASE_ANON_KEY;
  if(!url||!anon)return null;
  if(!supabaseClient)supabaseClient=createClient(url,anon,{realtime:{params:{eventsPerSecond:8}}});
  return supabaseClient;
}
function makeCode(){return Math.random().toString(36).slice(2,8).toUpperCase()}
export default function VibeRoom({video,onClose}){
  const client=useMemo(getClient,[]),[code,setCode]=useState(()=>new URLSearchParams(location.search).get('room')?.toUpperCase()||''),[joined,setJoined]=useState(false),[draft,setDraft]=useState(''),[status,setStatus]=useState('Create a room or enter a friend's code.'),[reactions,setReactions]=useState([]),channelRef=useRef(null),ignoreRemote=useRef(false);
  const shareUrl=code?location.origin+location.pathname+'?room='+encodeURIComponent(code):'';
  useEffect(()=>{
    if(!joined||!client||!code)return;
    const channel=client.channel('vyra-vibe-'+code,{config:{broadcast:{self:false}}});
    channel.on('broadcast',{event:'sync'},({payload})=>{
      if(!payload||ignoreRemote.current)return;
      window.dispatchEvent(new CustomEvent('vyra:room-command',{detail:payload}));
      if(payload.videoId)window.dispatchEvent(new CustomEvent('vyra:room-video',{detail:payload}));
      setStatus('Synced with your room · '+new Date().toLocaleTimeString());
    }).on('broadcast',{event:'request-sync'},()=>{window.dispatchEvent(new CustomEvent('vyra:request-player-state'))}).on('broadcast',{event:'reaction'},({payload})=>{
      const item={id:Date.now()+Math.random(),emoji:payload?.emoji||'✨'};
      setReactions(v=>[...v,item].slice(-8));setTimeout(()=>setReactions(v=>v.filter(x=>x.id!==item.id)),2600);
    }).subscribe(state=>{setStatus(state==='SUBSCRIBED'?'Connected · share the room link':'Connecting to Vibe Room…');if(state==='SUBSCRIBED')channel.send({type:'broadcast',event:'request-sync',payload:{at:Date.now()}})});
    channelRef.current=channel;
    const onLocal=e=>{
      if(e.detail?.source==='remote')return;
      channel.send({type:'broadcast',event:'sync',payload:{...e.detail,videoId:video?.id,title:video?.title,channel:video?.channel,thumbnail:video?.thumbnail,at:Date.now()}});
    };
    window.addEventListener('vyra:player-state',onLocal);
    return()=>{window.removeEventListener('vyra:player-state',onLocal);client.removeChannel(channel);channelRef.current=null};
  },[joined,client,code,video?.id]);
  const join=async(nextCode)=>{
    if(!client){setStatus('Vibe Rooms need Supabase credentials. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');return}
    const normalized=(nextCode||code||makeCode()).replace(/[^A-Z0-9]/g,'').slice(0,8);
    if(normalized.length<4){setStatus('Enter a room code with at least 4 characters.');return}
    setCode(normalized);history.replaceState({},'',location.pathname+'?room='+normalized);setJoined(true);
  };
  const sendReaction=emoji=>channelRef.current?.send({type:'broadcast',event:'reaction',payload:{emoji,at:Date.now()}});
  const copy=async()=>{try{await navigator.clipboard.writeText(shareUrl);setStatus('Invite link copied.')}catch{setStatus(shareUrl)}};
  const sendCommand=action=>window.dispatchEvent(new CustomEvent('vyra:player-command',{detail:{action,source:'room'}}));
  return <div className="vibe-backdrop" role="dialog" aria-modal="true" aria-label="VYRA Vibe Room"><section className="vibe-panel">
    <header><div><span className="eyebrow"><Radio size={12}/> WATCH TOGETHER</span><h2>Vibe <em>Rooms</em></h2></div><button aria-label="Close Vibe Rooms" onClick={onClose}><X/></button></header>
    {!joined?<><p className="vibe-description">Create a private watch room or join a friend. Playback events and reactions sync live.</p><label>ROOM CODE<input value={draft} onChange={e=>setDraft(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,8))} placeholder="ENTER CODE"/></label><div className="vibe-actions"><button className="gold-button" onClick={()=>join(makeCode())}>Create room <Radio size={14}/></button><button className="vibe-secondary" onClick={()=>join(draft)}><DoorOpen size={14}/> Join room</button></div></>:<><div className="vibe-code"><small>YOUR ROOM CODE</small><b>{code}</b><button onClick={copy}><Copy size={15}/> Copy invite</button></div><p className="vibe-status"><i/> {status}</p><div className="vibe-reactions">{['❤️','🔥','😂','😭','✨','👏','🫶','😮'].map(emoji=><button key={emoji} onClick={()=>sendReaction(emoji)}>{emoji}</button>)}</div><div className="vibe-floating-reactions">{reactions.map(x=><span key={x.id}>{x.emoji}</span>)}</div><p className="vibe-hint">Keep the same video open. Play, pause and seek actions are shared with everyone in this room.</p><button className="vibe-secondary" onClick={()=>{setJoined(false);setCode('');history.replaceState({},'',location.pathname)}}><Link2 size={14}/> Leave room</button></>}
    {!client&&<p className="vibe-config-note">Setup required: create a Supabase project, enable Realtime, then set the two VITE_SUPABASE variables in Vercel and redeploy.</p>}
  </section></div>;
}