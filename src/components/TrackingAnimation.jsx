import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { HOME_CONFIG_KEY, DEFAULT_TRACKING_MESSAGE, normalizeHomeConfig } from './HomeLayoutV2.jsx'

const NAVY = '#102A4A'
const ORANGE = '#FF7A1A'
const SKIN = '#F0A868'
const GREEN = '#2FA84F'

function TrackingStyles() {
  return (
    <style>{`
      .dv29-track{margin-top:16px;border:1px solid #F3E7D3;border-radius:26px;background:#fff;overflow:hidden;box-shadow:0 10px 30px rgba(16,42,74,.10)}
      .dv29-scene{aspect-ratio:2.1/1;width:100%}
      .dv29-scene svg{display:block;width:100%;height:100%}
      .dv29-track-text{margin:0;padding:16px 16px 4px;text-align:center;font-weight:800;color:#102A4A;font-size:19px;line-height:1.4;animation:dv29-msgIn .45s ease both}
      .dv29-steps{display:flex;align-items:flex-start;padding:14px 18px 16px}
      .dv29-step{flex:1;text-align:center;position:relative}
      .dv29-step::before{content:"";position:absolute;top:13px;left:-50%;width:100%;height:3px;border-radius:3px;background:#E8D9BE}
      .dv29-step:first-child::before{display:none}
      .dv29-step.done::before{background:#2E9E5B}
      .dv29-step-dot{position:relative;z-index:1;width:26px;height:26px;margin:0 auto;border-radius:50%;background:#fff;border:3px solid #E8D9BE;color:#fff;font-size:14px;font-weight:900;line-height:20px;transition:all .4s ease}
      .dv29-step.done .dv29-step-dot{background:#2E9E5B;border-color:#2E9E5B}
      .dv29-step.now .dv29-step-dot{background:#FF7A1A;border-color:#FF7A1A;animation:dv29-pulse 1.4s ease-in-out infinite}
      .dv29-step-label{display:block;margin-top:5px;font-size:12px;font-weight:800;color:#8A97A8}
      .dv29-step.now .dv29-step-label{color:#D95500}
      .dv29-step.done .dv29-step-label{color:#137333}
      @keyframes dv29-pulse{0%,100%{box-shadow:0 0 0 3px rgba(255,122,26,.25)}50%{box-shadow:0 0 0 8px rgba(255,122,26,.12)}}
      .dv29-scene-enter{animation:dv29-sceneIn .45s ease both;height:100%}
      @keyframes dv29-sceneIn{from{opacity:0;transform:translateY(10px) scale(.985)}to{opacity:1;transform:translateY(0) scale(1)}}
      @keyframes dv29-msgIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
      .dv29-track svg .tb{transform-box:fill-box}
      .dv29-pan-shelf{animation:dv29-panShelf 14s linear infinite}
      @keyframes dv29-panShelf{from{transform:translateX(0)}to{transform:translateX(-140px)}}
      .dv29-pan-cloud{animation:dv29-panStrip 26s linear infinite}
      .dv29-pan-houses{animation:dv29-panStrip 9s linear infinite}
      @keyframes dv29-panStrip{from{transform:translateX(0)}to{transform:translateX(-420px)}}
      .dv29-pan-road{animation:dv29-panRoad .55s linear infinite}
      @keyframes dv29-panRoad{from{transform:translateX(0)}to{transform:translateX(-60px)}}
      .dv29-drift{animation:dv29-drift 7s ease-in-out infinite alternate}
      @keyframes dv29-drift{from{transform:translateX(-6px)}to{transform:translateX(10px)}}
      .dv29-awning{animation:dv29-awning 2.6s ease-in-out infinite alternate;transform-origin:50% 0%}
      @keyframes dv29-awning{from{transform:translateY(0) rotate(-.4deg)}to{transform:translateY(2px) rotate(.4deg)}}
      .dv29-bob{animation:dv29-bob 1.6s ease-in-out infinite alternate}
      @keyframes dv29-bob{from{transform:translateY(0)}to{transform:translateY(-3px)}}
      .dv29-phone-shake{animation:dv29-phoneShake .45s ease-in-out infinite;transform-origin:50% 90%}
      @keyframes dv29-phoneShake{0%,100%{transform:rotate(-3deg)}50%{transform:rotate(3deg) translateY(-1px)}}
      .dv29-arc-pulse{animation:dv29-arcPulse 1.1s ease-out infinite;transform-origin:0% 100%}
      .dv29-arc-pulse2{animation:dv29-arcPulse 1.1s ease-out .35s infinite;transform-origin:0% 100%}
      @keyframes dv29-arcPulse{0%{opacity:0;transform:scale(.55)}35%{opacity:1}100%{opacity:0;transform:scale(1.25)}}
      .dv29-slip-fly{animation:dv29-slipFly 4s ease-in-out infinite}
      @keyframes dv29-slipFly{0%,14%{opacity:0;transform:translate(0,0) rotate(-8deg) scale(.6)}22%{opacity:1;transform:translate(18px,-34px) rotate(6deg) scale(1)}42%{transform:translate(88px,-72px) rotate(-10deg)}60%{transform:translate(158px,-58px) rotate(8deg)}72%,86%{opacity:1;transform:translate(196px,-26px) rotate(-4deg)}96%,100%{opacity:0;transform:translate(196px,-20px) rotate(-4deg)}}
      .dv29-arm-catch{animation:dv29-armCatch 4s ease-in-out infinite;transform-origin:100% 0%}
      @keyframes dv29-armCatch{0%,30%{transform:rotate(18deg)}55%,86%{transform:rotate(-38deg)}100%{transform:rotate(18deg)}}
      .dv29-tick{stroke-dasharray:30;stroke-dashoffset:30}
      .dv29-tick1{animation:dv29-tick1 4.6s ease-in-out infinite}
      .dv29-tick2{animation:dv29-tick2 4.6s ease-in-out infinite}
      .dv29-tick3{animation:dv29-tick3 4.6s ease-in-out infinite}
      @keyframes dv29-tick1{0%,8%{stroke-dashoffset:30;opacity:1}20%,88%{stroke-dashoffset:0;opacity:1}96%,100%{stroke-dashoffset:0;opacity:0}}
      @keyframes dv29-tick2{0%,26%{stroke-dashoffset:30;opacity:1}38%,88%{stroke-dashoffset:0;opacity:1}96%,100%{stroke-dashoffset:0;opacity:0}}
      @keyframes dv29-tick3{0%,44%{stroke-dashoffset:30;opacity:1}56%,88%{stroke-dashoffset:0;opacity:1}96%,100%{stroke-dashoffset:0;opacity:0}}
      .dv29-pencil-move{animation:dv29-pencilMove 4.6s ease-in-out infinite}
      @keyframes dv29-pencilMove{0%,8%{transform:translate(0,0) rotate(0deg);opacity:1}20%{transform:translate(4px,3px) rotate(-6deg)}26%{transform:translate(0,26px)}38%{transform:translate(4px,29px) rotate(-6deg)}44%{transform:translate(0,52px)}56%,64%{transform:translate(4px,55px) rotate(-6deg);opacity:1}72%,100%{transform:translate(26px,66px);opacity:0}}
      .dv29-stamp-land{animation:dv29-stampLand 4.6s ease-in-out infinite;transform-origin:50% 50%}
      @keyframes dv29-stampLand{0%,58%{opacity:0;transform:translateY(-46px) scale(1.7) rotate(-14deg)}68%{opacity:1;transform:translateY(0) scale(1) rotate(-10deg)}73%{transform:translateY(2px) scale(1.12,.82) rotate(-10deg)}79%{transform:translateY(-2px) scale(.97,1.05) rotate(-10deg)}85%,92%{opacity:1;transform:translateY(0) scale(1) rotate(-10deg)}100%{opacity:0;transform:translateY(0) scale(1) rotate(-10deg)}}
      .dv29-paper-shake{animation:dv29-paperShake 4.6s ease-in-out infinite;transform-origin:50% 50%}
      @keyframes dv29-paperShake{0%,67%{transform:rotate(0)}70%{transform:rotate(-1.6deg) translateY(1px)}74%{transform:rotate(1.2deg)}78%,100%{transform:rotate(0)}}
      .dv29-drop{opacity:0}
      .dv29-drop1{animation:dv29-drop1 5s ease-in infinite}
      .dv29-drop2{animation:dv29-drop2 5s ease-in infinite}
      .dv29-drop3{animation:dv29-drop3 5s ease-in infinite}
      .dv29-drop4{animation:dv29-drop4 5s ease-in infinite}
      @keyframes dv29-drop1{0%,4%{opacity:0;transform:translateY(-118px) rotate(-6deg)}9%{opacity:1}17%{transform:translateY(0) rotate(0deg);opacity:1}20%{transform:translateY(-7px)}23%,100%{transform:translateY(4px);opacity:0}}
      @keyframes dv29-drop2{0%,20%{opacity:0;transform:translateY(-118px) rotate(8deg)}25%{opacity:1}33%{transform:translateY(0) rotate(0deg);opacity:1}36%{transform:translateY(-7px)}39%,100%{transform:translateY(4px);opacity:0}}
      @keyframes dv29-drop3{0%,36%{opacity:0;transform:translateY(-118px) rotate(-5deg)}41%{opacity:1}49%{transform:translateY(0) rotate(0deg);opacity:1}52%{transform:translateY(-6px)}55%,100%{transform:translateY(4px);opacity:0}}
      @keyframes dv29-drop4{0%,52%{opacity:0;transform:translateY(-118px) rotate(7deg)}57%{opacity:1}65%{transform:translateY(0) rotate(0deg);opacity:1}68%{transform:translateY(-6px)}71%,100%{transform:translateY(4px);opacity:0}}
      .dv29-lid-l{animation:dv29-lidL 5s ease-in-out infinite;transform-origin:100% 100%}
      .dv29-lid-r{animation:dv29-lidR 5s ease-in-out infinite;transform-origin:0% 100%}
      @keyframes dv29-lidL{0%,70%{transform:rotate(38deg)}79%,94%{transform:rotate(0deg)}100%{transform:rotate(38deg)}}
      @keyframes dv29-lidR{0%,70%{transform:rotate(-38deg)}79%,94%{transform:rotate(0deg)}100%{transform:rotate(-38deg)}}
      .dv29-tape-in{animation:dv29-tapeIn 5s ease-in-out infinite;transform-origin:0% 50%}
      @keyframes dv29-tapeIn{0%,78%{opacity:0;transform:scaleX(0)}80%{opacity:1}87%,94%{opacity:1;transform:scaleX(1)}100%{opacity:0;transform:scaleX(1)}}
      .dv29-box-bounce{animation:dv29-boxBounce 5s ease-in-out infinite;transform-origin:50% 100%}
      @keyframes dv29-boxBounce{0%,86%{transform:translateY(0) scale(1,1)}90%{transform:translateY(-9px) scale(.98,1.03)}94%{transform:translateY(0) scale(1.04,.94)}97%,100%{transform:translateY(0) scale(1,1)}}
      .dv29-wheel-spin{animation:dv29-wheelSpin .8s linear infinite;transform-origin:50% 50%}
      @keyframes dv29-wheelSpin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
      .dv29-bike-bounce{animation:dv29-bikeBounce .4s ease-in-out infinite alternate}
      @keyframes dv29-bikeBounce{from{transform:translateY(0)}to{transform:translateY(-2.4px)}}
      .dv29-route-flow{animation:dv29-routeFlow 1s linear infinite}
      @keyframes dv29-routeFlow{from{stroke-dashoffset:26}to{stroke-dashoffset:0}}
      .dv29-rider-bob{animation:dv29-riderBob .4s ease-in-out infinite alternate}
      @keyframes dv29-riderBob{from{transform:translateY(0)}to{transform:translateY(-1.6px)}}
      .dv29-door-open{animation:dv29-doorOpen 6s ease-in-out infinite;transform-origin:0% 50%}
      @keyframes dv29-doorOpen{0%,12%{transform:scaleX(1)}26%,88%{transform:scaleX(.22) skewY(-3deg)}100%{transform:scaleX(1)}}
      .dv29-door-light{animation:dv29-doorLight 6s ease-in-out infinite}
      @keyframes dv29-doorLight{0%,14%{opacity:0}28%,88%{opacity:1}100%{opacity:0}}
      .dv29-customer-in{animation:dv29-customerIn 6s ease-in-out infinite}
      @keyframes dv29-customerIn{0%,16%{opacity:0;transform:translateX(16px)}30%,88%{opacity:1;transform:translateX(0)}100%{opacity:0;transform:translateX(16px)}}
      .dv29-rider-walk{animation:dv29-riderWalk 6s ease-in-out infinite}
      @keyframes dv29-riderWalk{0%,18%{transform:translate(0,0)}24%{transform:translate(15px,-3px)}30%{transform:translate(29px,0)}36%{transform:translate(43px,-3px)}45%,62%{transform:translate(58px,0)}68%{transform:translate(44px,-3px)}74%{transform:translate(30px,0)}80%{transform:translate(16px,-3px)}88%,100%{transform:translate(0,0)}}
      .dv29-box-move{animation:dv29-boxMove 6s ease-in-out infinite}
      @keyframes dv29-boxMove{0%{transform:translate(0,0);opacity:0}6%,18%{transform:translate(0,0);opacity:1}24%{transform:translate(15px,-3px);opacity:1}30%{transform:translate(29px,0);opacity:1}36%{transform:translate(43px,-3px);opacity:1}45%,55%{transform:translate(58px,0);opacity:1}65%,90%{transform:translate(74px,-2px);opacity:1}96%,100%{transform:translate(74px,-2px);opacity:0}}
      .dv29-arm-down{animation:dv29-armDown 6s ease-in-out infinite}
      @keyframes dv29-armDown{0%,55%{transform:rotate(0deg)}66%,88%{transform:rotate(42deg)}97%,100%{transform:rotate(0deg)}}
      .dv29-leg-l{animation:dv29-legL 6s ease-in-out infinite}
      .dv29-leg-r{animation:dv29-legR 6s ease-in-out infinite}
      @keyframes dv29-legL{0%,18%{transform:rotate(0deg)}24%{transform:rotate(17deg)}30%{transform:rotate(-15deg)}36%{transform:rotate(17deg)}45%,62%{transform:rotate(0deg)}68%{transform:rotate(-15deg)}74%{transform:rotate(17deg)}80%{transform:rotate(-15deg)}88%,100%{transform:rotate(0deg)}}
      @keyframes dv29-legR{0%,18%{transform:rotate(0deg)}24%{transform:rotate(-15deg)}30%{transform:rotate(17deg)}36%{transform:rotate(-15deg)}45%,62%{transform:rotate(0deg)}68%{transform:rotate(17deg)}74%{transform:rotate(-15deg)}80%{transform:rotate(17deg)}88%,100%{transform:rotate(0deg)}}
      .dv29-confetti{animation:dv29-confettiFall linear infinite}
      @keyframes dv29-confettiFall{0%{opacity:0;transform:translateY(-24px) rotate(0deg)}8%{opacity:1}85%{opacity:1}100%{opacity:0;transform:translateY(215px) rotate(540deg)}}
      @media (prefers-reduced-motion: reduce){
        .dv29-track *, .dv29-track *::before, .dv29-track *::after{animation-play-state:paused !important}
      }
    `}</style>
  )
}

