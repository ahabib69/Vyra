import React,{useEffect,useMemo,useRef,useState} from 'react';
import {createClient} from '@supabase/supabase-js';
import {AlertCircle,CheckCircle2,Copy,DoorOpen,Link2,LoaderCircle,Radio,Send,X,Users,MessageCircle,Play,Trash2,ArrowUp,ArrowDown,RefreshCw,Clapperboard,Lock,Unlock,Plus,Volume2} from 'lucide-react';
const URL=import.meta.env.VITE_SUPABASE_URL?.trim()||'';
const KEY=import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()||'';
let singleton;
function getClient(){if(singleton)return singleton;if(!URL||!KEY)return null;try{singleton=createClient(URL,KEY,{realtime:{params:{eventsPerSecond:12}}});return singleton}catch{return null}}
const cleanCode=v=>(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,8);
const makeCode=()=>Math.random().toString(36).slice(2,8).toUpperCase();
const id=()=>Math.random().toString(36).slice(2,10);
const reactions=['🔥','❤️','😂','👏','😮','🎉'];
function videoFromUrl(raw){try{const u=new URL(raw);let videoId=u.hostname.includes('youtu.be')?u.pathname.slice(1):u.searchParams.get('v');if(!videoId&&u.pathname.includes('/shorts/'))videoId=u.pathname.split('/shorts/')[1];if(!videoId)return null;return{id:videoId,title:'YouTube video '+videoId,channel:'YouTube',thumbnail:'https://i.ytimg.com/vi/'+videoId+'/hqdefault.jpg',url:'https://www.youtube.com/watch?v='+videoId}}catch{return null}}
export default function VibeRoom({video,onClose}){
 const client=useMemo(getClient,[]),initial=cleanCode(new URLSearchParams(location.search).get('room'));
 const [draft,setDraft]=useState(initial),[code,setCode]=useState(initial),[joined,setJoined]=useState(false),[status,setStatus]=useState('Create a room or enter a friend’s code.'),[connection,setConnection]=useState('idle');
 const [members,setMembers]=useState([]),[chat,setChat]=useState([]),[message,setMessage]=useState(''),[chatOpen,setChatOpen]=useState(false),[unread,setUnread]=useState(0);
 const [queue,setQueue]=useState([]),[link,setLink]=useState(''),[host,setHost]=useState(''),[mode,setMode]=useState('open'),[speed,setSpeed]=useState(1),[cinema,setCinema]=useState(false),[toast,setToast]=useState('');
 const [name,setName]=useState(()=>localStorage.getItem('vyra-room-name')||'Guest '+Math.floor(10+Math.random()*90));
 const [reactionsNow,setReactionsNow]=useState([]),[url,setUrl]=useState('');
 const channelRef=useRef(null),applying=useRef(false),lastStateAt=useRef(0),lastSent=useRef(0),reactionTimers=useRef(new Set()),toastTimer=useRef(null);
 const myId=useMemo(()=>{let v=sessionStorage.getItem('vyra-room-member');if(!v){v=id();sessionStorage.setItem('vyra-room-member',v)}return v},[]);
 const isHost=host===myId,canControl=mode==='open'||isHost,shareUrl=code?location.origin+location.pathname+'?room='+code:'';
 const notify=t=>{setToast(t);clearTimeout(toastTimer.current);toastTimer.current=setTimeout(()=>setToast(''),2200)};
 useEffect(()=>()=>{clearTimeout(toastTimer.current);reactionTimers.current.forEach(clearTimeout)},[]);
 useEffect(()=>{if(!joined||!client||!code)return;let live=true;const channel=client.channel('vyra-vibe-'+code,{config:{broadcast:{self:false},presence:{key:myId}}});channelRef.current=channel;setConnection('connecting');
 const broadcast=(event,payload)=>channel.send({type:'broadcast',event,payload:{...payload,from:myId,at:Date.now()}});
 const updateMembers=()=>{const all=Object.values(channel.presenceState()).flat();setMembers(all);const ids=all.map(x=>x.memberId).filter(Boolean).sort();if(ids.length){setHost(current=>ids.includes(current)?current:ids[0])}};
 channel.on('presence',{event:'sync'},updateMembers).on('presence',{event:'join'},updateMembers).on('presence',{event:'leave'},updateMembers);
 channel.on('broadcast',{event:'request-state'},({payload})=>{if(live&&payload?.from!==myId){window.dispatchEvent(new CustomEvent('vyra:request-player-state'))}});
 channel.on('broadcast',{event:'playback'},({payload})=>{if(!live||payload?.from===myId||!payload)return;const at=Number(payload.at)||0;if(at<=lastStateAt.current)return;lastStateAt.current=at;applying.current=true;window.dispatchEvent(new CustomEvent('vyra:room-command',{detail:{...payload,source:'remote'}}));setTimeout(()=>{applying.current=false},500)});
 channel.on('broadcast',{event:'queue'},({payload})=>{if(live&&payload?.from!==myId&&Array.isArray(payload.items))setQueue(payload.items)});
 channel.on('broadcast',{event:'settings'},({payload})=>{if(live&&payload?.from!==myId){if(payload.mode)setMode(payload.mode);if(payload.speed)setSpeed(payload.speed)}});
 channel.on('broadcast',{event:'reaction'},({payload})=>{if(!live||!payload?.emoji)return;const item={id:id(),emoji:payload.emoji};setReactionsNow(v=>[...v,item].slice(-12));const t=setTimeout(()=>{setReactionsNow(v=>v.filter(x=>x.id!==item.id));reactionTimers.current.delete(t)},2600);reactionTimers.current.add(t)});
 channel.on('broadcast',{event:'chat'},({payload})=>{if(!live||payload?.from===myId)return;setChat(v=>[...v,payload].slice(-100));if(!chatOpen)setUnread(v=>v+1)});
 channel.on('broadcast',{event:'notice'},({payload})=>{if(live&&payload?.from!==myId)notify(payload.text||'Room updated')});
 channel.subscribe(async state=>{if(!live)return;if(state==='SUBSCRIBED'){setConnection('connected');setStatus('Connected · invite someone with your room code.');await channel.track({memberId:myId,name:name.trim()||'Guest',joinedAt:Date.now()});const ids=Object.values(channel.presenceState()).flat().map(x=>x.memberId).filter(Boolean).sort();if(!ids.length||ids[0]===myId){setHost(myId);await broadcast('settings',{host:myId,mode:'open'})}else setHost(ids[0]);await broadcast('request-state',{at:Date.now()})}else if(state==='CHANNEL_ERROR'||state==='TIMED_OUT'){setConnection('error');setStatus('Connection interrupted. Check your internet and retry.')}});
 const onLocal=e=>{if(!live||applying.current||e.detail?.source==='remote'||!canControl)return;const now=Date.now();if(now-lastSent.current<180)return;lastSent.current=now;broadcast('playback',{...e.detail,source:'local',videoId:video?.id,title:video?.title})};
 const request=()=>{if(live&&canControl)window.dispatchEvent(new CustomEvent('vyra:request-player-state'))};
 window.addEventListener('vyra:player-state',onLocal);window.addEventListener('vyra:request-player-state',request);
 return()=>{live=false;window.removeEventListener('vyra:player-state',onLocal);window.removeEventListener('vyra:request-player-state',request);channelRef.current=null;client.removeChannel(channel).catch(()=>{})};
 },[joined,client,code,myId,name,mode,canControl,video?.id,video?.title,chatOpen]);
 useEffect(()=>{if(joined&&initial&&initial!==code){setDraft(initial);setCode(initial)}},[initial,joined,code]);
 const join=value=>{if(!client){setStatus('Supabase client settings are missing in this Vercel project.');return}const c=cleanCode(value||makeCode());if(c.length<4){setStatus('Enter a room code with at least 4 characters.');return}localStorage.setItem('vyra-room-name',name);setCode(c);setDraft(c);history.replaceState(history.state,'',location.pathname+'?room='+c);setJoined(true)};
 useEffect(()=>{if(initial&&client){setCode(initial);setDraft(initial);setJoined(true)}},[]);
 const leave=()=>{setJoined(false);setConnection('idle');setCode('');setMembers([]);history.replaceState(history.state,'',location.pathname+location.hash)};
 const copy=async()=>{try{await navigator.clipboard.writeText(shareUrl);notify('Invite link copied!')}catch{notify('Room code: '+code)}};
 const send=async(event,payload)=>{if(!channelRef.current||connection!=='connected')return;const result=await channelRef.current.send({type:'broadcast',event,payload:{...payload,from:myId,at:Date.now()}});if(result!=='ok')notify('Could not send update. Try again.')};
 const react=emoji=>send('reaction',{emoji});
 const addQueue=async()=>{const v=videoFromUrl(url.trim());if(!v){notify('Paste a valid YouTube video link.');return}const next=[...queue.filter(x=>x.id!==v.id),v];setQueue(next);setUrl('');await send('queue',{items:next});await send('notice',{text:name+' added a video to Up Next'})};
 const changeQueue=async(next)=>{setQueue(next);await send('queue',{items:next})};
 const playItem=async item=>{if(!canControl)return;window.dispatchEvent(new CustomEvent('vyra:player-command',{detail:{action:'loadVideo',videoId:item.id,source:'local'}}));await send('playback',{action:'loadVideo',videoId:item.id,currentTime:0});await changeQueue(queue.filter(x=>x.id!==item.id));await send('notice',{text:name+' changed the video'})};
 const chatSend=async e=>{e.preventDefault();if(!message.trim())return;const item={id:id(),from:myId,name:name.trim()||'Guest',text:message.trim().slice(0,500),at:Date.now()};setChat(v=>[...v,item]);setMessage('');await send('chat',item)};
 const setRoomMode=async value=>{if(!isHost)return;setMode(value);await send('settings',{mode:value})};
 const setRoomSpeed=async value=>{setSpeed(value);window.dispatchEvent(new CustomEvent('vyra:player-command',{detail:{action:'setSpeed',speed:value,source:'local'}}));await send('playback',{action:'setSpeed',speed:value})};
 const resync=()=>{send('request-state',{at:Date.now()});window.dispatchEvent(new CustomEvent('vyra:request-player-state'));notify('Resync requested')};
 return <div className={'vibe-backdrop'+(cinema?' vibe-cinema':'')} role="dialog" aria-modal="true" aria-label="VYRA Vibe Room"><section className="vibe-panel vibe-panel-pro">
 <header><div><span className="eyebrow"><Radio size={12}/> WATCH TOGETHER</span><h2>Vibe <em>Rooms</em></h2></div><button aria-label="Close Vibe Rooms" onClick={onClose}><X/></button></header>
 {!joined?<><p className="vibe-description">A shared space for watching, reacting and chatting in real time.</p><label htmlFor="vibe-room-code">ROOM CODE<input id="vibe-room-code" value={draft} onChange={e=>setDraft(cleanCode(e.target.value))} onKeyDown={e=>e.key==='Enter'&&join(draft)} placeholder="ENTER CODE" maxLength={8}/></label><label>YOUR NICKNAME<input value={name} maxLength={24} onChange={e=>setName(e.target.value)} placeholder="Your name"/></label><div className="vibe-actions"><button className="gold-button" onClick={()=>join(makeCode())} disabled={!client}>Create room <Radio size={14}/></button><button className="vibe-secondary" onClick={()=>join(draft)} disabled={!client}><DoorOpen size={14}/> Join room</button></div></>:<>
 <div className="vibe-code"><small>YOUR ROOM CODE</small><b>{code}</b><button onClick={copy}><Copy size={14}/> Copy Invite Link</button></div>
 <p className={'vibe-status vibe-status-'+connection}>{connection==='connecting'?<LoaderCircle size={12}/>:connection==='connected'?<CheckCircle2 size={12}/>:<AlertCircle size={12}/>} {status}</p>
 <div className="vibe-toolbar"><button onClick={resync}><RefreshCw size={13}/> Resync</button><label><Volume2 size={13}/><select value={speed} onChange={e=>setRoomSpeed(Number(e.target.value))}>{[.75,1,1.25,1.5,1.75,2].map(x=><option key={x} value={x}>{x}x</option>)}</select></label><button onClick={()=>setCinema(v=>!v)}><Clapperboard size={13}/>{cinema?'Exit cinema':'Cinema'}</button></div>
 <div className="vibe-settings-row"><span>{isHost?'You are host':'Host: '+(members.find(m=>m.memberId===host)?.name||'Room member')}</span><label><Lock size={12}/><select value={mode} disabled={!isHost} onChange={e=>setRoomMode(e.target.value)}><option value="open">Open Mode</option><option value="host">Host-Only Mode</option></select></label></div>
 <div className="vibe-members"><b><Users size={14}/> IN THIS ROOM · {members.length}</b><div>{members.map(m=><span key={m.memberId}>{m.name||'Guest'}{m.memberId===host?' · HOST':''}</span>)}</div></div>
 <div className="vibe-reactions">{reactions.map(emoji=><button key={emoji} onClick={()=>react(emoji)} disabled={connection!=='connected'}>{emoji}</button>)}</div>
 <div className="vibe-floating-reactions" aria-hidden="true">{reactionsNow.map(x=><span key={x.id}>{x.emoji}</span>)}</div>
 <div className="vibe-queue"><div className="vibe-section-head"><b>SHARED UP NEXT <small>{queue.length}</small></b></div><div className="vibe-add-link"><input value={url} onChange={e=>setUrl(e.target.value)} onKeyDown={e=>e.key==='Enter'&&addQueue()} placeholder="Paste a YouTube link…"/><button onClick={addQueue} disabled={!canControl||!url.trim()}><Plus size={14}/></button></div>{queue.map((item,i)=><div className="vibe-queue-item" key={item.id}><img src={item.thumbnail} alt=""/><span>{item.title}</span><button title="Play next" disabled={!canControl||i===0} onClick={()=>{const n=[...queue];[n[i-1],n[i]]=[n[i],n[i-1]];changeQueue(n)}}><ArrowUp size={13}/></button><button title="Play now" disabled={!canControl} onClick={()=>playItem(item)}><Play size={13}/></button><button title="Remove" disabled={!canControl} onClick={()=>changeQueue(queue.filter(x=>x.id!==item.id))}><Trash2 size={13}/></button></div>)}</div>
 <div className="vibe-chat-head"><b><MessageCircle size={14}/> ROOM CHAT</b><button onClick={()=>{setChatOpen(v=>!v);setUnread(0)}}>{chatOpen?'Hide chat':'Open chat'}{unread>0&&<i>{unread}</i>}</button></div>
 {chatOpen&&<div className="vibe-chat"><div className="vibe-chat-messages">{chat.map(m=><p key={m.id}><b>{m.name}</b><span>{m.text}</span></p>)}</div><form onSubmit={chatSend}><input value={message} onChange={e=>setMessage(e.target.value)} placeholder="Say something…" maxLength={500}/><button><Send size={14}/></button></form></div>}
 <div className="vibe-actions"><button className="vibe-secondary" onClick={leave}><Link2 size={14}/> Leave room</button></div>
 </>}
 {!client&&<div className="vibe-config-note"><b><AlertCircle size={13}/> Supabase setup required</b><p>Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to the VYRA Vercel project, then redeploy.</p></div>}
 {toast&&<div className="vibe-inline-toast">{toast}</div>}
 </section></div>
}
