import React,{useEffect,useMemo,useRef,useState} from 'react';
import {createClient} from '@supabase/supabase-js';
import {AlertCircle,CheckCircle2,Copy,DoorOpen,Link2,LoaderCircle,Radio,Send,X} from 'lucide-react';

/*
 * Vibe Rooms use Supabase Realtime Broadcast only.
 * No database table or SQL schema is required for room state/reactions.
 */
const SUPABASE_URL=import.meta.env.VITE_SUPABASE_URL?.trim()||'';
const SUPABASE_ANON_KEY=import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()||'';

function createSupabaseClient(){
  if(!SUPABASE_URL||!SUPABASE_ANON_KEY)return null;
  try{
    const parsed=new URL(SUPABASE_URL);
    if(!['https:','http:'].includes(parsed.protocol))return null;
    return createClient(SUPABASE_URL,SUPABASE_ANON_KEY,{
      realtime:{params:{eventsPerSecond:8}}
    });
  }catch(error){
    console.error('[VYRA Vibe Rooms] Supabase configuration is invalid:',error);
    return null;
  }
}

let supabaseClient=null;
function getClient(){
  if(!supabaseClient)supabaseClient=createSupabaseClient();
  return supabaseClient;
}
function makeCode(){
  return Math.random().toString(36).slice(2,8).toUpperCase();
}
function normalizeCode(value=''){
  return value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,8);
}