function Head({ x, y, r = 15 }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill={SKIN} />
      <path d={`M ${x - r} ${y - 2} A ${r} ${r} 0 0 1 ${x + r} ${y - 2} Z`} fill={ORANGE} />
      <rect x={x + r - 3} y={y - 5} width={r * 0.95} height="4.5" rx="2.2" fill={ORANGE} />
      <circle cx={x + r * 0.38} cy={y + 2} r="1.9" fill={NAVY} />
      <path d={`M ${x + 2} ${y + r * 0.45} Q ${x + r * 0.45} ${y + r * 0.72} ${x + r * 0.72} ${y + r * 0.4}`} stroke={NAVY} strokeWidth="2" fill="none" strokeLinecap="round" />
      <circle cx={x + r * 0.62} cy={y + r * 0.34} r="3" fill="#FF9D76" opacity="0.75" />
    </g>
  )
}

function ShelfStrip({ x }) {
  const rows = [
    ['#FFC53D', '#FF7A1A', '#7BC96F', '#F28BB4'],
    ['#7FC8E8', '#FFD166', '#F28BB4', '#8ED081'],
    ['#FF9D76', '#A8DADC', '#FFC53D', '#7BC96F'],
  ]
  return (
    <g transform={`translate(${x},0)`}>
      {rows.map((row, r) => (
        <g key={r}>
          {row.map((c, o) => (
            <g key={o}>
              <rect x={12 + o * 32} y={34 + r * 38} width="19" height="26" rx="3" fill={c} />
              <rect x={15 + o * 32} y={29 + r * 38} width="13" height="6" rx="2" fill={NAVY} opacity="0.75" />
              <rect x={15 + o * 32} y={43 + r * 38} width="13" height="9" rx="2" fill="#FFF8EF" opacity="0.85" />
            </g>
          ))}
          <rect x="4" y={60 + r * 38} width="132" height="5" rx="2" fill="#B07A45" />
        </g>
      ))}
    </g>
  )
}

