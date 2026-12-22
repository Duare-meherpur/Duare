import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import './Intro.css';

// ===== শুভেচ্ছার সময় বদলাতে চাইলে শুধু এই জায়গাটা বদলাবেন =====
// from = শুরু ঘণ্টা, to = শেষ ঘণ্টার আগ পর্যন্ত
// যেমন: 5 থেকে 12 মানে ভোর ৫টা থেকে দুপুর ১২টার আগ পর্যন্ত
const GREETING_RULES = [
  { from: 5, to: 12, text: 'শুভ সকাল' },
  { from: 12, to: 15, text: 'শুভ দুপুর' },
  { from: 15, to: 18, text: 'শুভ বিকাল' },
  { from: 18, to: 20, text: 'শুভ সন্ধ্যা' },
];
const NIGHT_GREETING = 'শুভ রাত্রি';

function getGreeting() {
  const hour = new Date().getHours();
  const rule = GREETING_RULES.find(
    (item) => hour >= item.from && hour < item.to
  );
  return rule ? rule.text : NIGHT_GREETING;
}

function isTrackingPage() {
  try {
    return window.location.hash.startsWith('#/track/');
  } catch {
    return false;
  }
}

// Intro দেখানো হবে কি না, প্রথম আঁকার আগেই ঠিক হয়।
// তাই কোনো ফ্রেমে হোমপেজ আগে দেখা যায় না।
function shouldShowIntro() {
  return typeof window !== 'undefined' && !isTrackingPage();
}

