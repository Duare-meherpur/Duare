import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { HOME_CONFIG_KEY, DEFAULT_TRACKING_MESSAGE, normalizeHomeConfig } from './HomeLayoutV2.jsx'

const CONFETTI_COLORS = ['#FF7A1A', '#102A4A', '#2E9E5B', '#F2C94C', '#E85D75']

function TrackingStyles() {
  return (
    <style>{`
      .dv27-track-anim{margin-top:16px;border:1.5px solid #F1E4CC;border-radius:20px;background:linear-gradient(#EAF4FF,#FFF8EF 72%);overflow:hidden}
      .dv27-track-anim svg{display:block;width:100%;height:auto}
      .dv27-track-text{margin:0;padding:0 14px 15px;text-align:center;font-weight:900;color:#102A4A;font-size:16px}
      .dv27-bg-move{animation:dv27-bg 3.2s linear infinite}
      .dv27-road-move{animation:dv27-road .55s linear infinite}
      .dv27-bike-bob{animation:dv27-bob .5s ease-in-out infinite alternate}
      .dv27-wheel{transform-box:fill-box;transform-origin:center;animation:dv27-spin .55s linear infinite}
      .dv27-route{stroke-dasharray:5 7;animation:dv27-dash 1s linear infinite}
      @keyframes dv27-bg{from{transform:translateX(0)}to{transform:translateX(-180px)}}
      @keyframes dv27-road{from{transform:translateX(0)}to{transform:translateX(-46px)}}
      @keyframes dv27-bob{from{transform:translateY(0)}to{transform:translateY(-2.5px)}}
      @keyframes dv27-spin{to{transform:rotate(360deg)}}
      @keyframes dv27-dash{to{stroke-dashoffset:-24}}
      .dv27-wait{margin-top:16px;border:1.5px solid #F1E4CC;border-radius:20px;background:linear-gradient(#EAF4FF,#FFF8EF 72%);padding:18px 14px 15px;text-align:center}
      .dv27-wait-icon{display:grid;place-items:center;width:76px;height:76px;margin:2px auto 12px;border-radius:50%;background:#fff;border:1.5px solid #F1E4CC;font-size:38px;animation:dv27-wait-bob 1s ease-in-out infinite alternate}
      @keyframes dv27-wait-bob{from{transform:translateY(0) scale(1)}to{transform:translateY(-6px) scale(1.04)}}
      .dv27-pack{margin-top:16px;border:1.5px solid #F1E4CC;border-radius:20px;background:#FFF8EF;padding:18px 14px 15px;text-align:center}
      .dv27-pack-box{position:relative;width:82px;height:66px;margin:8px auto 12px;background:#D99A55;border-radius:8px;animation:dv27-pack-bounce .8s ease-in-out infinite alternate}
      .dv27-pack-box:before{content:'';position:absolute;left:50%;top:0;bottom:0;width:14px;transform:translateX(-50%);background:#B97A38}
      .dv27-pack-box:after{content:'';position:absolute;left:-5px;right:-5px;top:-13px;height:18px;background:#E8B06E;border-radius:7px;transform-origin:50% 100%;animation:dv27-flap .8s ease-in-out infinite alternate}
      @keyframes dv27-pack-bounce{from{transform:translateY(0)}to{transform:translateY(-6px)}}
      @keyframes dv27-flap{from{transform:rotate(-4deg)}to{transform:rotate(4deg)}}
      .dv27-confetti{position:relative;margin-top:16px;border:1.5px solid #F1E4CC;border-radius:20px;background:#FFF8EF;padding:34px 14px 16px;text-align:center;overflow:hidden}
      .dv27-confetti i{position:absolute;top:-12px;width:8px;height:13px;border-radius:2px;animation:dv27-fall 2.4s ease-in infinite}
      @keyframes dv27-fall{0%{transform:translateY(0) rotate(0);opacity:1}85%{opacity:1}100%{transform:translateY(125px) rotate(560deg);opacity:0}}
      @media (prefers-reduced-motion:reduce){
        .dv27-bg-move,.dv27-road-move,.dv27-bike-bob,.dv27-wheel,.dv27-route,
        .dv27-pack-box,.dv27-pack-box:after,.dv27-confetti i,.dv27-wait-icon{animation:none}
      }
    `}</style>
  )
}

