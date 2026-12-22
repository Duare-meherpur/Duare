import { useEffect, useRef, useState } from "react";

/* ============================================================
   DUARE intro
   বদলাতে চাইলে শুধু নিচের INTRO_CONFIG অংশটা বদলাবেন।
   ছবির ফাইলগুলো থাকবে public ফোল্ডারে।
   ============================================================ */

const NIGHT_ITEMS = [
  { src: "duare-intro-covered.webp", alt: "ঢাকনা দেওয়া গরম খাবারের থালা", w: 56 },
  { src: "duare-intro-lamp.webp", alt: "ছোট বাতি", w: 34 },
];

const INTRO_CONFIG = {
  // প্রথমবার দেখানোর পর এই নামে মনে রাখা হয়
  seenKey: "duare_intro_seen_v2",
  totalMs: 4500,

  scenes: {
    // সকাল ৫টা থেকে দুপুর ১২টা
    sokal: {
      from: 5,
      to: 12,
      greeting: "শুভ সকাল",
      items: [
        { src: "duare-intro-milk.webp", alt: "দুধের বোতল", w: 23 },
        { src: "duare-intro-bread.webp", alt: "পাউরুটি", w: 37 },
        { src: "duare-intro-egg.webp", alt: "ডিমের বাটি", w: 37 },
      ],
    },
    // দুপুর ১২টা থেকে বিকাল ৩টা
    dupur: {
      from: 12,
      to: 15,
      greeting: "শুভ দুপুর",
      items: [
        { src: "duare-intro-rice.webp", alt: "ভাতের বাটি", w: 47, steam: true },
        { src: "duare-intro-dal.webp", alt: "ডালের বাটি", w: 47 },
      ],
    },
    // বিকাল ৩টা থেকে সন্ধ্যা ৬টা
    bikal: {
      from: 15,
      to: 18,
      greeting: "শুভ বিকাল",
      items: [
        { tea: true, alt: "চায়ের কাপ", w: 42, steam: true },
        { src: "duare-intro-snack.webp", alt: "প্লেটে নাস্তা", w: 54 },
      ],
    },
    // সন্ধ্যা ৬টা থেকে রাত ৮টা
    sondha: { from: 18, to: 20, greeting: "শুভ সন্ধ্যা", items: NIGHT_ITEMS },
    // রাত ৮টা থেকে ভোর ৫টা
    rat: { from: 20, to: 5, greeting: "শুভ রাত", items: NIGHT_ITEMS },
  },
};

function sceneForHour(hour) {
  for (const [key, scene] of Object.entries(INTRO_CONFIG.scenes)) {
    const inside =
      scene.from <= scene.to
        ? hour >= scene.from && hour < scene.to
        : hour >= scene.from || hour < scene.to;
    if (inside) return key;
  }
  return "sokal";
}

