import {useEffect,useState} from 'react';

/**
 * One playback signal for the whole VYRA shell.
 * Native audio/video elements are discovered dynamically; the YouTube iframe
 * reports through the existing vyra:player-state bridge.
 */
export default function useGlobalPlayback(){
  const [isPlaying,setIsPlaying]=useState(false);

  useEffect(()=>{
    const media=new Set();
    let externalPlaying=false;
    let frame=0;
    let disposed=false;

    const publish=()=>{
      if(disposed)return;
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>{
        if(!disposed)setIsPlaying(externalPlaying||[...media].some(el=>!el.paused&&!el.ended&&el.readyState>=2));
      });
    };
    const markActive=el=>{if(!el.paused&&!el.ended&&el.readyState>=2)media.add(el);publish()};
    const markInactive=el=>{media.delete(el);publish()};
    const events={
      playing:e=>markActive(e.currentTarget),
      canplay:e=>markActive(e.currentTarget),
      pause:e=>markInactive(e.currentTarget),
      ended:e=>markInactive(e.currentTarget),
      waiting:e=>markInactive(e.currentTarget),
      stalled:e=>markInactive(e.currentTarget),
      abort:e=>markInactive(e.currentTarget),
      emptied:e=>markInactive(e.currentTarget),
      error:e=>markInactive(e.currentTarget)
    };
    const attach=el=>{
      if(media.has(el)||el.__vyraPlaybackBound)return;
      Object.entries(events).forEach(([name,handler])=>el.addEventListener(name,handler));
      Object.defineProperty(el,'__vyraPlaybackBound',{value:true,configurable:true});
      if(!el.paused&&!el.ended&&el.readyState>=2)media.add(el);
    };
    const detach=el=>{
      Object.entries(events).forEach(([name,handler])=>el.removeEventListener(name,handler));
      try{delete el.__vyraPlaybackBound}catch{}
      media.delete(el);
    };
    const scan=node=>{
      if(node?.nodeType!==1&&node!==document)return;
      if(node.matches?.('audio,video'))attach(node);
      node.querySelectorAll?.('audio,video').forEach(attach);
    };
    scan(document);
    const observer=new MutationObserver(records=>{
      records.forEach(record=>{
        record.addedNodes.forEach(scan);
        record.removedNodes.forEach(node=>{
          if(node.nodeType!==1)return;
          if(node.matches?.('audio,video'))detach(node);
          node.querySelectorAll?.('audio,video').forEach(detach);
        });
      });
      publish();
    });
    observer.observe(document.documentElement,{childList:true,subtree:true});

    const onPlayerState=e=>{
      const action=e.detail?.action;
      if(action==='play')externalPlaying=true;
      else if(['pause','ended','buffering','error','stop','stopped'].includes(action))externalPlaying=false;
      publish();
    };
    window.addEventListener('vyra:player-state',onPlayerState);
    document.addEventListener('visibilitychange',publish);
    publish();

    return()=>{
      disposed=true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('vyra:player-state',onPlayerState);
      document.removeEventListener('visibilitychange',publish);
      document.querySelectorAll('audio,video').forEach(detach);
      media.clear();
    };
  },[]);

  return isPlaying;
}
