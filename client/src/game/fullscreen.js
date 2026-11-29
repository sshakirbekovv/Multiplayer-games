// Fullscreen + landscape helpers for phones.
//
// Browsers only allow fullscreen from a user gesture (on Android: a tap that
// ends, i.e. pointerup / click). So the game asks for it on the tap that
// starts a match, and again on the first tap after the phone is turned to
// landscape. iPhone Safari has no fullscreen for pages at all: there the game
// fills the viewport, and the menu suggests "Add to Home Screen" (the page
// then opens without browser bars thanks to apple-mobile-web-app-capable).
import { useEffect, useState } from 'react';

const doc = typeof document !== 'undefined' ? document : null;

// Phones and tablets. Some Android phones report a "fine" pointer, so a
// touch screen without hover counts too.
export const TOUCH_QUERY = '(pointer: coarse), (hover: none) and (any-pointer: coarse)';
export function isTouchDevice() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia(TOUCH_QUERY).matches || (window.matchMedia('(hover: none)').matches && navigator.maxTouchPoints > 0);
}

// Live fullscreen / orientation state for the UI.
export function useScreenState() {
  const get = () => ({
    fullscreen: isFullscreen(),
    landscape: typeof window !== 'undefined' && window.innerWidth > window.innerHeight,
  });
  const [st, setSt] = useState(get);
  useEffect(() => {
    const upd = () => setSt(get());
    const off = onFullscreenChange(upd);
    window.addEventListener('resize', upd);
    window.addEventListener('orientationchange', upd);
    return () => {
      off();
      window.removeEventListener('resize', upd);
      window.removeEventListener('orientationchange', upd);
    };
  }, []);
  return st;
}

export function canFullscreen() {
  return !!(doc && (doc.fullscreenEnabled || doc.webkitFullscreenEnabled));
}

export function isFullscreen() {
  return !!(doc && (doc.fullscreenElement || doc.webkitFullscreenElement));
}

export function isStandalone() {
  if (typeof window === 'undefined') return false;
  return !!(window.navigator.standalone || (window.matchMedia && window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches));
}

export function isIOS() {
  if (typeof navigator === 'undefined') return false;
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function lockLandscape() {
  const o = typeof screen !== 'undefined' && screen.orientation;
  if (o && o.lock) o.lock('landscape').catch(() => {});
}

// Resolves true when the page is (now) fullscreen.
export function enterFullscreen() {
  if (!canFullscreen()) return Promise.resolve(false);
  if (isFullscreen()) {
    lockLandscape();
    return Promise.resolve(true);
  }
  const el = doc.documentElement;
  try {
    const req = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen && el.webkitRequestFullscreen();
    return Promise.resolve(req)
      .then(() => {
        lockLandscape();
        return isFullscreen();
      })
      .catch(() => false);
  } catch {
    return Promise.resolve(false);
  }
}

export function exitFullscreen() {
  if (!isFullscreen()) return;
  try {
    const o = typeof screen !== 'undefined' && screen.orientation;
    if (o && o.unlock) o.unlock();
    const p = doc.exitFullscreen ? doc.exitFullscreen() : doc.webkitExitFullscreen && doc.webkitExitFullscreen();
    if (p && p.catch) p.catch(() => {});
  } catch {
    /* ignore */
  }
}

export function onFullscreenChange(fn) {
  if (!doc) return () => {};
  doc.addEventListener('fullscreenchange', fn);
  doc.addEventListener('webkitfullscreenchange', fn);
  return () => {
    doc.removeEventListener('fullscreenchange', fn);
    doc.removeEventListener('webkitfullscreenchange', fn);
  };
}

// While `active`: go fullscreen right away (works when we got here from a tap),
// otherwise on the next tap; after the player leaves fullscreen themselves,
// wait until they turn the phone to landscape again. Leaving the game screen
// exits the fullscreen this hook entered.
export function useAutoFullscreen(active) {
  useEffect(() => {
    if (!active || !canFullscreen()) return undefined;
    let armed = true;
    // Already fullscreen here means the "В бой!" tap did it for us.
    let entered = isFullscreen();
    const go = () => {
      if (!armed || isFullscreen()) return;
      enterFullscreen().then((ok) => {
        if (ok) entered = true;
      });
    };
    const offFs = onFullscreenChange(() => {
      if (!isFullscreen()) armed = false;
    });
    const mq = window.matchMedia('(orientation: landscape)');
    const onOrient = () => {
      if (mq.matches) armed = true;
    };
    go();
    // pointerup / touchend count as a user gesture for touch; pointerdown does not.
    window.addEventListener('pointerup', go, true);
    window.addEventListener('touchend', go, true);
    if (mq.addEventListener) mq.addEventListener('change', onOrient);
    else if (mq.addListener) mq.addListener(onOrient);
    return () => {
      offFs();
      window.removeEventListener('pointerup', go, true);
      window.removeEventListener('touchend', go, true);
      if (mq.removeEventListener) mq.removeEventListener('change', onOrient);
      else if (mq.removeListener) mq.removeListener(onOrient);
      if (entered) exitFullscreen();
    };
  }, [active]);
}
