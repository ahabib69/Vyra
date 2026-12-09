import React, { useEffect, useMemo, useRef, useState } from 'react';
import AdSenseBanner from './components/AdSenseBanner.jsx';
import { Search, Play, Plus, Check, X, ArrowUpRight, Sparkles, Film, Music2, Compass, Bookmark, Menu, ExternalLink, LoaderCircle, Minus, Maximize2, SkipForward } from 'lucide-react';

const categories = ['For you', 'Music', 'Gaming', 'Movies', 'Live', 'Podcasts', 'Learning'];
const queries = { 'For you': 'trending music videos', Music: 'new music videos', Gaming: 'gaming highlights', Movies: 'movie trailers', Live: 'live music performances', Podcasts: 'video podcasts', Learning: 'creative learning videos' };
function readWatchlist() {
  try {
    const value = JSON.parse(window.localStorage.getItem('vyra-watchlist') || '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

const fallback = [
  { id:'jfKfPfyJRdk', title:'lofi hip hop radio 📚 - beats to relax / study to', channel:'Lofi Girl', thumbnail:'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg' },
  { id:'5qap5aO4i9A', title:'lofi hip hop radio — beats to relax / study to', channel:'Lofi Girl', thumbnail:'https://i.ytimg.com/vi/5qap5aO4i9A/hqdefault.jpg' },
  { id:'DWcJFNfaw9c', title:'Interstellar Main Theme', channel:'Hans Zimmer', thumbnail:'https://i.ytimg.com/vi/DWcJFNfaw9c/hqdefault.jpg' },
  { id:'kJQP7kiw5Fk', title:'Luis Fonsi - Despacito ft. Daddy Yankee', channel:'Luis Fonsi', thumbnail:'https://i.ytimg.com/vi/kJQP7kiw5Fk/hqdefault.jpg' },
  { id:'fLexgOxsZu0', title:'The Weeknd - Blinding Lights', channel:'The Weeknd', thumbnail:'https://i.ytimg.com/vi/fLexgOxsZu0/hqdefault.jpg' },
  { id:'hT_nvWreIhg', title:'OneRepublic - Counting Stars', channel:'OneRepublic', thumbnail:'https://i.ytimg.com/vi/hT_nvWreIhg/hqdefault.jpg' }
];

export default function App() {
  const [items,setItems]=useState(fallback), [query,setQuery]=useState(''), [active,setActive]=useState('For you');
  const [loading,setLoading]=useState(false), [error,setError]=useState(''), [selected,setSelected]=useState(null);
  const [saved,setSaved]=useState(readWatchlist);
  const [mobileOpen,setMobileOpen]=useState(false), [apiReady,setApiReady]=useState(false), [playerMinimized,setPlayerMinimized]=useState(false);
  const [playerPosition,setPlayerPosition]=useState(null), [playerDragging,setPlayerDragging]=useState(false);
  const dragRef=useRef(null);
  function startPlayerDrag(event){
    if(event.button!==0 || event.target.closest('button')) return;
    const rect=event.currentTarget.parentElement.getBoundingClientRect();
    dragRef.current={pointerX:event.clientX,pointerY:event.clientY,left:rect.left,top:rect.top};
    setPlayerDragging(true);
    event.preventDefault();
  }
  useEffect(()=>{
    function move(event){if(!dragRef.current)return;const d=dragRef.current;const width=document.querySelector('.watch-float')?.offsetWidth||600;const height=document.querySelector('.watch-float')?.offsetHeight||300;setPlayerPosition({left:Math.max(8,Math.min(window.innerWidth-width-8,d.left+event.clientX-d.pointerX)),top:Math.max(8,Math.min(window.innerHeight-height-8,d.top+event.clientY-d.pointerY))});}
    function stop(){if(dragRef.current){dragRef.current=null;setPlayerDragging(false);}}
    window.addEventListener('pointermove',move);window.addEventListener('pointerup',stop);
    return()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',stop);};
  },[]);
  useEffect(()=>{try { window.localStorage.setItem('vyra-watchlist',JSON.stringify(saved)); } catch { /* Watchlist remains available for this session. */ }},[saved]);
  async function search(term=query, cat=active) {
    setLoading(true); setError('');
    try {
      const params=new URLSearchParams({q:term.trim()||queries[cat]||'trending videos'});
      const response=await fetch('/api/search?'+params);
      const data=await response.json();
      if(!response.ok) throw new Error(data.error||'Search unavailable');
      setItems(data.videos); setApiReady(true);
    } catch(e) { setError(e.message); if(!apiReady && !term.trim()) setItems(fallback); }
    finally {setLoading(false);}
  }
  function chooseCategory(cat){setActive(cat);setMobileOpen(false);search('',cat);}
  function toggleSave(video){setSaved(old=>old.some(v=>v.id===video.id)?old.filter(v=>v.id!==video.id):[video,...old]);}
  const hero=items[0]||fallback[0];
  const shown=useMemo(()=>items,[items]);
  const recommendations=useMemo(()=>items.filter(v=>v.id!==selected?.id).slice(0,5),[items,selected]);
  function playNext(video){setSelected(video);setPlayerMinimized(false);}
  return <div className="app-shell">
    <aside className={mobileOpen?'sidebar open':'sidebar'}>
      <a className="brand" href="#"><span className="brand-mark">V</span><span>VYRA<small>WATCH BEYOND</small></span></a>
      <div className="side-label">DISCOVER</div>
      {categories.map((c,i)=><button key={c} className={'nav-item '+(active===c?'active':'')} onClick={()=>chooseCategory(c)}>{i===0?<Compass/>:i===1?<Music2/>:<Film/>}{c}</button>)}
      <div className="side-label saved-label">YOUR SPACE</div>
      <button className="nav-item" onClick={()=>{setItems(saved);setActive('Watchlist');setMobileOpen(false);}}><Bookmark/>Watchlist <span className="count">{saved.length}</span></button>
      <div className="sidebar-bottom"><div className="upgrade-card"><Sparkles/><b>Your next rabbit hole awaits.</b><p>Find something worth staying up for.</p><button onClick={()=>search('cinematic short films','For you')}>Explore now <ArrowUpRight size={15}/></button></div><a className="asol" href="https://asad-solvency-ai.vercel.app" target="_blank" rel="noreferrer">ASAD SOLVENCY AI <ExternalLink size={13}/></a></div>
    </aside>
    <main className="main">
      <header className="topbar"><button className="mobile-menu" onClick={()=>setMobileOpen(!mobileOpen)}><Menu/></button><div className="crumb">Discover <span>/</span> <b>{active}</b></div><form className="search" onSubmit={e=>{e.preventDefault();search(query);}}><Search/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search videos, creators, moods..."/><kbd>ENTER</kbd></form><div className="avatar">V</div></header>
      <AdSenseBanner />
      <section className="welcome"><div><div className="eyebrow"><span className="pulse"/> YOUR PERSONAL WATCH UNIVERSE</div><h1>Watch beyond.<br/><em>Feel everything.</em></h1><p>A universe of stories, sounds and moments. Find your next obsession.</p></div><div className="welcome-orb"><div className="orb-core">V</div></div></section>
      <section className="hero-card"><img src={hero.thumbnail||fallback[0].thumbnail} alt="Featured video"/><div className="hero-shade"/><div className="hero-content"><span className="feature-tag"><Sparkles size={13}/> FEATURED DISCOVERY</span><h2>{hero.title}</h2><p>{hero.channel}</p><button className="primary-btn" onClick={()=>setSelected(hero)}><Play size={17} fill="currentColor"/> Watch now</button></div></section>
      <div className="section-head"><div><div className="eyebrow">CURATED FOR YOUR MOMENT</div><h2>Explore the <em>unknown.</em></h2></div><span className="result-count">{shown.length} discoveries</span></div>
      {error&&<div className="notice">{error} <button onClick={()=>search()}>Retry</button></div>}
      <div className="video-grid">{loading?<div className="loading"><LoaderCircle className="spin"/> Finding your next watch...</div>:shown.map((v,i)=><article className="video-card" key={v.id}><button className="thumb" onClick={()=>setSelected(v)}><img src={v.thumbnail} alt="" loading="lazy"/><span className="play-overlay"><Play fill="currentColor"/></span><span className="index">0{i+1}</span></button><div className="video-meta"><div><h3 onClick={()=>setSelected(v)}>{v.title}</h3><p>{v.channel}</p></div><button className="save-btn" title="Save to watchlist" onClick={()=>toggleSave(v)}>{saved.some(x=>x.id===v.id)?<Check/>:<Plus/>}</button></div></article>)}</div>
      {!loading&&shown.length===0&&!error&&<div className="empty">Nothing here yet. Try another search.</div>}
      <footer>VYRA <span>•</span> Watch Beyond. Feel Everything. <span className="footer-right">Discover responsibly · Videos hosted by YouTube</span></footer>
    </main>
    {selected&&<section className={'watch-float '+(playerMinimized?'is-minimized ':'')+(playerDragging?'is-dragging':'')} style={playerPosition?{left:playerPosition.left,top:playerPosition.top,right:'auto',bottom:'auto'}:undefined} aria-label="VYRA floating video player">
      <div className="watch-float-top" onPointerDown={startPlayerDrag} title="Drag to move · Resize from the bottom-right corner"><div className="watch-live-dot"/> <span>NOW PLAYING</span><b>{selected.channel}</b><div className="watch-actions"><button title={playerMinimized?'Expand player':'Minimize player'} onClick={()=>setPlayerMinimized(v=>!v)}>{playerMinimized?<Maximize2 size={15}/>:<Minus size={15}/>}</button><button title="Close player" onClick={()=>setSelected(null)}><X size={16}/></button></div></div>
      {!playerMinimized&&<div className="watch-float-body">
        <div className="watch-screen"><iframe src={'https://www.youtube-nocookie.com/embed/'+selected.id+'?autoplay=1&rel=0'} title={selected.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen/><div className="watch-screen-meta"><div><h2>{selected.title}</h2><p>{selected.channel}</p></div><button className="watch-save" title="Save to watchlist" onClick={()=>toggleSave(selected)}>{saved.some(x=>x.id===selected.id)?<Check size={16}/>:<Plus size={16}/>}</button></div></div>
        <aside className="watch-next"><div className="watch-next-heading"><div><small>KEEP THE MOMENT</small><h3>Up next <span>✦</span></h3></div><span>{recommendations.length} picks</span></div>
          {recommendations.map((video,index)=><button className="watch-recommendation" key={video.id} onClick={()=>playNext(video)}><span className="watch-rec-thumb"><img src={video.thumbnail} alt=""/><i>{index+1}</i></span><span className="watch-rec-copy"><b>{video.title}</b><small>{video.channel}</small></span><Play size={13} className="watch-rec-play"/></button>)}
          {recommendations.length===0&&<p className="watch-empty">More discoveries are on the way.</p>}
          <button className="watch-next-search" onClick={()=>{setSelected(null);document.querySelector('.search input')?.focus();}}>Discover something else <ArrowUpRight size={13}/></button>
        </aside>
      </div>}
    </section>}
  </div>;
}