function ShelfPan() {
  return (
    <g className="dv29-pan-shelf" opacity="0.92">
      {[0, 140, 280, 420].map((x) => <ShelfStrip key={x} x={x} />)}
    </g>
  )
}

function Awning() {
  return (
    <g className="tb dv29-awning">
      {Array.from({ length: 14 }).map((_, n) => (
        <path key={n} d={`M ${n * 30} 0 h30 l-4 20 a11 7 0 0 1 -22 0 Z`} fill={n % 2 ? '#FFF3E2' : ORANGE} />
      ))}
    </g>
  )
}

function Counter({ y = 158 }) {
  return (
    <g>
      <rect x="0" y={y} width="420" height={200 - y} fill="#8A5A33" />
      <rect x="0" y={y} width="420" height="9" rx="3" fill="#C08A4E" />
      {[60, 150, 240, 330].map((x) => (
        <rect key={x} x={x} y={y + 16} width="5" height={200 - y - 24} rx="2" fill="#75502C" />
      ))}
    </g>
  )
}

function Cloud({ x, y, s = 1 }) {
  return (
    <g transform={`translate(${x},${y}) scale(${s})`} fill="#FFFFFF" opacity="0.95">
      <ellipse cx="0" cy="0" rx="26" ry="11" />
      <ellipse cx="-16" cy="4" rx="17" ry="8" />
      <ellipse cx="17" cy="4" rx="18" ry="9" />
    </g>
  )
}