function decide() {
  if (typeof window === "undefined") {
    return { show: false, sceneKey: "sokal", forced: false };
  }
  const params = new URLSearchParams(window.location.search);
  const forcedRaw = (params.get("intro") || "").toLowerCase();
  const currentKey = sceneForHour(new Date().getHours());

  // অ্যাডমিনে intro কখনো নয়
  const where = window.location.pathname + window.location.hash + window.location.search;
  if (/(^|[\/#?&=_-])admin(panel)?([\/#?&=_-]|$)/i.test(where)) {
    return { show: false, sceneKey: currentKey, forced: false };
  }

  // পরীক্ষার জন্য: ?intro=sokal / dupur / bikal / sondha / rat / 1
  if (forcedRaw) {
    const sceneKey =
      forcedRaw === "1" || forcedRaw === "true"
        ? currentKey
        : INTRO_CONFIG.scenes[forcedRaw]
          ? forcedRaw
          : currentKey;
    return { show: true, sceneKey, forced: true };
  }

  let seen = false;
  try {
    seen = window.localStorage.getItem(INTRO_CONFIG.seenKey) === "1";
  } catch {
    seen = false;
  }
  return { show: !seen, sceneKey: currentKey, forced: false };
}

function TeaCup() {
  return (
    <svg viewBox="0 0 200 165" role="img" aria-label="চায়ের কাপ" className="di-tea">
      <ellipse cx="100" cy="142" rx="82" ry="17" fill="#FFF4E5" stroke="#102A4A" strokeWidth="6" />
      <path d="M28 140a82 17 0 0 0 144 0" fill="none" stroke="#1F6B4A" strokeWidth="6" strokeLinecap="round" />
      <path
        d="M38 58h112l-8 58a18 18 0 0 1-18 16H64a18 18 0 0 1-18-16Z"
        fill="#FFF4E5"
        stroke="#102A4A"
        strokeWidth="6"
        strokeLinejoin="round"
      />
      <path d="M150 70h10a22 22 0 0 1 0 44h-14" fill="none" stroke="#102A4A" strokeWidth="7" strokeLinecap="round" />
      <ellipse cx="94" cy="58" rx="56" ry="13" fill="#C2410C" stroke="#102A4A" strokeWidth="6" />
      <ellipse cx="94" cy="56" rx="38" ry="7" fill="#FDBA74" />
      <path d="M44 92h100l-3 20H47Z" fill="#1F6B4A" />
      <path d="M47 112h94l-2 14H49Z" fill="#FDBA74" />
    </svg>
  );
}

function Steam({ delay }) {
  return (
    <svg
      className="di-steam"
      viewBox="0 0 48 40"
      aria-hidden="true"
      style={{ "--steam-delay": delay + "s" }}
    >
      <path d="M15 38c-6-7 6-11 0-19-5-6 3-10 1-16" />
      <path d="M33 38c-6-7 6-11 0-19-5-6 3-10 1-16" />
    </svg>
  );
}

export function Intro(props = {}) {
  const [decision] = useState(decide);
  const [visible, setVisible] = useState(decision.show);
  const [reduced] = useState(
    () =>
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
  const finishedRef = useRef(false);
  const notifiedRef = useRef(false);

  // App.jsx যেই নামেই শেষ করার কাজটা দিক, সেটাই ডাকা হবে
  const callbackPairs = [
    [props.onDone, false],
    [props.onFinish, false],
    [props.onClose, false],
    [props.onComplete, false],
    [props.onSkip, false],
    [props.onHide, false],
    [props.closeIntro, false],
    [props.hideIntro, false],
    [props.setShowIntro, false],
    [props.setIntroVisible, false],
    [props.setIntroDone, true],
  ];
  const found = callbackPairs.find(([fn]) => typeof fn === "function");
  const callbackRef = useRef(null);
  callbackRef.current = found || null;

  const notify = () => {
    if (notifiedRef.current) return;
    notifiedRef.current = true;
    const pair = callbackRef.current;
    if (pair) pair[0](pair[1]);
  };

  const finish = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    try {
      window.localStorage.setItem(INTRO_CONFIG.seenKey, "1");
    } catch {
      /* মনে রাখা না গেলেও intro বন্ধ হবে */
    }
    // ঠিকানা থেকে ?intro=... সরিয়ে দেওয়া হয়, যাতে রিলোডে আবার না আসে
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has("intro")) {
        url.searchParams.delete("intro");
        window.history.replaceState(null, "", url.pathname + url.search + url.hash);
      }
    } catch {
      /* ঠিকানা বদলানো না গেলেও সমস্যা নেই */
    }
    setVisible(false);
    notify();
  };
  const finishRef = useRef(finish);
  finishRef.current = finish;

  // আগে দেখা হয়ে গেলে বা অ্যাডমিন হলে, App-কে জানিয়ে দেওয়া হয়
  useEffect(() => {
    if (!decision.show) notify();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [decision.show]);

  useEffect(() => {
    if (!visible) return undefined;
    const timer = window.setTimeout(
      () => finishRef.current(),
      reduced ? 2400 : INTRO_CONFIG.totalMs
    );
    const onKey = (event) => {
      if (event.key === "Escape") finishRef.current();
    };
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = oldOverflow;
    };
  }, [visible, reduced]);

  if (!visible) return null;

  const scene = INTRO_CONFIG.scenes[decision.sceneKey];
  const base = (import.meta.env && import.meta.env.BASE_URL) || "/";
  const baseWithSlash = base.endsWith("/") ? base : base + "/";

  return (
    <div
      className={"di-root" + (reduced ? " di-reduced" : "")}
      role="dialog"
      aria-modal="true"
      aria-label="Duare"
      onClick={() => finishRef.current()}
    >
      <style>{CSS}</style>

      <button
        type="button"
        className="di-skip"
        onClick={(event) => {
          event.stopPropagation();
          finishRef.current();
        }}
      >
        এড়িয়ে যান
      </button>

      <div className="di-stage">
        <div className="di-bubbles" aria-hidden="true">
          <div className="di-bubble di-bubble-ke">কে?</div>
          <div className="di-bubble di-bubble-duare">
            আমি <strong>Duare</strong>, আপনার জিনিস নিয়ে এসেছি
          </div>
        </div>

        <div className="di-door-scene" aria-hidden="true">
          <div className="di-door-wrap">
            <div className="di-door">
              <div className="di-inside">
                <div className="di-glow" />
                <div className="di-items">
                  {scene.items.map((item, index) => (
                    <div
                      key={item.alt}
                      className="di-item"
                      style={{
                        flexBasis: item.w + "%",
                        animationDelay: 2.5 + index * 0.15 + "s",
                      }}
                    >
                      {item.steam ? <Steam delay={2.95 + index * 0.15} /> : null}
                      {item.tea ? (
                        <TeaCup />
                      ) : (
                        <img
                          src={baseWithSlash + item.src}
                          alt={item.alt}
                          loading="eager"
                          decoding="async"
                          draggable="false"
                        />
                      )}
                    </div>
                  ))}
                </div>
                <div className="di-floor" />
              </div>
              <div className="di-panel di-panel-left">
                <span className="di-knob" />
              </div>
              <div className="di-panel di-panel-right">
                <span className="di-knob" />
              </div>
            </div>
          </div>
        </div>

        <div className="di-greeting">
          <p className="di-salam">আসসালামু আলাইকুম</p>
          <h1>{scene.greeting}</h1>
          <p className="di-ask">এখন কী লাগবে?</p>
        </div>
      </div>
    </div>
  );
}

