import React, { useEffect } from 'react';

const client = import.meta.env.VITE_ADSENSE_CLIENT_ID || 'ca-pub-3774761385272683';
const slot = import.meta.env.VITE_ADSENSE_SLOT_ID;

export default function AdSenseBanner() {
  useEffect(() => {
    if (!slot || !/^ca-pub-\d+$/.test(client)) return;
    const existingScript = document.querySelector('script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]');
    if (!existingScript) {
      const script = document.createElement('script');
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`;
      document.head.appendChild(script);
    }
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch { /* Ad blocker or unavailable ad inventory. */ }
  }, []);

  if (!slot || !/^ca-pub-\d+$/.test(client)) return null;
  return <aside className="vyra-ad-wrap" aria-label="Advertisement">
    <span className="vyra-ad-label">ADVERTISEMENT</span>
    <ins className="adsbygoogle vyra-ad-unit" style={{ display: 'block' }}
      data-ad-client={client} data-ad-slot={slot}
      data-ad-format="auto" data-full-width-responsive="true" />
  </aside>;
}