function Tree({ x, y, s = 1 }) {
  return (
    <g transform={`translate(${x},${y}) scale(${s})`}>
      <rect x="-3" y="-26" width="6" height="26" rx="2" fill="#8A5A33" />
      <circle cx="0" cy="-40" r="19" fill="#3E9B4F" />
      <circle cx="-14" cy="-28" r="13" fill="#57B368" />
      <circle cx="14" cy="-28" r="13" fill="#2F8A43" />
    </g>
  )
}

function House({ x, y, s = 1, roof = '#E86A7A' }) {
  return (
    <g transform={`translate(${x},${y}) scale(${s})`}>
      <rect x="-26" y="-42" width="52" height="42" fill="#FFF3E2" />
      <path d="M -32 -42 L 0 -66 L 32 -42 Z" fill={roof} />
      <rect x="-7" y="-24" width="14" height="24" rx="2" fill={NAVY} />
      <rect x="-20" y="-34" width="11" height="11" rx="2" fill="#BFE3F5" />
      <rect x="10" y="-34" width="11" height="11" rx="2" fill="#BFE3F5" />
    </g>
  )
}

function ParcelBox({ x, y, w = 50, h = 34 }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="3" fill="#C98F52" />
      <rect x={x} y={y} width={w} height={h} rx="3" fill="none" stroke="#A8743C" strokeWidth="2" />
      <rect x={x + w / 2 - 5} y={y} width="10" height={h} fill="#E8C48F" />
      <rect x={x} y={y + 7} width={w} height="3" fill="#A8743C" opacity="0.55" />
    </g>
  )
}

function SceneNew() {
  return (
    <svg viewBox="0 0 420 200" role="img" aria-label="দোকানে ফোন বাজছে, অর্ডারের স্লিপ উড়ে যাচ্ছে">
      <rect width="420" height="200" fill="#FFF1DE" />
      <ShelfPan />
      <rect width="420" height="200" fill="#FFF8EF" opacity="0.28" />
      <Awning />
      <Counter />
      <g transform="translate(86,118)">
        <path className="tb dv29-arc-pulse" d="M 26 -34 A 30 30 0 0 1 52 -8" stroke={ORANGE} strokeWidth="4" fill="none" strokeLinecap="round" />
        <path className="tb dv29-arc-pulse2" d="M 34 -46 A 44 44 0 0 1 68 -12" stroke={ORANGE} strokeWidth="4" fill="none" strokeLinecap="round" opacity="0.7" />
        <g className="tb dv29-phone-shake">
          <rect x="-17" y="-42" width="34" height="58" rx="7" fill={NAVY} />
          <rect x="-12" y="-35" width="24" height="38" rx="3" fill="#DFF0FF" />
          <circle cx="0" cy="-16" r="8" fill={ORANGE} />
          <path d="M -4 -19 a6 6 0 0 1 8 6 l-3 2 -3 -3 -3 -3 Z" fill="#fff" transform="rotate(-18)" />
          <rect x="-8" y="-4" width="16" height="3.5" rx="1.7" fill="#9DB8D2" />
          <circle cx="0" cy="10" r="2.6" fill="#9DB8D2" />
        </g>
      </g>
      <g transform="translate(102,92)">
        <g className="dv29-slip-fly">
          <rect x="-14" y="-18" width="28" height="36" rx="3" fill="#FFFFFF" stroke="#D8DEE8" strokeWidth="1.5" />
          <circle cx="-7" cy="-10" r="3.4" fill={ORANGE} />
          <rect x="-2" y="-12.5" width="11" height="4" rx="2" fill="#B9C4D4" />
          {[-2, 5, 12].map((y) => <rect key={y} x="-9" y={y} width="18" height="3.4" rx="1.7" fill="#D8DEE8" />)}
        </g>
      </g>
      <g className="dv29-bob">
        <path d="M 306 200 L 310 128 Q 312 112 330 112 Q 348 112 350 128 L 354 200 Z" fill={NAVY} />
        <rect x="318" y="126" width="24" height="44" rx="4" fill="#FFF3E2" />
        <rect x="318" y="126" width="24" height="9" fill={ORANGE} />
        <g transform="translate(312,124)">
          <g className="tb dv29-arm-catch">
            <path d="M 0 0 L -20 22" stroke={NAVY} strokeWidth="11" strokeLinecap="round" />
            <circle cx="-22" cy="25" r="6.5" fill={SKIN} />
          </g>
        </g>
        <path d="M 348 126 L 362 152" stroke={NAVY} strokeWidth="11" strokeLinecap="round" />
        <circle cx="363" cy="155" r="6.5" fill={SKIN} />
        <Head x={330} y={94} r={17} />
      </g>
    </svg>
  )
}