export default Intro;

const CSS = `
.di-root{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;overflow:hidden;background:#FFF4E5;color:#102A4A;font-family:inherit;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.di-skip{position:absolute;top:max(16px,env(safe-area-inset-top));right:16px;z-index:5;border:2px solid #102A4A;border-radius:999px;background:#FFF4E5;color:#102A4A;padding:8px 16px;font:inherit;font-weight:700;font-size:15px;cursor:pointer}
.di-stage{position:relative;width:min(92vw,420px);height:min(88dvh,640px);display:flex;flex-direction:column;align-items:center;justify-content:center}
.di-bubbles{position:relative;width:100%;height:122px;flex:0 0 122px}
.di-bubble{position:absolute;opacity:0;border:3px solid #102A4A;font-weight:700;line-height:1.35;will-change:transform,opacity}
.di-bubble-ke{left:8%;top:0;background:#102A4A;color:#FFF4E5;border-radius:20px 20px 20px 6px;padding:8px 18px;font-size:20px;animation:di-bubble-ke 2.3s ease .4s both}
.di-bubble-duare{right:2%;top:52px;max-width:82%;background:#FDBA74;color:#102A4A;border-radius:20px 20px 6px 20px;padding:10px 16px;font-size:17px;text-align:center;animation:di-bubble-duare 1.8s ease 1s both}
.di-bubble-duare strong{color:#C2410C}
.di-door-scene{animation:di-door-fade 1s ease 3.2s both;will-change:transform,opacity}
.di-door-wrap{animation:di-knock .7s ease both}
.di-door{position:relative;width:min(68vw,300px);aspect-ratio:.82;overflow:hidden;background:#FFE2B8;border:5px solid #102A4A;border-radius:160px 160px 24px 24px;box-shadow:0 14px 0 rgba(16,42,74,.08)}
.di-inside{position:absolute;inset:0}
.di-glow{position:absolute;left:9%;top:10%;width:82%;aspect-ratio:1;border-radius:50%;background:#FFF4E5;opacity:.92}
.di-floor{position:absolute;left:0;right:0;bottom:0;height:17%;background:#FDBA74;border-top:4px solid #102A4A}
.di-items{position:absolute;left:5%;right:5%;bottom:11%;display:flex;align-items:flex-end;justify-content:center;gap:3%}
.di-item{position:relative;flex-grow:0;flex-shrink:1;opacity:0;animation:di-item-pop .55s cubic-bezier(.2,.9,.3,1.2) both;will-change:transform,opacity}
.di-item img,.di-tea{display:block;width:100%;height:auto;max-height:168px;object-fit:contain}
.di-steam{position:absolute;left:50%;top:-38px;width:46px;height:38px;transform:translateX(-50%);overflow:visible;pointer-events:none}
.di-steam path{fill:none;stroke:#102A4A;stroke-width:4;stroke-linecap:round;opacity:0;transform-box:fill-box;animation:di-steam 1.15s ease-in-out var(--steam-delay,2.95s) 2 both}
.di-panel{position:absolute;top:0;bottom:0;width:50.5%;background:#102A4A;will-change:transform}
.di-panel::before{content:"";position:absolute;top:34px;bottom:34px;left:16px;right:16px;border:3px solid #FDBA74;opacity:.9}
.di-panel-left{left:0;border-right:2px solid #FDBA74;animation:di-open-left .9s cubic-bezier(.65,0,.25,1) 2s both}
.di-panel-left::before{border-radius:120px 14px 14px 14px}
.di-panel-right{right:0;animation:di-open-right .9s cubic-bezier(.65,0,.25,1) 2s both}
.di-panel-right::before{border-radius:14px 120px 14px 14px}
.di-knob{position:absolute;top:52%;width:17px;height:17px;border-radius:50%;background:#FDBA74;border:3px solid #0A1D33}
.di-panel-left .di-knob{right:12px}
.di-panel-right .di-knob{left:12px}
.di-greeting{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;pointer-events:none;opacity:0;padding:0 16px;animation:di-greeting .85s ease 3.25s both;will-change:transform,opacity}
.di-salam{margin:0;color:#1F6B4A;font-size:21px;font-weight:800}
.di-greeting h1{margin:8px 0 16px;color:#102A4A;font-size:clamp(36px,10vw,48px);line-height:1.15}
.di-ask{margin:0;background:#FDBA74;border:3px solid #102A4A;border-radius:999px;color:#102A4A;padding:9px 22px;font-size:19px;font-weight:800}
@keyframes di-knock{0%,100%{transform:translateX(0)}14%{transform:translateX(-3px) rotate(-.4deg)}28%{transform:translateX(2px)}42%{transform:translateX(0)}58%{transform:translateX(-3px) rotate(-.4deg)}72%{transform:translateX(2px)}86%{transform:translateX(0)}}
@keyframes di-bubble-ke{0%{opacity:0;transform:translateY(10px) scale(.96)}18%,78%{opacity:1;transform:translateY(0) scale(1)}100%{opacity:0;transform:translateY(-6px) scale(.98)}}
@keyframes di-bubble-duare{0%{opacity:0;transform:translateY(12px) scale(.96)}20%,76%{opacity:1;transform:translateY(0) scale(1)}100%{opacity:0;transform:translateY(-6px) scale(.98)}}
@keyframes di-open-left{from{transform:translateX(0)}to{transform:translateX(-103%)}}
@keyframes di-open-right{from{transform:translateX(0)}to{transform:translateX(103%)}}
@keyframes di-item-pop{0%{opacity:0;transform:translateY(28px) scale(.9)}60%{opacity:1;transform:translateY(-7px) scale(1.03)}100%{opacity:1;transform:translateY(0) scale(1)}}
@keyframes di-steam{0%{opacity:0;transform:translateY(6px)}35%{opacity:.7}100%{opacity:0;transform:translateY(-8px)}}
@keyframes di-door-fade{from{opacity:1;transform:translateY(0) scale(1)}to{opacity:0;transform:translateY(6px) scale(.97)}}
@keyframes di-greeting{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
.di-reduced .di-bubbles{display:none}
.di-reduced .di-stage{height:auto}
.di-reduced .di-door-scene,.di-reduced .di-door-wrap,.di-reduced .di-panel,.di-reduced .di-item,.di-reduced .di-greeting{animation:none}
.di-reduced .di-panel-left{transform:translateX(-103%)}
.di-reduced .di-panel-right{transform:translateX(103%)}
.di-reduced .di-item{opacity:1;transform:none}
.di-reduced .di-steam{display:none}
.di-reduced .di-greeting{position:relative;inset:auto;order:-1;opacity:1;transform:none;margin-bottom:22px}
@media (prefers-reduced-motion:reduce){
.di-root .di-bubble,.di-root .di-door-wrap,.di-root .di-panel,.di-root .di-item,.di-root .di-door-scene,.di-root .di-greeting,.di-root .di-steam path{animation:none}
.di-root .di-bubble{opacity:0}
.di-root .di-panel-left{transform:translateX(-103%)}
.di-root .di-panel-right{transform:translateX(103%)}
.di-root .di-item{opacity:1;transform:none}
.di-root .di-door-scene{opacity:0}
.di-root .di-greeting{opacity:1;transform:none}
.di-root.di-reduced .di-door-scene{opacity:1}
}
`;
