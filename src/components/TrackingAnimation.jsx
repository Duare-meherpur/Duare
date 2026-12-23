import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { HOME_CONFIG_KEY, DEFAULT_TRACKING_MESSAGE, normalizeHomeConfig } from './HomeLayoutV2.jsx'

const CONFETTI_COLORS = ['#FF7A1A', '#102A4A', '#2E9E5B', '#F2C94C', '#E85D75']

function TrackingStyles() {
  return (
    <style>{`
      .dv28-track{margin-top:16px;border:1.5px solid #F1E4CC;border-radius:20px;background:linear-gradient(#EAF4FF,#FFF8EF 78%);overflow:hidden}
      .dv28-track svg{display:block;width:100%;height:auto}
      .dv28-track-text{margin:0;padding:14px 14px 16px;text-align:center;font-weight:900;color:#102A4A;font-size:16px;line-height:1.45}
      .dv28-cloud{animation:dv28-cloud 7s ease-in-out infinite alternate}
      .dv28-bg-move{animation:dv28-bg 3.4s linear infinite}
      .dv28-road-move{animation:dv28-road .5s linear infinite}
      .dv28-bike-bob{animation:dv28-bob .45s ease-in-out infinite alternate}
      .dv28-wheel{transform-box:fill-box;transform-origin:center;animation:dv28-spin .5s linear infinite}
      .dv28-route{stroke-dasharray:2 8;animation:dv28-dash 1s linear infinite}
      .dv28-bob{animation:dv28-bob 1s ease-in-out infinite alternate}
      .dv28-paper{transform-box:fill-box;transform-origin:50% 0;animation:dv28-sway 1.6s ease-in-out infinite alternate}
      .dv28-stamp{transform-box:fill-box;transform-origin:center;animation:dv28-stamp 1.8s ease-in-out infinite}
      .dv28-check{stroke-dasharray:60;stroke-dashoffset:60;animation:dv28-check 2.2s ease-in-out infinite}
      .dv28-flap-l{transform-box:fill-box;transform-origin:100% 100%;animation:dv28-flapl 1s ease-in-out infinite alternate}
      .dv28-flap-r{transform-box:fill-box;transform-origin:0 100%;animation:dv28-flapr 1s ease-in-out infinite alternate}
      .dv28-drop{animation:dv28-drop 1.8s ease-in infinite}
      .dv28-drop2{animation:dv28-drop 1.8s ease-in .6s infinite}
      .dv28-drop3{animation:dv28-drop 1.8s ease-in 1.2s infinite}
      .dv28-pop{transform-box:fill-box;transform-origin:center;animation:dv28-pop 1.8s ease-in-out infinite}
      .dv28-steps{display:flex;align-items:flex-start;padding:2px 18px 14px}
      .dv28-step{flex:1;text-align:center;position:relative}
      .dv28-step::before{content:"";position:absolute;top:11px;left:-50%;width:100%;height:3px;border-radius:3px;background:#E8D9BE}
      .dv28-step:first-child::before{display:none}
      .dv28-step.done::before{background:#2E9E5B}
      .dv28-step-dot{position:relative;z-index:1;width:22px;height:22px;margin:0 auto;border-radius:50%;background:#fff;border:3px solid #E8D9BE;color:#fff;font-size:12px;font-weight:900;line-height:16px;transition:all .4s ease}
      .dv28-step.done .dv28-step-dot{background:#2E9E5B;border-color:#2E9E5B}
      .dv28-step.now .dv28-step-dot{background:#FF7A1A;border-color:#FF7A1A;box-shadow:0 0 0 5px rgba(255,122,26,.22);animation:dv28-pulse 1.4s ease-in-out infinite}
      .dv28-step-label{display:block;margin-top:5px;font-size:11px;font-weight:800;color:#8A97A8}
      .dv28-step.now .dv28-step-label{color:#D95500}
      .dv28-step.done .dv28-step-label{color:#137333}
      @keyframes dv28-pulse{0%,100%{box-shadow:0 0 0 3px rgba(255,122,26,.25)}50%{box-shadow:0 0 0 7px rgba(255,122,26,.12)}}
      .dv28-confetti{position:relative}
      .dv28-confetti i{position:absolute;top:-12px;width:8px;height:13px;border-radius:2px;animation:dv28-fall 2.6s ease-in infinite;z-index:2}
      @keyframes dv28-cloud{from{transform:translateX(0)}to{transform:translateX(14px)}}
      @keyframes dv28-bg{from{transform:translateX(0)}to{transform:translateX(-180px)}}
      @keyframes dv28-road{from{transform:translateX(0)}to{transform:translateX(-46px)}}
      @keyframes dv28-bob{from{transform:translateY(0)}to{transform:translateY(-3px)}}
      @keyframes dv28-spin{to{transform:rotate(360deg)}}
      @keyframes dv28-dash{to{stroke-dashoffset:-20}}
      @keyframes dv28-sway{from{transform:rotate(-2deg)}to{transform:rotate(2deg)}}
      @keyframes dv28-stamp{0%,55%{transform:scale(1.6);opacity:0}70%,100%{transform:scale(1);opacity:1}}
      @keyframes dv28-check{0%{stroke-dashoffset:60}45%,100%{stroke-dashoffset:0}}
      @keyframes dv28-flapl{from{transform:rotate(0)}to{transform:rotate(-16deg)}}
      @keyframes dv28-flapr{from{transform:rotate(0)}to{transform:rotate(16deg)}}
      @keyframes dv28-drop{0%{transform:translateY(-34px);opacity:0}25%{opacity:1}70%{transform:translateY(6px);opacity:1}100%{transform:translateY(12px);opacity:0}}
      @keyframes dv28-pop{0%,60%{transform:scale(.6);opacity:0}80%,100%{transform:scale(1);opacity:1}}
      @keyframes dv28-fall{0%{transform:translateY(0) rotate(0);opacity:1}85%{opacity:1}100%{transform:translateY(190px) rotate(560deg);opacity:0}}
      @media (prefers-reduced-motion:reduce){
        .dv28-cloud,.dv28-bg-move,.dv28-road-move,.dv28-bike-bob,.dv28-wheel,.dv28-route,
        .dv28-bob,.dv28-paper,.dv28-stamp,.dv28-check,.dv28-flap-l,.dv28-flap-r,
        .dv28-drop,.dv28-drop2,.dv28-drop3,.dv28-pop,.dv28-confetti i,.dv28-step.now .dv28-step-dot{animation:none}
        .dv28-check{stroke-dashoffset:0}
      }
    `}</style>
  )
}