function SceneConfirmed() {
  return (
    <svg viewBox="0 0 420 200" role="img" aria-label="দোকানদার তালিকায় টিক দিচ্ছেন">
      <rect width="420" height="200" fill="#FFF1DE" />
      <ShelfPan />
      <rect width="420" height="200" fill="#FFF8EF" opacity="0.3" />
      <Awning />
      <Counter y={166} />
      <g className="dv29-bob">
        <path d="M 88 200 L 92 130 Q 94 114 112 114 Q 130 114 132 130 L 136 200 Z" fill={NAVY} />
        <rect x="100" y="128" width="24" height="42" rx="4" fill="#FFF3E2" />
        <rect x="100" y="128" width="24" height="9" fill={ORANGE} />
        <path d="M 130 130 L 168 148" stroke={NAVY} strokeWidth="11" strokeLinecap="round" />
        <circle cx="171" cy="149" r="6.5" fill={SKIN} />
        <Head x={112} y={96} r={17} />
      </g>
      <g transform="translate(196,52)">
        <g className="tb dv29-paper-shake">
          <rect x="0" y="0" width="118" height="128" rx="8" fill="#B07A45" />
          <rect x="8" y="10" width="102" height="110" rx="5" fill="#FFFFFF" />
          <rect x="40" y="-7" width="38" height="17" rx="5" fill={NAVY} />
          <circle cx="59" cy="1.5" r="4" fill="#DFF0FF" />
          {[0, 1, 2].map((n) => (
            <g key={n} transform={`translate(0,${n * 26})`}>
              <rect x="18" y="30" width="15" height="15" rx="3.5" fill="none" stroke="#B9C4D4" strokeWidth="2.4" />
              <path className={`dv29-tick dv29-tick${n + 1}`} d="M 20.5 37.5 L 24.5 42 L 32 31.5" stroke={GREEN} strokeWidth="3.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              <rect x="42" y="33" width={52 - n * 9} height="5" rx="2.5" fill="#D8DEE8" />
              <rect x="42" y="41" width={34 - n * 5} height="4" rx="2" fill="#E7ECF3" />
            </g>
          ))}
          <g transform="translate(80,96)">
            <g className="tb dv29-stamp-land">
              <circle r="25" fill={GREEN} />
              <circle r="25" fill="none" stroke="#1F7A38" strokeWidth="3" />
              <circle r="19.5" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeDasharray="4 4" opacity="0.85" />
              <path d="M -11 0 L -3.5 8 L 12 -9" stroke="#fff" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </g>
        </g>
        <g transform="translate(38,34)">
          <g className="dv29-pencil-move">
            <path d="M 0 0 L 15 -17" stroke="#FFC53D" strokeWidth="6" strokeLinecap="round" />
            <path d="M 0 0 L 4 -5" stroke={NAVY} strokeWidth="3.4" strokeLinecap="round" />
            <circle cx="17" cy="-19" r="7" fill={SKIN} />
          </g>
        </g>
      </g>
      <g transform="translate(368,166)">
        <path d="M -13 0 h26 l-4 20 h-18 Z" fill="#E86A7A" />
        <circle cx="-8" cy="-12" r="9" fill="#57B368" />
        <circle cx="8" cy="-14" r="10" fill="#3E9B4F" />
        <circle cx="0" cy="-22" r="9" fill="#2F8A43" />
      </g>
    </svg>
  )
}

function ScenePacking() {
  return (
    <svg viewBox="0 0 420 200" role="img" aria-label="বাক্সে চাল, তেল, ডিম ও সবজি প্যাকিং হচ্ছে">
      <rect width="420" height="200" fill="#FFF1DE" />
      <ShelfPan />
      <rect width="420" height="200" fill="#FFF8EF" opacity="0.34" />
      <Awning />
      <rect x="0" y="168" width="420" height="32" fill="#8A5A33" />
      <rect x="0" y="168" width="420" height="8" fill="#C08A4E" />
      <g className="dv29-bob">
        <path d="M 52 200 L 56 140 Q 58 126 74 126 Q 90 126 92 140 L 96 200 Z" fill={NAVY} />
        <path d="M 90 142 L 116 156" stroke={NAVY} strokeWidth="10" strokeLinecap="round" />
        <circle cx="119" cy="157" r="6" fill={SKIN} />
        <Head x={74} y={108} r={15} />
      </g>
      <g transform="translate(210,168)">
        <g className="tb dv29-box-bounce">
          <rect x="-62" y="-62" width="124" height="62" rx="4" fill="#A8743C" />
          <rect x="-62" y="-62" width="124" height="14" fill="#8A5A2B" />
          <g transform="translate(-34,-58)">
            <g className="dv29-drop dv29-drop1">
              <path d="M -19 0 Q -22 -34 -9 -40 L 9 -40 Q 22 -34 19 0 Z" fill="#F3E3C2" stroke="#D9BE8C" strokeWidth="2" />
              <path d="M -9 -40 Q 0 -48 9 -40" stroke="#D9BE8C" strokeWidth="4" fill="none" />
              <ellipse cx="0" cy="-18" rx="10" ry="8" fill="#7BC96F" />
              <path d="M 0 -25 Q 3 -18 0 -11" stroke="#2F8A43" strokeWidth="2.4" fill="none" />
            </g>
          </g>
          <g transform="translate(2,-58)">
            <g className="dv29-drop dv29-drop2">
              <rect x="-6" y="-52" width="12" height="9" rx="2" fill={ORANGE} />
              <path d="M -5 -43 h10 l7 12 v31 h-24 v-31 Z" fill="#FFC53D" />
              <rect x="-12" y="-22" width="24" height="14" fill="#FFF3E2" />
              <circle cx="0" cy="-15" r="4.5" fill={ORANGE} />
            </g>
          </g>
          <g transform="translate(36,-58)">
            <g className="dv29-drop dv29-drop3">
              <path d="M -24 -8 h48 l-5 10 h-38 Z" fill="#D9C7A7" />
              {[-15, 0, 15].map((x) => (
                <ellipse key={x} cx={x} cy="-15" rx="8.5" ry="11" fill="#FFF6E8" stroke="#E4D3B2" strokeWidth="1.6" />
              ))}
            </g>
          </g>
          <g transform="translate(-2,-58)">
            <g className="dv29-drop dv29-drop4">
              <circle cx="-14" cy="-14" r="13" fill="#E8452C" />
              <path d="M -14 -27 q2 -6 8 -6 M -14 -27 q-7 -3 -10 2 M -14 -27 q7 -3 10 2" stroke="#2F8A43" strokeWidth="3.4" fill="none" strokeLinecap="round" />
              <path d="M 8 -2 L 26 -34 L 34 -28 L 20 2 Z" fill="#FF8A3D" />
              <path d="M 27 -33 q6 -9 12 -8 M 27 -33 q1 -11 7 -13" stroke="#3E9B4F" strokeWidth="4" fill="none" strokeLinecap="round" />
              <circle cx="4" cy="-10" r="11" fill="#57B368" />
              <circle cx="-4" cy="-16" r="8" fill="#7BC96F" />
            </g>
          </g>
          <path d="M -62 -44 h124 v40 a4 4 0 0 1 -4 4 h-116 a4 4 0 0 1 -4 -4 Z" fill="#C98F52" />
          <path d="M -62 -44 h124 v40 a4 4 0 0 1 -4 4 h-116 a4 4 0 0 1 -4 -4 Z" fill="none" stroke="#A8743C" strokeWidth="2" />
          <rect x="-62" y="-44" width="124" height="5" fill="#B57F42" />
          <rect x="-24" y="-30" width="48" height="17" rx="3" fill="#FFF3E2" />
          <rect x="-18" y="-25" width="36" height="3.6" rx="1.8" fill="#C9B48C" />
          <rect x="-18" y="-19" width="24" height="3.6" rx="1.8" fill="#DCC9A3" />
          <g transform="translate(-62,-62)">
            <g className="tb dv29-lid-l">
              <path d="M 0 0 h62 v-13 h-62 Z" fill="#DCA968" stroke="#A8743C" strokeWidth="2" />
            </g>
          </g>
          <g transform="translate(62,-62)">
            <g className="tb dv29-lid-r">
              <path d="M 0 0 h-62 v-13 h62 Z" fill="#D19A58" stroke="#A8743C" strokeWidth="2" />
            </g>
          </g>
          <g transform="translate(-64,-76)">
            <g className="tb dv29-tape-in">
              <rect x="0" y="0" width="128" height="11" rx="2" fill="#E8C48F" opacity="0.95" />
              <rect x="56" y="0" width="16" height="30" fill="#E8C48F" opacity="0.9" />
            </g>
          </g>
        </g>
      </g>
      <g transform="translate(338,168)">
        <rect x="-9" y="-34" width="18" height="34" rx="4" fill="#7FC8E8" />
        <rect x="-5" y="-41" width="10" height="8" rx="2" fill={NAVY} />
        <circle cx="26" cy="-11" r="11" fill="#E8452C" />
        <path d="M 26 -22 q2 -6 8 -6" stroke="#2F8A43" strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>
    </svg>
  )
}