function BikeScene() {
  const houses = (
    <>
      <g>
        <rect x="8" y="66" width="34" height="30" rx="3" fill="#FFE1B8" />
        <path d="M4 68 L25 50 L46 68 Z" fill="#E85D75" />
        <rect x="20" y="80" width="10" height="16" fill="#102A4A" />
      </g>
      <g>
        <rect x="66" y="88" width="7" height="18" fill="#8A5A33" />
        <circle cx="69" cy="76" r="17" fill="#2E9E5B" />
        <circle cx="57" cy="84" r="11" fill="#37B76A" />
        <circle cx="82" cy="84" r="11" fill="#37B76A" />
      </g>
      <g>
        <rect x="108" y="72" width="30" height="24" rx="3" fill="#DDEBFF" />
        <path d="M104 74 L123 58 L142 74 Z" fill="#102A4A" />
        <rect x="118" y="83" width="9" height="13" fill="#FF7A1A" />
      </g>
      <g>
        <rect x="156" y="90" width="6" height="16" fill="#8A5A33" />
        <circle cx="159" cy="80" r="14" fill="#2E9E5B" />
      </g>
    </>
  )
  return (
    <svg viewBox="0 0 360 158" role="img" aria-label="ডেলিভারি বাইক রাস্তায় যাচ্ছে">
      <path className="dv27-route" d="M34 34 C120 8 240 8 326 34" fill="none" stroke="#FF7A1A" strokeWidth="3" strokeLinecap="round" />
      <text x="18" y="42" fontSize="25">🏪</text>
      <text x="318" y="42" fontSize="25">🏠</text>
      <g className="dv27-bg-move">
        {houses}
        <g transform="translate(180 0)">{houses}</g>
        <g transform="translate(360 0)">{houses}</g>
      </g>
      <rect x="0" y="106" width="360" height="52" fill="#334155" />
      <g className="dv27-road-move" fill="#FFF3C4">
        {[0, 46, 92, 138, 184, 230, 276, 322, 368, 414].map((x) => (
          <rect key={x} x={x} y="130" width="27" height="5" rx="2.5" />
        ))}
      </g>
      <g className="dv27-bike-bob">
        <rect x="132" y="76" width="34" height="30" rx="5" fill="#D99A55" stroke="#B97A38" strokeWidth="2" />
        <path d="M149 76 V106 M132 91 H166" stroke="#B97A38" strokeWidth="3" />
        <path d="M158 112 L184 88 L205 112 L228 86" fill="none" stroke="#102A4A" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M184 88 L196 112 M205 112 L214 92" fill="none" stroke="#FF7A1A" strokeWidth="6" strokeLinecap="round" />
        <circle cx="196" cy="58" r="11" fill="#F2C49B" />
        <path d="M184 56 a12 12 0 0 1 24 0 Z" fill="#FF7A1A" />
        <path d="M196 69 L190 90 L205 104 M196 74 L220 84" fill="none" stroke="#102A4A" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
        <g className="dv27-wheel">
          <circle cx="158" cy="118" r="17" fill="none" stroke="#111827" strokeWidth="6" />
          <path d="M158 104 V132 M144 118 H172 M148 108 L168 128 M168 108 L148 128" stroke="#CBD5E1" strokeWidth="3" />
        </g>
        <g className="dv27-wheel">
          <circle cx="232" cy="118" r="17" fill="none" stroke="#111827" strokeWidth="6" />
          <path d="M232 104 V132 M218 118 H246 M222 108 L242 128 M242 108 L222 128" stroke="#CBD5E1" strokeWidth="3" />
        </g>
      </g>
    </svg>
  )
}

export default function TrackingAnimation({ status }) {
  const [message, setMessage] = useState(DEFAULT_TRACKING_MESSAGE)

  useEffect(() => {
    if (status !== 'out_for_delivery') return undefined
    let alive = true
    const load = async () => {
      try {
        const { data, error } = await supabase
          .from('app_settings')
          .select('value')
          .eq('key', HOME_CONFIG_KEY)
          .maybeSingle()
        if (alive && !error && data) {
          setMessage(normalizeHomeConfig(data.value).trackingMessage)
        }
      } catch { /* আগের লেখাই থাকবে */ }
    }
    load()
    const timer = window.setInterval(() => { if (!document.hidden) load() }, 15000)
    return () => { alive = false; window.clearInterval(timer) }
  }, [status])

  if (status === 'packing') {
    return (
      <>
        <TrackingStyles />
        <div className="dv27-pack" aria-label="প্যাকিং হচ্ছে">
          <div className="dv27-pack-box" aria-hidden />
          <p className="dv27-track-text" style={{ padding: 0 }}>প্যাকিং হচ্ছে, একটু অপেক্ষা করুন 📦</p>
        </div>
      </>
    )
  }

  if (status === 'delivered') {
    return (
      <>
        <TrackingStyles />
        <div className="dv27-confetti" aria-label="পৌঁছে গেছে">
          {Array.from({ length: 26 }, (_, i) => (
            <i
              key={i}
              style={{
                left: (3 + (i * 37) % 94) + '%',
                background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                animationDelay: ((i % 9) * 0.22) + 's',
              }}
              aria-hidden
            />
          ))}
          <div style={{ fontSize: 38 }} aria-hidden>🎉</div>
          <p className="dv27-track-text" style={{ padding: '6px 0 0' }}>পৌঁছে গেছে! ধন্যবাদ ❤️</p>
        </div>
      </>
    )
  }

  if (status === 'new' || status === 'confirmed') {
    return (
      <>
        <TrackingStyles />
        <div className="dv27-wait" aria-label={status === 'new' ? 'অর্ডার পাওয়া গেছে' : 'কনফার্ম হয়েছে'}>
          <div className="dv27-wait-icon" aria-hidden>{status === 'new' ? '🧾' : '✅'}</div>
          <p className="dv27-track-text" style={{ padding: 0 }}>
            {status === 'new' ? 'অর্ডার পেয়েছি, একটু অপেক্ষা করুন' : 'কনফার্ম হয়েছে, প্যাকিং শুরু হচ্ছে'}
          </p>
        </div>
      </>
    )
  }

  if (status !== 'out_for_delivery') return null

  return (
    <>
      <TrackingStyles />
      <div className="dv27-track-anim">
        <BikeScene />
        <p className="dv27-track-text">{message}</p>
      </div>
    </>
  )
}