function Sky() {
  return (
    <>
      <circle cx="322" cy="30" r="17" fill="#F2C94C" />
      <g className="dv28-cloud" fill="#FFFFFF" opacity="0.95">
        <ellipse cx="52" cy="30" rx="26" ry="12" />
        <ellipse cx="72" cy="24" rx="18" ry="11" />
      </g>
      <g className="dv28-cloud" fill="#FFFFFF" opacity="0.8">
        <ellipse cx="238" cy="22" rx="20" ry="9" />
        <ellipse cx="254" cy="17" rx="13" ry="8" />
      </g>
    </>
  )
}

function NewScene() {
  return (
    <svg viewBox="0 0 360 170" role="img" aria-label="দোকানে অর্ডার পাওয়া গেছে">
      <Sky />
      <rect x="0" y="140" width="360" height="30" fill="#F1E4CC" />
      <g>
        <rect x="96" y="62" width="168" height="80" rx="6" fill="#FFFFFF" stroke="#E8D9BE" strokeWidth="2" />
        <path d="M88 64 L104 38 H256 L272 64 Z" fill="#FF7A1A" />
        <path d="M118 38 L126 64 M150 38 L154 64 M182 38 L182 64 M214 38 L210 64 M244 38 L236 64" stroke="#FFFFFF" strokeWidth="7" />
        <rect x="112" y="112" width="136" height="30" rx="4" fill="#102A4A" />
        <rect x="112" y="104" width="136" height="10" rx="4" fill="#B97A38" />
      </g>
      <g className="dv28-paper">
        <rect x="152" y="66" width="56" height="48" rx="5" fill="#FFF8EF" stroke="#E8D9BE" strokeWidth="2" />
        <path d="M162 80 H198 M162 90 H198 M162 100 H186" stroke="#CBD5E1" strokeWidth="4" strokeLinecap="round" />
        <circle cx="180" cy="66" r="6" fill="#FF7A1A" />
      </g>
      <g className="dv28-stamp">
        <circle cx="226" cy="98" r="17" fill="#2E9E5B" stroke="#FFFFFF" strokeWidth="3" />
        <path d="M217 98 L224 105 L236 91" fill="none" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <g className="dv28-bob">
        <path d="M126 104 a10 10 0 0 1 20 0 Z" fill="#F2C94C" stroke="#D9A62E" strokeWidth="2" />
        <circle cx="136" cy="92" r="4" fill="#102A4A" />
      </g>
    </svg>
  )
}