export default function VibeRoom({video,onClose}){
  const client=useMemo(getClient,[]);
  const [code,setCode]=useState(()=>normalizeCode(new URLSearchParams(location.search).get('room')||''));
  const [draft,setDraft]=useState(()=>normalizeCode(new URLSearchParams(location.search).get('room')||''));
  const [joined,setJoined]=useState(false);
  const [connection,setConnection]=useState('idle');
  const [status,setStatus]=useState("Create a room or enter a friend's code.");
  const [reactions,setReactions]=useState([]);
  const channelRef=useRef(null);
  const reactionTimers=useRef(new Set());
  const shareUrl=code?location.origin+location.pathname+'?room='+encodeURIComponent(code):'';
  const configured=Boolean(client);

  useEffect(()=>{
    if(!joined||!client||!code)return undefined;
    let active=true;
    const channel=client.channel('vyra-vibe-'+code,{config:{broadcast:{self:false}}});
    channelRef.current=channel;
    setConnection('connecting');
    setStatus('Connecting securely to your Vibe Room…');

    channel
      .on('broadcast',{event:'sync'},({payload})=>{
        if(!active||!payload||payload.source==='remote')return;
        window.dispatchEvent(new CustomEvent('vyra:room-command',{detail:{...payload,source:'remote'}}));
        if(payload.videoId)window.dispatchEvent(new CustomEvent('vyra:room-video',{detail:payload}));
        setStatus('Playback synced · '+new Date().toLocaleTimeString());
      })
      .on('broadcast',{event:'request-sync'},()=>{
        if(active)window.dispatchEvent(new CustomEvent('vyra:request-player-state'));
      })
      .on('broadcast',{event:'reaction'},({payload})=>{
        if(!active)return;
        const item={id:Date.now()+Math.random(),emoji:payload?.emoji||'✨'};
        setReactions(current=>[...current,item].slice(-8));
        const timer=window.setTimeout(()=>{
          reactionTimers.current.delete(timer);
          setReactions(current=>current.filter(reaction=>reaction.id!==item.id));
        },2600);
        reactionTimers.current.add(timer);
      })
      .subscribe(async state=>{
        if(!active)return;
        if(state==='SUBSCRIBED'){
          setConnection('connected');
          setStatus('Connected · invite someone with your room code.');
          const result=await channel.send({
            type:'broadcast',
            event:'request-sync',
            payload:{at:Date.now()}
          });
          if(active&&result!=='ok')setStatus('Connected. Waiting for the other person to sync playback.');
        }else if(state==='CHANNEL_ERROR'){
          setConnection('error');
          setStatus('Could not connect. Check your Supabase Realtime settings and try again.');
        }else if(state==='TIMED_OUT'){
          setConnection('error');
          setStatus('Connection timed out. Check your internet connection and retry.');
        }else if(state==='CLOSED'){
          setConnection('idle');
          setStatus('Room connection closed.');
        }
      });

    const onLocalPlayback=async event=>{
      if(!active||event.detail?.source==='remote'||!channelRef.current)return;
      try{
        const result=await channel.send({
          type:'broadcast',
          event:'sync',
          payload:{
            ...event.detail,
            source:'local',
            videoId:video?.id,
            title:video?.title,
            channel:video?.channel,
            thumbnail:video?.thumbnail,
            at:Date.now()
          }
        });
        if(active&&result!=='ok')setStatus('Playback changed locally, but the update could not be sent.');
      }catch(error){
        if(active){
          console.error('[VYRA Vibe Rooms] Playback broadcast failed:',error);
          setStatus('Playback sync was interrupted. Reconnecting…');
        }
      }
    };
    window.addEventListener('vyra:player-state',onLocalPlayback);

    return()=>{
      active=false;
      window.removeEventListener('vyra:player-state',onLocalPlayback);
      if(channelRef.current===channel)channelRef.current=null;
      client.removeChannel(channel).catch(error=>console.warn('[VYRA Vibe Rooms] Channel cleanup:',error));
    };
  },[joined,client,code,video?.id,video?.title,video?.channel,video?.thumbnail]);

  useEffect(()=>()=>reactionTimers.current.forEach(timer=>window.clearTimeout(timer)),[]);

  const join=nextCode=>{
    if(!configured){
      setStatus('Supabase is not configured yet. Add the two VITE_SUPABASE variables to your Vercel project and redeploy.');
      return;
    }
    const normalized=normalizeCode(nextCode||code||makeCode());
    if(normalized.length<4){
      setStatus('Enter a room code containing at least 4 letters or numbers.');
      return;
    }
    setCode(normalized);
    setDraft(normalized);
    history.replaceState(history.state,'',location.pathname+'?room='+normalized);
    setJoined(true);
    setConnection('connecting');
  };

  const createRoom=()=>join(makeCode());

  const sendReaction=async emoji=>{
    const channel=channelRef.current;
    if(!channel||connection!=='connected'){
      setStatus('Wait until your room is connected before sending reactions.');
      return;
    }
    try{
      const result=await channel.send({
        type:'broadcast',
        event:'reaction',
        payload:{emoji,at:Date.now()}
      });
      if(result!=='ok')setStatus('Reaction could not be sent. Please try again.');
    }catch(error){
      console.error('[VYRA Vibe Rooms] Reaction broadcast failed:',error);
      setStatus('Reaction failed to send. Check your connection.');
    }
  };

  const copy=async()=>{
    if(!shareUrl)return;
    try{
      await navigator.clipboard.writeText(shareUrl);
      setStatus('Invite link copied. Send it to your friend.');
    }catch{
      setStatus('Copy unavailable in this browser. Share room code: '+code);
    }
  };

  const leaveRoom=()=>{
    setJoined(false);
    setCode('');
    setConnection('idle');
    setStatus("Create a room or enter a friend's code.");
    history.replaceState(history.state,'',location.pathname+location.hash);
  };

  return <div className="vibe-backdrop" role="dialog" aria-modal="true" aria-label="VYRA Vibe Room">
    <section className="vibe-panel">
      <header>
        <div><span className="eyebrow"><Radio size={12}/> WATCH TOGETHER</span><h2>Vibe <em>Rooms</em></h2></div>
        <button aria-label="Close Vibe Rooms" onClick={onClose}><X/></button>
      </header>

      {!joined?<>
        <p className="vibe-description">Create a room or join a friend. Playback, reactions and room updates sync live while everyone is connected.</p>
        <label htmlFor="vibe-room-code">ROOM CODE
          <input id="vibe-room-code" value={draft} onChange={event=>setDraft(normalizeCode(event.target.value))} onKeyDown={event=>{if(event.key==='Enter')join(draft)}} placeholder="ENTER CODE" maxLength={8} autoComplete="off" spellCheck="false"/>
        </label>
        <div className="vibe-actions">
          <button className="gold-button" onClick={createRoom} disabled={!configured}>Create room <Radio size={14}/></button>
          <button className="vibe-secondary" onClick={()=>join(draft)} disabled={!configured}><DoorOpen size={14}/> Join room</button>
        </div>
      </>:<>
        <div className="vibe-code">
          <small>YOUR ROOM CODE</small><b>{code}</b>
          <button onClick={copy}><Copy size={15}/> Copy invite</button>
        </div>
        <p className={'vibe-status vibe-status-'+connection}>
          {connection==='connecting'?<LoaderCircle size={12} className="vibe-status-spin"/>:connection==='connected'?<CheckCircle2 size={12}/>:<AlertCircle size={12}/>}
          {status}
        </p>
        <div className="vibe-reactions">
          {['❤️','🔥','😂','😭','✨','👏','🫶','😮'].map(emoji=><button key={emoji} onClick={()=>sendReaction(emoji)} disabled={connection!=='connected'} aria-label={'Send '+emoji+' reaction'}>{emoji}</button>)}
        </div>
        <div className="vibe-floating-reactions" aria-live="polite">{reactions.map(item=><span key={item.id}>{item.emoji}</span>)}</div>
        <p className="vibe-hint">Share the invite link or room code. Playback changes and reactions appear for everyone in this room.</p>
        <div className="vibe-actions">
          {connection==='error'&&<button className="vibe-secondary" onClick={()=>{setJoined(false);window.setTimeout(()=>join(code),0)}}><Radio size={14}/> Reconnect</button>}
          <button className="vibe-secondary" onClick={leaveRoom}><Link2 size={14}/> Leave room</button>
        </div>
      </>}

      {!configured&&<div className="vibe-config-note" role="status">
        <b><AlertCircle size={13}/> Supabase setup required</b>
        <p>Vibe Rooms need both public client settings in your Vercel project. Add each variable separately:</p>
        <div className="vibe-env-list">
          <div className="vibe-env-item">
            <span>Project URL</span>
            <code>VITE_SUPABASE_URL</code>
          </div>
          <div className="vibe-env-item">
            <span>Public anon / publishable key</span>
            <code>VITE_SUPABASE_ANON_KEY</code>
          </div>
        </div>
        <p>In Supabase, create a project and copy its Project URL and anon (publishable) key. In Vercel, open Project → Settings → Environment Variables, add both names for Production (and Preview if needed), then redeploy.</p>
        <small>Never put a service_role or secret key in a VITE_ variable or commit it to GitHub.</small>
      </div>}
    </section>
  </div>;
}