export default function Intro() {
  const [visible, setVisible] = useState(shouldShowIntro);
  const [leaving, setLeaving] = useState(false);
  const [fontReady, setFontReady] = useState(false);
  const [greeting] = useState(getGreeting);
  const [reducedMotion] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  // covering = ক্রিম পর্দা ঢেকে আছে, ফন্টের জন্য অপেক্ষা
  // playing = দরজা/শুভেচ্ছা চলছে
  // waiting-catalog = শুভেচ্ছায় পণ্য লোডের জন্য অপেক্ষা
  // leaving = মিলিয়ে যাচ্ছে, done = শেষ
  const phaseRef = useRef(visible ? 'covering' : 'done');
  const timersRef = useRef([]);
  const catalogReadyRef = useRef(
    typeof window !== 'undefined' && window.__duareCatalogReady === true
  );

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const finish = useCallback(() => {
    if (phaseRef.current === 'leaving' || phaseRef.current === 'done') return;
    phaseRef.current = 'leaving';
    clearTimers();
    setLeaving(true);
    timersRef.current.push(
      window.setTimeout(
        () => {
          phaseRef.current = 'done';
          setVisible(false);
        },
        reducedMotion ? 180 : 400
      )
    );
  }, [clearTimers, reducedMotion]);

  const startAnimation = useCallback(() => {
    if (phaseRef.current !== 'covering') return;
    phaseRef.current = 'playing';
    setFontReady(true);

    timersRef.current.push(
      // আগের সময়ই: ২.৫৫ সেকেন্ডে মিলাতে শুরু।
      // পণ্য তখনও না এলে শুভেচ্ছা-পর্দায় অপেক্ষা করবে।
      window.setTimeout(
        () => {
          if (catalogReadyRef.current) {
            finish();
          } else if (phaseRef.current === 'playing') {
            phaseRef.current = 'waiting-catalog';
          }
        },
        reducedMotion ? 500 : 2550
      )
    );

    timersRef.current.push(
      // সর্বোচ্চ ৬ সেকেন্ড। তারপর ত্রুটির পর্দা থাকলে সেটাই দেখা যাবে।
      window.setTimeout(finish, 6000)
    );
  }, [finish, reducedMotion]);

  // পর্দা ঢাকা থাকা অবস্থায় নিচের পেজ ট্যাপ/স্ক্রলে সাড়া দেবে না।
  // Back চাপলে intro শেষ হবে, নতুন history entry বানানো হয়নি।
  useLayoutEffect(() => {
    if (!visible) return undefined;

    const previousHtmlOverflow = document.documentElement.style.overflow;
    const previousBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';

    const onCatalogReady = () => {
      catalogReadyRef.current = true;
      if (phaseRef.current === 'waiting-catalog') finish();
    };
    if (window.__duareCatalogReady === true) catalogReadyRef.current = true;
    window.addEventListener('duare:catalog-ready', onCatalogReady);

    const onPopState = (event) => {
      if (
        phaseRef.current !== 'covering' &&
        phaseRef.current !== 'playing' &&
        phaseRef.current !== 'waiting-catalog'
      ) {
        return;
      }
      event.stopImmediatePropagation();
      event.stopPropagation();
      finish();
    };
    window.addEventListener('popstate', onPopState, true);

    return () => {
      document.documentElement.style.overflow = previousHtmlOverflow;
      document.body.style.overflow = previousBodyOverflow;
      window.removeEventListener('duare:catalog-ready', onCatalogReady);
      window.removeEventListener('popstate', onPopState, true);
    };
  }, [visible, finish]);

  // দরজা নড়ার আগে ফন্টের জন্য সর্বোচ্চ ৭০০ মিলিসেকেন্ড অপেক্ষা।
  // তখনও ক্রিম পর্দা পুরো ঢেকে থাকে, তাই ফাঁকা বা হোমপেজ দেখা যায় না।
  useEffect(() => {
    if (!visible) return undefined;
    if (phaseRef.current === 'done' || phaseRef.current === 'leaving') {
      return undefined;
    }

    let cancelled = false;
    let fontTimer = null;

    const go = () => {
      if (cancelled) return;
      if (fontTimer !== null) window.clearTimeout(fontTimer);
      startAnimation();
    };

    if (reducedMotion) {
      go();
    } else if (
      typeof document !== 'undefined' &&
      document.fonts &&
      document.fonts.ready &&
      typeof document.fonts.ready.then === 'function'
    ) {
      fontTimer = window.setTimeout(go, 700);
      document.fonts.ready.then(go).catch(go);
    } else {
      go();
    }

    return () => {
      cancelled = true;
      if (fontTimer !== null) window.clearTimeout(fontTimer);
      clearTimers();
      if (
        phaseRef.current === 'playing' ||
        phaseRef.current === 'waiting-catalog'
      ) {
        phaseRef.current = 'covering';
        setFontReady(false);
      }
    };
  }, [visible, reducedMotion, startAnimation, clearTimers]);

  if (!visible) return null;

  return (
    <div
      className={`duare-intro${leaving ? ' is-leaving' : ''}${
        reducedMotion ? ' is-reduced' : ''
      }${!fontReady && !reducedMotion ? ' is-font-waiting' : ''}`}
      role="dialog"
      aria-label="DUARE-তে স্বাগতম"
      onClick={finish}
    >
      <button
        type="button"
        className="duare-intro-skip"
        aria-label="Intro এড়িয়ে হোমপেজে যান"
        onClick={(event) => {
          event.stopPropagation();
          finish();
        }}
      >
        এড়িয়ে যান
      </button>

      {!reducedMotion && (
        <div className="duare-intro-scene" aria-hidden="true">
          <div className="duare-intro-brand">DUARE</div>

          <div className="duare-intro-door">
            <div className="duare-intro-light">
              <span className="duare-intro-basket">🧺</span>
            </div>
            <div className="duare-intro-panel is-left">
              <span className="duare-intro-handle" />
            </div>
            <div className="duare-intro-panel is-right">
              <span className="duare-intro-handle" />
            </div>
          </div>

          <div className="duare-intro-tagline">আপনার দুয়ারে</div>
        </div>
      )}

      <div className="duare-intro-greeting">
        <p className="duare-intro-salam">আসসালামু আলাইকুম</p>
        <h2>{greeting}</h2>
        <p className="duare-intro-question">এখন কী লাগবে?</p>
        <button
          type="button"
          className="duare-intro-cta"
          aria-label="হোমপেজে যান, দেখি কী আছে"
          onClick={(event) => {
            event.stopPropagation();
            finish();
          }}
        >
          দেখি কী আছে
        </button>
      </div>
    </div>
  );
}