function ConfirmedScene() {
  return (
    <svg viewBox="0 0 360 170" role="img" aria-label="অর্ডার কনফার্ম হয়েছে">
      <Sky />
      <rect x="0" y="140" width="360" height="30" fill="#F1E4CC" />
      <g className="dv28-bob">
        <rect x="128" y="34" width="104" height="112" rx="10" fill="#FFFFFF" stroke="#E8D9BE" strokeWidth="2" />
        <rect x="158" y="26" width="44" height="18" rx="8" fill="#102A4A" />
        <circle cx="180" cy="35" r="5" fill="#FFF8EF" />
        <path d="M146 66 H214 M146 84 H214 M146 102 H196" stroke="#CBD5E1" strokeWidth="5" strokeLinecap="round" />
        <circle cx="180" cy="122" r="17" fill="#E7F6EC" />
        <path className="dv28-check" d="M168 122 L177 131 L194 112" fill="none" stroke="#2E9E5B" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <g>
        <path d="M252 96 L292 96 L286 144 L258 144 Z" fill="#FF7A1A" />
        <path d="M262 96 a10 12 0 0 1 20 0" fill="none" stroke="#102A4A" strokeWidth="4" />
        <circle cx="272" cy="118" r="10" fill="#FFFFFF" opacity="0.9" />
        <path d="M266 118 L270 122 L279 113" fill="none" stroke="#FF7A1A" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <g>
        <rect x="66" y="108" width="44" height="36" rx="5" fill="#D99A55" />
        <path d="M88 108 V144 M66 126 H110" stroke="#B97A38" strokeWidth="4" />
      </g>
    </svg>
  )
}