function Wheel({ cx, cy, spin }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r="28" fill="#FFFFFF" fillOpacity="0.35" stroke={NAVY} strokeWidth="5" />
      <g className={spin ? 'tb dv29-wheel-spin' : undefined} style={{ transformOrigin: `${cx}px ${cy}px` }}>
        {[0, 30, 60, 90, 120, 150].map((deg) => {
          const rad = (deg * Math.PI) / 180
          return (
            <line
              key={deg}
              x1={cx - 24 * Math.cos(rad)}
              y1={cy - 24 * Math.sin(rad)}
              x2={cx + 24 * Math.cos(rad)}
              y2={cy + 24 * Math.sin(rad)}
              stroke="#7E93AC"
              strokeWidth="2"
            />
          )
        })}
      </g>
      <circle cx={cx} cy={cy} r="4.5" fill={NAVY} />
    </g>
  )
}

function BikeFrame({ withBox }) {
  const frame = { stroke: '#E85D10', strokeWidth: 5.5, strokeLinecap: 'round' }
  return (
    <g>
      <line x1="116" y1="116" x2="174" y2="116" stroke={NAVY} strokeWidth="4" strokeLinecap="round" />
      <line x1="124" y1="116" x2="155" y2="152" stroke={NAVY} strokeWidth="3.4" strokeLinecap="round" />
      <line x1="168" y1="116" x2="155" y2="152" stroke={NAVY} strokeWidth="3.4" strokeLinecap="round" />
      {withBox && (
        <g>
          <ParcelBox x={114} y={80} w={54} h={36} />
          <path d="M 126 116 L 126 80 M 156 116 L 156 80" stroke={NAVY} strokeWidth="4.5" />
          <path d="M 114 92 h54" stroke={NAVY} strokeWidth="3" opacity="0.35" />
        </g>
      )}
      <line x1="208" y1="140" x2="155" y2="146" stroke="#5A6B80" strokeWidth="2.6" />
      <line x1="208" y1="156" x2="155" y2="158" stroke="#5A6B80" strokeWidth="2.6" />
      <line x1="208" y1="148" x2="155" y2="152" {...frame} />
      <line x1="186" y1="104" x2="155" y2="152" {...frame} />
      <line x1="208" y1="148" x2="186" y2="104" {...frame} />
      <line x1="208" y1="148" x2="267" y2="118" {...frame} />
      <line x1="188" y1="106" x2="260" y2="106" {...frame} />
      <line x1="260" y1="104" x2="267" y2="120" stroke={NAVY} strokeWidth="6.5" strokeLinecap="round" />
      <line x1="264" y1="114" x2="275" y2="152" {...frame} />
      <line x1="186" y1="104" x2="184" y2="97" stroke={NAVY} strokeWidth="4.5" strokeLinecap="round" />
      <path d="M 168 96 Q 184 90 198 95 Q 186 100 172 100 Z" fill={NAVY} />
      <line x1="260" y1="104" x2="254" y2="92" stroke={NAVY} strokeWidth="4.5" strokeLinecap="round" />
      <path d="M 242 90 Q 254 86 262 92" stroke={NAVY} strokeWidth="4.5" fill="none" strokeLinecap="round" />
      <circle cx="256" cy="92" r="4" fill={NAVY} />
      <path d="M 128 138 A 30 30 0 0 1 182 138" stroke={NAVY} strokeWidth="3.4" fill="none" opacity="0.55" />
      <path d="M 248 138 A 30 30 0 0 1 302 138" stroke={NAVY} strokeWidth="3.4" fill="none" opacity="0.55" />
    </g>
  )
}

