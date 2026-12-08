// Reference-counted body scroll lock for PC & Mobile (iOS/Android)
// Prevents background page scrolling or touch-dragging while a modal, drawer, or lightbox is open.
let lockCount = 0;
let savedScrollY = 0;

export function lockBodyScroll() {
  if (typeof window === 'undefined') return;
  if (lockCount === 0) {
    savedScrollY = window.scrollY || window.pageYOffset || 0;
    const html = document.documentElement;
    const body = document.body;
    html.classList.add('scroll-locked');
    body.classList.add('scroll-locked');
    body.style.top = `-${savedScrollY}px`;
  }
  lockCount += 1;
}

export function unlockBodyScroll() {
  if (typeof window === 'undefined') return;
  if (lockCount <= 0) {
    lockCount = 0;
    return;
  }
  lockCount -= 1;
  if (lockCount === 0) {
    const html = document.documentElement;
    const body = document.body;
    html.classList.remove('scroll-locked');
    body.classList.remove('scroll-locked');
    const prevTop = body.style.top;
    body.style.top = '';
    const restoreY = prevTop ? Math.abs(parseInt(prevTop, 10)) : savedScrollY;
    window.scrollTo({ top: restoreY, left: 0, behavior: 'instant' });
  }
}