function PackingScene() {
  return (
    <svg viewBox="0 0 360 170" role="img" aria-label="প্যাকিং হচ্ছে">
      <Sky />
      <rect x="0" y="142" width="360" height="28" fill="#F1E4CC" />
      <g className="dv28-drop">
        <rect x="146" y="52" width="18" height="34" rx="5" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2" />
        <rect x="150" y="44" width="10" height="10" rx="2" fill="#2563EB" />
        <rect x="146" y="66" width="18" height="10" fill="#DBEAFE" />
      </g>
      <g className="dv28-drop2">
        <ellipse cx="188" cy="66" rx="20" ry="13" fill="#E8B06E" />
        <path d="M176 60 l6 6 M188 57 l6 6 M200 60 l6 6" stroke="#B97A38" strokeWidth="3" strokeLinecap="round" />
      </g>
      <g className="dv28-drop3">
        <ellipse cx="220" cy="64" rx="11" ry="14" fill="#FFFFFF" stroke="#E8D9BE" strokeWidth="2" />
      </g>
      <g>
        <path className="dv28-flap-l" d="M118 92 L176 92 L160 72 L104 78 Z" fill="#E8B06E" stroke="#B97A38" strokeWidth="2" />
        <path className="dv28-flap-r" d="M242 92 L184 92 L200 72 L256 78 Z" fill="#E8B06E" stroke="#B97A38" strokeWidth="2" />
        <rect x="118" y="92" width="124" height="54" rx="6" fill="#D99A55" />
        <path d="M180 92 V146" stroke="#B97A38" strokeWidth="12" />
        <path d="M118 112 H242" stroke="#B97A38" strokeWidth="3" opacity="0.55" />
        <rect x="196" y="118" width="34" height="18" rx="3" fill="#FFF8EF" />
        <path d="M202 125 H224 M202 131 H218" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
      </g>
      <circle cx="92" cy="128" r="15" fill="#2E9E5B" />
      <path d="M85 128 L90 133 L100 121" fill="none" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function Street() {
  return (
    <>
      <g>
        <rect x="10" y="82" width="36" height="50" rx="3" fill="#FFE1B8" />
        <path d="M5 84 L28 64 L51 84 Z" fill="#E85D75" />
        <rect x="22" y="106" width="12" height="26" fill="#102A4A" />
        <rect x="14" y="90" width="9" height="9" fill="#FFFFFF" />
      </g>
      <g>
        <rect x="66" y="104" width="7" height="28" fill="#8A5A33" />
        <circle cx="70" cy="90" r="19" fill="#2E9E5B" />
        <circle cx="56" cy="100" r="12" fill="#37B76A" />
        <circle cx="84" cy="100" r="12" fill="#37B76A" />
      </g>
      <g>
        <rect x="104" y="88" width="34" height="44" rx="3" fill="#DDEBFF" />
        <path d="M99 90 L121 72 L143 90 Z" fill="#102A4A" />
        <rect x="115" y="108" width="11" height="24" fill="#FF7A1A" />
        <rect x="108" y="96" width="8" height="8" fill="#FFFFFF" />
        <rect x="126" y="96" width="8" height="8" fill="#FFFFFF" />
      </g>
      <g>
        <rect x="156" y="108" width="6" height="24" fill="#8A5A33" />
        <circle cx="159" cy="96" r="15" fill="#2E9E5B" />
        <circle cx="148" cy="104" r="10" fill="#37B76A" />
      </g>
    </>
  )
}

function BikeScene() {
  return (
    <svg viewBox="0 0 360 170" role="img" aria-label="ডেলিভারি বাইক রাস্তায় যাচ্ছে">
      <Sky />
      <path className="dv28-route" d="M44 36 C130 12 230 12 316 36" fill="none" stroke="#FF7A1A" strokeWidth="3.5" strokeLinecap="round" />
      <g>
        <rect x="20" y="34" width="26" height="22" rx="3" fill="#FFFFFF" stroke="#E8D9BE" strokeWidth="2" />
        <path d="M17 36 L23 26 H43 L49 36 Z" fill="#FF7A1A" />
        <rect x="29" y="44" width="8" height="12" fill="#102A4A" />
      </g>
      <g>
        <rect x="316" y="36" width="26" height="21" rx="3" fill="#FFE1B8" />
        <path d="M312 38 L329 24 L346 38 Z" fill="#102A4A" />
        <rect x="325" y="45" width="8" height="12" fill="#FF7A1A" />
      </g>
      <g className="dv28-bg-move">
        <Street />
        <g transform="translate(180 0)"><Street /></g>
        <g transform="translate(360 0)"><Street /></g>
      </g>
      <rect x="0" y="132" width="360" height="38" fill="#334155" />
      <rect x="0" y="132" width="360" height="5" fill="#94A3B8" />
      <g className="dv28-road-move" fill="#FFF3C4">
        {[0, 46, 92, 138, 184, 230, 276, 322, 368, 414].map((x) => (
          <rect key={x} x={x} y="150" width="27" height="5" rx="2.5" />
        ))}
      </g>
      <g className="dv28-bike-bob">
        <path d="M96 104 H122 M92 118 H118" stroke="#CBD5E1" strokeWidth="4" strokeLinecap="round" />
        <g className="dv28-wheel">
          <circle cx="150" cy="128" r="20" fill="none" stroke="#111827" strokeWidth="6" />
          <path d="M150 110 V146 M132 128 H168 M137 115 L163 141 M163 115 L137 141" stroke="#CBD5E1" strokeWidth="3" />
        </g>
        <g className="dv28-wheel">
          <circle cx="238" cy="128" r="20" fill="none" stroke="#111827" strokeWidth="6" />
          <path d="M238 110 V146 M220 128 H256 M225 115 L251 141 M251 115 L225 141" stroke="#CBD5E1" strokeWidth="3" />
        </g>
        <path d="M150 128 L178 92 L224 94 L190 126 Z M178 92 L190 126 M224 94 L238 128 M150 128 L190 126" fill="none" stroke="#FF7A1A" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M166 90 H188" stroke="#102A4A" strokeWidth="7" strokeLinecap="round" />
        <path d="M224 94 L216 82 M208 82 H224" fill="none" stroke="#102A4A" strokeWidth="5" strokeLinecap="round" />
        <circle cx="190" cy="126" r="9" fill="none" stroke="#102A4A" strokeWidth="4" />
        <path d="M118 100 H168 M126 100 L150 128 M160 100 L150 128" fill="none" stroke="#102A4A" strokeWidth="4" strokeLinecap="round" />
        <g>
          <rect x="114" y="60" width="54" height="40" rx="5" fill="#D99A55" stroke="#B97A38" strokeWidth="2" />
          <path d="M141 60 V100 M114 80 H168" stroke="#B97A38" strokeWidth="4" />
          <path d="M126 60 V102 M156 60 V102" stroke="#102A4A" strokeWidth="3" opacity="0.75" />
        </g>
        <path d="M184 78 L206 54" stroke="#102A4A" strokeWidth="13" strokeLinecap="round" />
        <path d="M202 58 L218 84" fill="none" stroke="#F2C49B" strokeWidth="7" strokeLinecap="round" />
        <path d="M184 78 L204 102 L192 124" fill="none" stroke="#243447" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M184 78 L172 104 L196 118" fill="none" stroke="#243447" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" opacity="0.75" />
        <circle cx="214" cy="42" r="12" fill="#F2C49B" />
        <path d="M201 42 a13 13 0 0 1 26 0 Z" fill="#FF7A1A" />
        <path d="M200 44 H228" stroke="#102A4A" strokeWidth="4" strokeLinecap="round" />
      </g>
    </svg>
  )
}

function DeliveredScene() {
  return (
    <svg viewBox="0 0 360 170" role="img" aria-label="অর্ডার পৌঁছে গেছে">
      <Sky />
      <rect x="0" y="140" width="360" height="30" fill="#DDF0E2" />
      <path d="M150 170 L196 140 H232 L262 170 Z" fill="#F1E4CC" />
      <g>
        <rect x="122" y="72" width="116" height="70" rx="6" fill="#FFFFFF" stroke="#E8D9BE" strokeWidth="2" />
        <path d="M110 76 L180 34 L250 76 Z" fill="#102A4A" />
        <rect x="162" y="98" width="36" height="44" rx="4" fill="#FF7A1A" />
        <circle cx="191" cy="121" r="3.5" fill="#FFFFFF" />
        <rect x="132" y="88" width="20" height="20" rx="3" fill="#DBEAFE" />
        <rect x="208" y="88" width="20" height="20" rx="3" fill="#DBEAFE" />
      </g>
      <g className="dv28-bob">
        <rect x="206" y="116" width="46" height="34" rx="5" fill="#D99A55" stroke="#B97A38" strokeWidth="2" />
        <path d="M229 116 V150 M206 133 H252" stroke="#B97A38" strokeWidth="4" />
      </g>
      <g className="dv28-pop">
        <circle cx="180" cy="62" r="21" fill="#2E9E5B" stroke="#FFFFFF" strokeWidth="4" />
        <path d="M168 62 L177 71 L194 52" fill="none" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <g>
        <rect x="76" y="112" width="7" height="28" fill="#8A5A33" />
        <circle cx="80" cy="98" r="19" fill="#2E9E5B" />
        <circle cx="66" cy="108" r="12" fill="#37B76A" />
        <circle cx="94" cy="108" r="12" fill="#37B76A" />
      </g>
      <g>
        <rect x="282" y="116" width="6" height="24" fill="#8A5A33" />
        <circle cx="285" cy="104" r="15" fill="#2E9E5B" />
      </g>
    </svg>
  )
}

const TRACK_STEPS = [
  ['new', 'নতুন'],
  ['confirmed', 'কনফার্ম'],
  ['packing', 'প্যাকিং'],
  ['out_for_delivery', 'পথে'],
  ['delivered', 'পৌঁছেছে'],
]

function TrackSteps({ status }) {
  const now = TRACK_STEPS.findIndex(([key]) => key === status)
  return (
    <div className="dv28-steps" aria-hidden>
      {TRACK_STEPS.map(([key, label], i) => (
        <div key={key} className={'dv28-step' + (i < now ? ' done' : i === now ? ' now' : '')}>
          <div className="dv28-step-dot">{i < now ? '✓' : ''}</div>
          <span className="dv28-step-label">{label}</span>
        </div>
      ))}
    </div>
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

  if (status === 'new') {
    return (
      <>
        <TrackingStyles />
        <div className="dv28-track">
          <NewScene />
          <p className="dv28-track-text">অর্ডার পেয়েছি, একটু অপেক্ষা করুন</p>
          <TrackSteps status={status} />
        </div>
      </>
    )
  }

  if (status === 'confirmed') {
    return (
      <>
        <TrackingStyles />
        <div className="dv28-track">
          <ConfirmedScene />
          <p className="dv28-track-text">কনফার্ম হয়েছে, প্যাকিং শুরু হচ্ছে</p>
          <TrackSteps status={status} />
        </div>
      </>
    )
  }

  if (status === 'packing') {
    return (
      <>
        <TrackingStyles />
        <div className="dv28-track">
          <PackingScene />
          <p className="dv28-track-text">প্যাকিং হচ্ছে, একটু অপেক্ষা করুন</p>
          <TrackSteps status={status} />
        </div>
      </>
    )
  }

  if (status === 'delivered') {
    return (
      <>
        <TrackingStyles />
        <div className="dv28-track dv28-confetti">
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
          <DeliveredScene />
          <p className="dv28-track-text">পৌঁছে গেছে! ধন্যবাদ</p>
          <TrackSteps status={status} />
        </div>
      </>
    )
  }

  if (status !== 'out_for_delivery') return null

  return (
    <>
      <TrackingStyles />
      <div className="dv28-track">
        <BikeScene />
        <p className="dv28-track-text">{message}</p>
        <TrackSteps status={status} />
      </div>
    </>
  )
}