function Rider() {
  const crankRef = useRef(null)
  const legNearRef = useRef(null)
  const legFarRef = useRef(null)
  const shoeNearRef = useRef(null)
  const shoeFarRef = useRef(null)

  useEffect(() => {
    const hip = { x: 192, y: 94 }
    const crank = { x: 208, y: 148 }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let angle = 0.6
    let raf = 0
    let last = performance.now()

    const knee = (fx, fy) => {
      let dx = fx - hip.x
      let dy = fy - hip.y
      let dist = Math.hypot(dx, dy)
      const maxDist = 69.5
      if (dist > maxDist) {
        dx *= maxDist / dist
        dy *= maxDist / dist
        dist = maxDist
      }
      const a = (-140 + dist * dist) / (2 * dist)
      const h = Math.sqrt(Math.max(0, 1156 - a * a))
      const ux = dx / dist
      const uy = dy / dist
      return { x: hip.x + a * ux + h * uy, y: hip.y + a * uy - h * ux, fx: hip.x + dx, fy: hip.y + dy }
    }

    const draw = () => {
      const drawLeg = (leg, shoe, phase) => {
        const fx = crank.x + 13 * Math.cos(phase)
        const fy = crank.y + 13 * Math.sin(phase)
        const k = knee(fx, fy)
        if (leg) leg.setAttribute('points', `${hip.x},${hip.y} ${k.x.toFixed(1)},${k.y.toFixed(1)} ${k.fx.toFixed(1)},${k.fy.toFixed(1)}`)
        if (shoe) shoe.setAttribute('transform', `translate(${k.fx.toFixed(1)},${k.fy.toFixed(1)})`)
      }
      drawLeg(legNearRef.current, shoeNearRef.current, angle)
      drawLeg(legFarRef.current, shoeFarRef.current, angle + Math.PI)
      if (crankRef.current) crankRef.current.setAttribute('transform', `rotate(${(angle * 180) / Math.PI} ${crank.x} ${crank.y})`)
    }

    draw()
    if (reduced) return undefined
    const loop = (now) => {
      const dt = Math.min(50, now - last)
      last = now
      if (!document.hidden) {
        angle += dt * 0.0075
        draw()
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])

  const shoe = (ref) => (
    <g ref={ref}>
      <path d="M -7 -2 h17 q5 0 5 4 l0 2 h-22 Z" fill={NAVY} />
      <rect x="-7" y="3" width="22" height="3" rx="1.5" fill={ORANGE} />
    </g>
  )

  return (
    <g>
      <polyline ref={legFarRef} points="192,94 220,120 208,161" fill="none" stroke="#2A4A73" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
      {shoe(shoeFarRef)}
      <BikeFrame withBox />
      <circle cx="208" cy="148" r="9.5" fill="none" stroke={NAVY} strokeWidth="3.4" />
      <g ref={crankRef}>
        <line x1="195" y1="148" x2="221" y2="148" stroke={NAVY} strokeWidth="4" strokeLinecap="round" />
        <rect x="213" y="145" width="16" height="5" rx="2" fill={NAVY} />
        <rect x="187" y="145" width="16" height="5" rx="2" fill={NAVY} />
      </g>
      <circle cx="208" cy="148" r="3.6" fill={NAVY} />
      <polyline ref={legNearRef} points="192,94 224,118 221,148" fill="none" stroke={NAVY} strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
      {shoe(shoeNearRef)}
      <g className="dv29-rider-bob">
        <path d="M 180 100 Q 196 66 228 60 L 240 74 Q 214 84 202 104 Z" fill={NAVY} />
        <path d="M 196 78 Q 214 68 232 66" stroke={ORANGE} strokeWidth="5" fill="none" strokeLinecap="round" />
        <path d="M 232 68 L 246 84 L 256 92" stroke={NAVY} strokeWidth="10" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="256" cy="92" r="6" fill={SKIN} />
        <Head x={244} y={50} r={15} />
      </g>
    </g>
  )
}

function SceneWay() {
  const strip = (key) => (
    <g key={key}>
      <House x={70} y={164} s={0.92} roof="#E86A7A" />
      <Tree x={140} y={164} s={0.95} />
      <House x={215} y={164} s={0.8} roof={NAVY} />
      <Tree x={285} y={164} s={1.05} />
      <House x={355} y={164} s={0.88} roof="#E86A7A" />
      <Tree x={408} y={164} s={0.8} />
    </g>
  )
  return (
    <svg viewBox="0 0 420 200" role="img" aria-label="রাইডার সাইকেলে করে পণ্য নিয়ে যাচ্ছেন">
      <rect width="420" height="200" fill="#DFF0FF" />
      <rect y="118" width="420" height="82" fill="#EAF6E4" />
      <g className="dv29-pan-cloud">
        {[0, 420].map((x) => (
          <g key={x} transform={`translate(${x},0)`}>
            <Cloud x={80} y={66} s={0.8} />
            <Cloud x={225} y={52} s={0.62} />
            <Cloud x={360} y={72} s={0.9} />
          </g>
        ))}
      </g>
      <path d="M 48 40 Q 210 -16 372 40" stroke={ORANGE} strokeWidth="4" fill="none" strokeLinecap="round" strokeDasharray="1 12" className="dv29-route-flow" />
      <g transform="translate(40,52)">
        <rect x="-17" y="-14" width="34" height="26" rx="3" fill="#FFF3E2" stroke="#E4D3B2" />
        <path d="M -19 -14 h38 l-4 -11 h-30 Z" fill={ORANGE} />
        <rect x="-6" y="-4" width="12" height="16" fill={NAVY} />
      </g>
      <g transform="translate(380,52)">
        <House x={0} y={12} s={0.62} />
      </g>
      <g className="dv29-pan-houses">
        {strip('a')}
        <g transform="translate(420,0)">{strip('b')}</g>
      </g>
      <rect y="164" width="420" height="22" fill="#5A6B80" />
      <rect y="164" width="420" height="4" fill="#7E93AC" />
      <g className="dv29-pan-road">
        {Array.from({ length: 16 }).map((_, r) => (
          <rect key={r} x={r * 60 + 6} y="173" width="34" height="5" rx="2.5" fill="#FFF3E2" />
        ))}
      </g>
      <rect y="186" width="420" height="14" fill="#FFF8EF" />
      <g className="dv29-bike-bounce">
        <Wheel cx={155} cy={152} spin />
        <Wheel cx={275} cy={152} spin />
        <Rider />
      </g>
    </svg>
  )
}

const CONFETTI = Array.from({ length: 26 }).map((_, n) => ({
  x: 14 + ((n * 53) % 392),
  c: [NAVY, ORANGE, GREEN, '#F28BB4', '#FFC53D'][n % 5],
  d: 2.6 + (n % 5) * 0.45,
  delay: -((n * 0.37) % 3.4),
  w: 5 + (n % 3) * 2,
}))

function SceneDelivered() {
  return (
    <svg viewBox="0 0 420 200" role="img" aria-label="বাড়িতে পণ্য পৌঁছে দেওয়া হচ্ছে">
      <rect width="420" height="200" fill="#DFF0FF" />
      <g className="dv29-drift">
        <Cloud x={70} y={34} s={0.85} />
        <Cloud x={330} y={26} s={0.65} />
      </g>
      <rect y="160" width="420" height="40" fill="#CDEBC2" />
      <rect y="176" width="420" height="24" fill="#B7DFAC" />
      <Tree x={36} y={168} s={1.15} />
      <g>
        <rect x="262" y="74" width="132" height="92" fill="#FFF3E2" />
        <path d="M 250 76 L 328 30 L 406 76 Z" fill="#E86A7A" />
        <rect x="356" y="92" width="26" height="26" rx="3" fill="#BFE3F5" stroke="#fff" strokeWidth="3" />
        <rect x="278" y="92" width="24" height="24" rx="3" fill="#BFE3F5" stroke="#fff" strokeWidth="3" />
        <rect x="312" y="104" width="38" height="62" rx="3" fill="#7A4A21" />
        <rect className="dv29-door-light" x="312" y="104" width="38" height="62" rx="3" fill="#FFD98A" />
        <g className="dv29-customer-in">
          <path d="M 318 166 L 320 138 Q 321 130 331 130 Q 341 130 342 138 L 344 166 Z" fill="#2FA84F" />
          <circle cx="331" cy="120" r="11" fill="#C97E4A" />
          <path d="M 320 118 A 11 11 0 0 1 342 118 Z" fill={NAVY} />
          <circle cx="335" cy="121" r="1.6" fill={NAVY} />
          <path d="M 330 126 Q 334 129 338 125" stroke={NAVY} strokeWidth="1.8" fill="none" strokeLinecap="round" />
          <path d="M 322 140 L 306 148" stroke="#2FA84F" strokeWidth="8" strokeLinecap="round" />
          <circle cx="304" cy="149" r="5" fill="#C97E4A" />
        </g>
        <g transform="translate(312,104)">
          <g className="tb dv29-door-open">
            <rect x="0" y="0" width="38" height="62" rx="3" fill={NAVY} />
            <rect x="7" y="8" width="24" height="20" rx="2" fill="#1D4066" />
            <circle cx="31" cy="34" r="3.2" fill="#FFC53D" />
          </g>
        </g>
        <rect x="306" y="166" width="50" height="6" rx="2" fill="#D9C7A7" />
      </g>
      <g transform="translate(-118,26) scale(0.86) rotate(-3 215 152)">
        <Wheel cx={155} cy={152} spin={false} />
        <Wheel cx={275} cy={152} spin={false} />
        <BikeFrame withBox={false} />
        <circle cx="208" cy="148" r="9.5" fill="none" stroke={NAVY} strokeWidth="3.4" />
        <line x1="198" y1="158" x2="218" y2="138" stroke={NAVY} strokeWidth="4" strokeLinecap="round" />
        <line x1="168" y1="150" x2="158" y2="178" stroke={NAVY} strokeWidth="3.6" strokeLinecap="round" />
      </g>
      <g className="dv29-rider-walk">
        <g className="dv29-leg-l" style={{ transformOrigin: '200px 138px' }}>
          <path d="M 200 138 L 196 176" stroke={NAVY} strokeWidth="11" strokeLinecap="round" />
          <path d="M 188 178 h20" stroke={NAVY} strokeWidth="6" strokeLinecap="round" />
        </g>
        <g className="dv29-leg-r" style={{ transformOrigin: '212px 138px' }}>
          <path d="M 212 138 L 214 176" stroke={NAVY} strokeWidth="11" strokeLinecap="round" />
          <path d="M 206 178 h20" stroke={NAVY} strokeWidth="6" strokeLinecap="round" />
        </g>
        <path d="M 192 142 L 195 104 Q 196 92 207 92 Q 218 92 219 104 L 220 142 Z" fill={NAVY} />
        <rect x="198" y="106" width="17" height="28" rx="3" fill="#FFF3E2" opacity="0.9" />
        <g className="dv29-arm-down" style={{ transformOrigin: '216px 108px' }}>
          <path d="M 216 108 L 238 124" stroke={NAVY} strokeWidth="10" strokeLinecap="round" />
          <circle cx="240" cy="126" r="6" fill={SKIN} />
        </g>
        <Head x={207} y={76} r={15} />
      </g>
      <g className="dv29-box-move">
        <ParcelBox x={214} y={112} w={46} h={34} />
      </g>
      {CONFETTI.map((e, n) => (
        <rect
          key={n}
          className="tb dv29-confetti"
          x={e.x}
          y="-14"
          width={e.w}
          height={e.w * 0.55}
          rx="1.4"
          fill={e.c}
          style={{ animationDuration: `${e.d}s`, animationDelay: `${e.delay}s`, transformOrigin: '50% 50%' }}
        />
      ))}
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
    <div className="dv29-steps" aria-hidden>
      {TRACK_STEPS.map(([key, label], i) => (
        <div key={key} className={'dv29-step' + (i < now ? ' done' : i === now ? ' now' : '')}>
          <div className="dv29-step-dot">{i < now ? '✓' : ''}</div>
          <span className="dv29-step-label">{label}</span>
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

  const scenes = {
    new: { scene: <SceneNew />, text: 'অর্ডার পেয়েছি, একটু অপেক্ষা করুন' },
    confirmed: { scene: <SceneConfirmed />, text: 'কনফার্ম হয়েছে, প্যাকিং শুরু হচ্ছে' },
    packing: { scene: <ScenePacking />, text: 'প্যাকিং হচ্ছে, একটু অপেক্ষা করুন' },
    out_for_delivery: { scene: <SceneWay />, text: message },
    delivered: { scene: <SceneDelivered />, text: 'পৌঁছে গেছে! ধন্যবাদ' },
  }
  const current = scenes[status]
  if (!current) return null

  return (
    <>
      <TrackingStyles />
      <div className="dv29-track">
        <div className="dv29-scene">
          <div className="dv29-scene-enter" key={status}>{current.scene}</div>
        </div>
        <p className="dv29-track-text" key={'msg-' + status}>{current.text}</p>
        <TrackSteps status={status} />
      </div>
    </>
  )
}
