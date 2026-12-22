import { useCallback, useEffect, useRef, useState } from 'react';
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
const STORAGE_KEY = 'duare-intro-seen';

function getGreeting() {
  const hour = new Date().getHours();
  const rule = GREETING_RULES.find(
    (item) => hour >= item.from && hour < item.to
  );
  return rule ? rule.text : NIGHT_GREETING;
}

function readSeen() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveSeen() {
  try {
    window.localStorage.setItem(STORAGE_KEY, '1');
  } catch {
    // মনে রাখা না গেলে শুধু এইবারই চলবে, সাইট ভাঙবে না।
  }
}

function isForcedByUrl() {
  try {
    return new URLSearchParams(window.location.search).get('intro') === '1';
  } catch {
    return false;
  }
}

function isTrackingPage() {
  return window.location.hash.startsWith('#/track/');
}

// index.html-এর splash এখনো পর্দায় আছে কিনা দেখা হয়। splash বদলানো হয় না।
function findSplash() {
  const known = document.querySelector(
    '#duare-splash, #splash, .duare-splash, [data-duare-splash]'
  );
  if (known) return known;

  return (
    Array.from(document.body?.children || []).find((element) => {
      if (
        element.id === 'root' ||
        element.tagName === 'SCRIPT' ||
        element.tagName === 'STYLE' ||
        element.tagName === 'LINK'
      ) {
        return false;
      }
      const style = window.getComputedStyle(element);
      return (
        style.position === 'fixed' &&
        style.display !== 'none' &&
        style.visibility !== 'hidden' &&
        Number(style.opacity || 1) > 0.05
      );
    }) || null
  );
}

function splashIsGone() {
  const splash = findSplash();
  if (!splash) return true;
  const style = window.getComputedStyle(splash);
  return (
    style.display === 'none' ||
    style.visibility === 'hidden' ||
    Number(style.opacity || 1) <= 0.05
  );
}

export default function Intro() {
  const [visible, setVisible] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [greeting] = useState(getGreeting);
  const [reducedMotion] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  // waiting = splash-এর জন্য অপেক্ষা, playing = চলছে
  // leaving = মিলিয়ে যাচ্ছে, done = শেষ
  const phaseRef = useRef('waiting');
  const forcedRef = useRef(false);
  const timersRef = useRef([]);

  const finish = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    phaseRef.current = 'leaving';

    // ?intro=1 দিয়ে জোর করে চালালে মনে রাখা হবে না।
    if (!forcedRef.current) saveSeen();

    setLeaving(true);
    timersRef.current.push(
      window.setTimeout(
        () => {
          phaseRef.current = 'done';
          setVisible(false);
        },
        reducedMotion ? 180 : 450
      )
    );
  }, [reducedMotion]);

  const start = useCallback(() => {
    if (phaseRef.current !== 'waiting') return;
    phaseRef.current = 'playing';
    setVisible(true);

    timersRef.current.push(
      window.setTimeout(finish, reducedMotion ? 500 : 3050)
    );
  }, [finish, reducedMotion]);

  useEffect(() => {
    if (phaseRef.current === 'done') return undefined;

    // ট্র্যাকিং পেজে intro চলবে না, আর মনে রাখা মানও বদলাবে না।
    if (isTrackingPage()) {
      phaseRef.current = 'done';
      return undefined;
    }

    forcedRef.current = isForcedByUrl();

    if (!forcedRef.current && readSeen()) {
      phaseRef.current = 'done';
      return undefined;
    }

    let cancelled = false;
    let pollId = null;
    let hideCalledAt = 0;
    const originalHideSplash = window.__duareHideSplash;
    let wrappedHideSplash = null;

    const stopWaiting = () => {
      if (pollId !== null) {
        window.clearInterval(pollId);
        pollId = null;
      }
      if (
        wrappedHideSplash &&
        window.__duareHideSplash === wrappedHideSplash
      ) {
        window.__duareHideSplash = originalHideSplash;
      }
    };

    const checkSplash = () => {
      if (cancelled) return;
      if (phaseRef.current !== 'waiting') {
        stopWaiting();
        return;
      }

      const hideFinishedLongAgo =
        hideCalledAt > 0 && Date.now() - hideCalledAt > 1500;

      if (splashIsGone() || hideFinishedLongAgo) {
        stopWaiting();
        start();
      }
    };

    // splash লুকানোর আসল কাজ আগের মতোই চলবে।
    // এখানে শুধু জানা হচ্ছে যে লুকানো শুরু হয়েছে।
    if (typeof originalHideSplash === 'function') {
      wrappedHideSplash = (...args) => {
        hideCalledAt = Date.now();
        const result = originalHideSplash.apply(window, args);
        window.setTimeout(checkSplash, 60);
        return result;
      };
      window.__duareHideSplash = wrappedHideSplash;
    }

    // intro চলার সময় Back চাপলে intro শেষ হবে।
    // নতুন history entry বানানো হয়নি।
    const onPopState = (event) => {
      if (phaseRef.current !== 'playing') return;
      event.stopImmediatePropagation();
      finish();
    };
    window.addEventListener('popstate', onPopState);

    pollId = window.setInterval(checkSplash, 80);
    checkSplash();

    return () => {
      cancelled = true;
      stopWaiting();
      window.removeEventListener('popstate', onPopState);
    };
  }, [finish, start]);

  if (!visible) return null;

  return (
    <div
      className={`duare-intro${leaving ? ' is-leaving' : ''}${
        reducedMotion ? ' is-reduced' : ''
      }`}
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
