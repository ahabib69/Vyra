import React,{useCallback,useEffect,useRef,useState} from 'react';
import {X,Minus,Maximize2,Minimize2,Play,Pause,Plus,Check,Move,ChevronDown,PictureInPicture} from 'lucide-react';

/* Decode YouTube's HTML-encoded titles before displaying them. */
function decodeTitle(value=''){
  if(typeof document==='undefined')return value;
  const node=document.createElement('textarea');node.innerHTML=value;return node.value;
}
const SIZES={small:{width:340,height:330},medium:{width:650,height:410},large:{width:900,height:540}};
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));

/* Load the official YouTube IFrame API once and share its readiness promise. */
let ytPromise;
function loadYouTubeAPI(){
  if(typeof window==='undefined')return Promise.resolve(null);
  if(window.YT?.Player)return Promise.resolve(window.YT);
  if(!ytPromise){
    ytPromise=new Promise(resolve=>{
      let timeout,settled=false;
      const finish=value=>{if(settled)return;settled=true;window.clearTimeout(timeout);resolve(value)};
      const previous=window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady=()=>{try{previous?.()}finally{finish(window.YT||null)}};
      let script=document.querySelector('script[data-vyra-youtube-api]');
      if(!script){script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';script.async=true;script.dataset.vyraYoutubeApi='true';document.head.appendChild(script)}
      script.addEventListener('error',()=>{ytPromise=null;finish(null)},{once:true});
      timeout=window.setTimeout(()=>{if(!window.YT?.Player)ytPromise=null;finish(window.YT||null)},12000);
    });
  }
  return ytPromise;
}

/* Reusable floating player: persistent playback, resize presets, drag/snap and fullscreen. */
export default function NowPlayingPlayer({video,next=[],onPlayNext,onClose,onSave,isSaved=false}){
  const rootRef=useRef(null),mountRef=useRef(null),playerRef=useRef(null),resizeRef=useRef(null),dragRef=useRef(null),swipeRef=useRef(null),videoIdRef=useRef(video?.id),remoteCommandRef=useRef(false);
  const [size,setSize]=useState(()=>{try{return JSON.parse(localStorage.getItem('vyra-player-size'))||SIZES.medium}catch{return SIZES.medium}});
  const [position,setPosition]=useState(null),[minimized,setMinimized]=useState(false),[fullscreen,setFullscreen]=useState(false),[fallbackFullscreen,setFallbackFullscreen]=useState(false),[playing,setPlaying]=useState(true),[nextOpen,setNextOpen]=useState(false),[playerError,setPlayerError]=useState('');
  const title=decodeTitle(video?.title||'Untitled video');

  /* Create one IFrame API player; changing videos loads into the same player instance. */
  useEffect(()=>{
    let alive=true;const initialVideoId=video.id;
    loadYouTubeAPI().then(YT=>{
      if(!alive||!mountRef.current)return;
      if(!YT?.Player){setPlayerError('YouTube playback could not initialize. Check your connection and try again.');return}
      playerRef.current=new YT.Player(mountRef.current,{videoId:video.id, playerVars:{autoplay:1,rel:0,playsinline:1,modestbranding:1},events:{
        onReady:()=>{if(alive){setPlaying(true);if(videoIdRef.current!==initialVideoId){try{playerRef.current?.loadVideoById(videoIdRef.current)}catch{}}else{const start=Number(new URLSearchParams(location.search).get('t')||0);if(start>0)try{playerRef.current?.seekTo(start,true)}catch{}}}},
        onError:e=>{window.dispatchEvent(new CustomEvent('vyra:player-state',{detail:{action:'error',source:'local'}}));setPlaying(false);const messages={2:'This video has an invalid ID.',5:'This video cannot be played in the HTML5 player.',100:'This video is unavailable or private.',101:'The creator does not allow embedded playback.',150:'The creator does not allow embedded playback.'};setPlayerError(messages[e.data]||'This video could not be loaded.')},
        onStateChange:e=>{const state=e.data===YT.PlayerState.PLAYING?'play':e.data===YT.PlayerState.PAUSED?'pause':e.data===YT.PlayerState.ENDED?'ended':'buffering';if(state==='play')setPlaying(true);if(state==='pause'||state==='ended')setPlaying(false);if(state==='ended'){window.dispatchEvent(new CustomEvent('vyra:song-ended'));window.dispatchEvent(new CustomEvent('vyra:queue-ended'))}try{window.dispatchEvent(new CustomEvent('vyra:player-state',{detail:{action:state,currentTime:playerRef.current?.getCurrentTime?.()||0,source:remoteCommandRef.current?'remote':'local'}}))}catch{}}
      }});
    }).catch(()=>{});
    return()=>{alive=false;window.dispatchEvent(new CustomEvent('vyra:player-state',{detail:{action:'stop',source:'local'}}));try{playerRef.current?.destroy()}catch{}playerRef.current=null};
  },[]);
  useEffect(()=>{
    if(!video?.id||videoIdRef.current===video.id)return;
    videoIdRef.current=video.id;setPlayerError('');
    try{playerRef.current?.loadVideoById(video.id);setPlaying(true)}catch{}
  },[video?.id]);
  useEffect(()=>{const timer=window.setInterval(()=>{const p=playerRef.current;if(!p)return;try{const state=p.getPlayerState();if(state===1)window.dispatchEvent(new CustomEvent('vyra:player-state',{detail:{action:'play',currentTime:p.getCurrentTime(),source:'local'}}))}catch{}},3000);return()=>window.clearInterval(timer)},[]);
  const togglePlayback=useCallback(()=>{const p=playerRef.current;if(!p)return;try{if(p.getPlayerState()===1){p.pauseVideo();setPlaying(false)}else{p.playVideo();setPlaying(true)}}catch{}},[]);
  /* Accept room sync and lock-screen playback commands without recreating the iframe. */
  useEffect(()=>{const command=e=>{const p=playerRef.current,d=e.detail||{};remoteCommandRef.current=true;window.setTimeout(()=>{remoteCommandRef.current=false},1200);try{if(d.action==='loadVideo'&&d.videoId){p?.loadVideoById(d.videoId);return}if(d.action==='setSpeed'&&Number.isFinite(d.speed)){p?.setPlaybackRate(d.speed);return}if(d.action==='play'){if(Number.isFinite(d.currentTime)&&Math.abs((p?.getCurrentTime?.()||0)-d.currentTime)>1.5)p?.seekTo(d.currentTime,true);p?.playVideo()}if(d.action==='pause')p?.pauseVideo();if(d.action==='seek'&&Number.isFinite(d.currentTime)){const drift=Math.abs((p?.getCurrentTime?.()||0)-d.currentTime);if(drift>1.5)p?.seekTo(d.currentTime,true)}}catch{}};const request=()=>{const p=playerRef.current;if(!p)return;try{const state=p.getPlayerState();window.dispatchEvent(new CustomEvent('vyra:player-state',{detail:{action:state===1?'play':'pause',currentTime:p.getCurrentTime(),source:'local'}}))}catch{}};window.addEventListener('vyra:room-command',command);window.addEventListener('vyra:player-command',command);window.addEventListener('vyra:request-player-state',request);return()=>{window.removeEventListener('vyra:room-command',command);window.removeEventListener('vyra:player-command',command);window.removeEventListener('vyra:request-player-state',request)}},[]);
  /* Media Session exposes playback controls on supported lock screens and headsets. */
  useEffect(()=>{if(!('mediaSession' in navigator))return;try{navigator.mediaSession.metadata=new MediaMetadata({title,artist:video.channel||'VYRA',artwork:video.thumbnail?[{src:video.thumbnail,sizes:'512x512',type:'image/jpeg'}]:[]});navigator.mediaSession.setActionHandler('play',()=>playerRef.current?.playVideo());navigator.mediaSession.setActionHandler('pause',()=>playerRef.current?.pauseVideo());navigator.mediaSession.setActionHandler('nexttrack',()=>onPlayNext?.(next[0]));navigator.mediaSession.setActionHandler('seekto',d=>{if(Number.isFinite(d.seekTime))playerRef.current?.seekTo(d.seekTime,true)})}catch{}return()=>{try{['play','pause','nexttrack','seekto'].forEach(a=>navigator.mediaSession.setActionHandler(a,null))}catch{}}},[title,video.channel,video.thumbnail,onPlayNext,next]);

  /* Persist dimensions and clamp them to the current viewport. */
  const applySize=useCallback((w,h)=>{
    const maxW=Math.max(280,window.innerWidth-16),maxH=Math.max(260,window.innerHeight-16);
    const nw=clamp(w,280,maxW),nh=clamp(h,220,maxH);
    setSize({width:nw,height:nh});
    try{localStorage.setItem('vyra-player-size',JSON.stringify({width:nw,height:nh}))}catch{}
  },[]);
  useEffect(()=>{const onResize=()=>{applySize(size.width,size.height);if(position)setPosition(p=>({left:clamp(p.left,8,Math.max(8,innerWidth-size.width-8)),top:clamp(p.top,8,Math.max(8,innerHeight-size.height-8))}))};window.addEventListener('resize',onResize);return()=>window.removeEventListener('resize',onResize)},[size.width,size.height,position,applySize]);

  /* Pointer-based resize supports both touch and mouse without scrolling the page. */
  const startResize=e=>{e.preventDefault();e.stopPropagation();e.currentTarget.setPointerCapture?.(e.pointerId);resizeRef.current={x:e.clientX,y:e.clientY,w:rootRef.current.offsetWidth,h:rootRef.current.offsetHeight};};
  const moveResize=e=>{if(!resizeRef.current)return;const r=resizeRef.current;applySize(r.w+e.clientX-r.x,r.h+e.clientY-r.y)};
  const stopResize=()=>{resizeRef.current=null};

  /* Header dragging is clamped to the viewport and snaps to the nearest corner on release. */
  const startDrag=e=>{
    if(e.target.closest('button'))return;
    if(e.pointerType==='mouse'&&e.button!==0)return;
    const r=rootRef.current.getBoundingClientRect();dragRef.current={x:e.clientX,y:e.clientY,left:r.left,top:r.top,moved:false};
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const moveDrag=e=>{if(!dragRef.current)return;const d=dragRef.current;const dx=e.clientX-d.x,dy=e.clientY-d.y;if(Math.abs(dx)+Math.abs(dy)>3)d.moved=true;setPosition({left:clamp(d.left+dx,8,Math.max(8,innerWidth-rootRef.current.offsetWidth-8)),top:clamp(d.top+dy,8,Math.max(8,innerHeight-rootRef.current.offsetHeight-8))})};
  const stopDrag=()=>{if(!dragRef.current)return;const r=rootRef.current.getBoundingClientRect(),left=r.left+r.width/2<innerWidth/2?8:Math.max(8,innerWidth-r.width-8),top=r.top+r.height/2<innerHeight/2?8:Math.max(8,innerHeight-r.height-8);setPosition({left,top});dragRef.current=null};

  /* Fullscreen API with an in-app fixed-position fallback and optional mobile landscape lock. */
  const exitFullscreen=useCallback(async()=>{
    if(document.fullscreenElement){try{await document.exitFullscreen()}catch{}}
    setFallbackFullscreen(false);setFullscreen(false);
    try{screen.orientation?.unlock?.()}catch{}
  },[]);
  const toggleFullscreen=useCallback(async()=>{
    if(fullscreen||fallbackFullscreen){await exitFullscreen();return}
    setMinimized(false);setFullscreen(true);
    try{
      if(rootRef.current?.requestFullscreen)await rootRef.current.requestFullscreen();
      else setFallbackFullscreen(true);
    }catch{setFallbackFullscreen(true)}
    try{await screen.orientation?.lock?.('landscape')}catch{}
  },[fullscreen,fallbackFullscreen,exitFullscreen]);
  useEffect(()=>{const sync=()=>{const active=!!document.fullscreenElement;setFullscreen(active||fallbackFullscreen);if(!active&&!fallbackFullscreen){try{screen.orientation?.unlock?.()}catch{}}};document.addEventListener('fullscreenchange',sync);return()=>document.removeEventListener('fullscreenchange',sync)},[fallbackFullscreen]);

  /* Desktop shortcuts are scoped to the open player and ignore text inputs. */
  useEffect(()=>{
    const key=e=>{if(e.target.closest('input,textarea,[contenteditable="true"]'))return;if(e.key==='Escape'){if(fullscreen||fallbackFullscreen)exitFullscreen();else if(minimized)setMinimized(false)}if(e.key.toLowerCase()==='f'&&!e.ctrlKey&&!e.metaKey)toggleFullscreen();if(e.key.toLowerCase()==='m'&&!e.ctrlKey&&!e.metaKey)setMinimized(v=>!v);if(e.key===' '&&e.target===document.body){e.preventDefault();togglePlayback()}if(e.key.toLowerCase()==='n'&&!e.ctrlKey&&!e.metaKey&&next[0])onPlayNext?.(next[0])};
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  },[fullscreen,fallbackFullscreen,minimized,toggleFullscreen,exitFullscreen,togglePlayback,next,onPlayNext]);
  const swipeStart=e=>{swipeRef.current={x:e.clientX,y:e.clientY}};
  const swipeEnd=e=>{if(!swipeRef.current)return;const dy=e.clientY-swipeRef.current.y,dx=Math.abs(e.clientX-swipeRef.current.x);if(dy>65&&dx<70)setMinimized(true);swipeRef.current=null};
  const style=fullscreen||fallbackFullscreen?undefined:{width:size.width,height:minimized?72:size.height,'--wfp-width':size.width+'px',...(position?{'--wfp-left':position.left+'px','--wfp-top':position.top+'px',left:position.left,top:position.top,right:'auto',bottom:'auto'}:{})};

  return <section ref={rootRef} className={'watch-float-v2'+(minimized?' is-minimized':'')+(position?' is-positioned':'')+((fullscreen||fallbackFullscreen)?' is-fullscreen':'')+(fallbackFullscreen?' fullscreen-fallback':'')} style={style} aria-label="Now Playing">
    {/* Header: draggable surface, swipe-down minimize, preset sizes and window controls. */}
    <header className="wfp-header" onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={stopDrag} onPointerCancel={stopDrag} onTouchStart={swipeStart} onTouchEnd={swipeEnd}>
      <span className="wfp-grip"><Move size={13}/></span><span className="wfp-live-dot"/><span className="wfp-label">NOW PLAYING</span><span className="wfp-title" title={title}>{title}</span><span className="wfp-channel">{video.channel||'YouTube'}</span>
      <div className="wfp-presets" onPointerDown={e=>e.stopPropagation()}>{Object.entries(SIZES).map(([name,s])=><button key={name} className={size.width===s.width?'active':''} onClick={()=>applySize(s.width,s.height)}>{name}</button>)}</div>
      <div className="wfp-actions" onPointerDown={e=>e.stopPropagation()}>
        <button aria-label="Picture in Picture unavailable for embedded YouTube" title="YouTube embed does not expose a PiP video element" disabled><PictureInPicture/></button><button aria-label="Toggle fullscreen" title="Fullscreen (F)" onClick={toggleFullscreen}>{fullscreen||fallbackFullscreen?<Minimize2/>:<Maximize2/>}</button>
        <button aria-label="Minimize player" title="Minimize (M)" onClick={()=>setMinimized(v=>!v)}><Minus/></button>
        <button aria-label="Close player" title="Close" onClick={onClose}><X/></button>
      </div>
    </header>

    {/* Minimized mode keeps the same YouTube player mounted so audio continues uninterrupted. */}
    {minimized&&<div className="wfp-mini" onClick={()=>setMinimized(false)}><img src={video.thumbnail||'https://i.ytimg.com/vi/'+video.id+'/mqdefault.jpg'} alt=""/><span className="wfp-mini-copy"><b>{title}</b><small>{video.channel||'YouTube'}</small></span><button aria-label={playing?'Pause':'Play'} onClick={e=>{e.stopPropagation();togglePlayback()}}>{playing?<Pause/>:<Play/>}</button><button aria-label="Close player" onClick={e=>{e.stopPropagation();onClose()}}><X/></button></div>}
    <div className="wfp-body" style={minimized?{display:'none'}:undefined}>
      {/* Video remains in a fixed 16:9 frame while the surrounding player changes size. */}
      <div className="wfp-main"><div className="wfp-video"><div ref={mountRef} className="wfp-youtube-mount"/>{playerError&&<div className="wfp-player-error" role="alert">{playerError}</div>}</div><div className="wfp-meta"><div className="wfp-now-title" title={title}>{title}</div><div className="wfp-now-channel">{video.channel||'YouTube'}</div><button className="wfp-save" onClick={onSave}>{isSaved?<Check/>:<Plus/>}</button></div></div>
      {/* Recommendations remain in a bounded, independently scrollable panel. */}
      <aside className={'wfp-next'+(fullscreen?' fullscreen-open':'')+(nextOpen?' mobile-open':'')}><div className="wfp-next-head"><div><small>KEEP THE MOMENT</small><h3>Up next <span>✦</span></h3></div><span>{next.length} picks</span><button className="wfp-next-close" onClick={()=>setNextOpen(false)}><ChevronDown/></button></div>{next.slice(0,5).map((v,i)=><button className="wfp-next-item" key={v.id} onClick={()=>onPlayNext(v)}><img src={v.thumbnail||'https://i.ytimg.com/vi/'+v.id+'/mqdefault.jpg'} alt=""/><span><b>{decodeTitle(v.title)}</b><small>{v.channel||'YouTube'}</small></span><Play size={14}/></button>)}</aside>
      <button className="wfp-mobile-next" onClick={()=>setNextOpen(v=>!v)}>{nextOpen?'Hide':'Up next'} · {next.length} <ChevronDown size={15}/></button>
    </div>
    {/* Resize handle is touch-safe and only shown while the full player is open. */}
    {!minimized&&!fullscreen&&!fallbackFullscreen&&<button className="wfp-resize" aria-label="Resize player" onPointerDown={startResize} onPointerMove={moveResize} onPointerUp={stopResize} onPointerCancel={stopResize}><span/></button>}
  </section>;
}
