// Znaky frakcí (vlastní kresba). Barva se bere z currentColor.
const SHAPES = {
  unie: `<path d="M32 6l5 20 9 6-9 6-5 20-5-20-9-6 9-6z" fill="currentColor"/><path d="M32 22l3.4 10L32 42l-3.4-10z" fill="#12171a"/>
    <path d="M20 26C14 19 8 17 1 17c2 4 4 6 8 8-3 0-5 0-7-1 2 5 6 7 10 8-2 1-4 1-6 0 3 5 8 6 14 4zM44 26c6-7 12-9 19-9-2 4-4 6-8 8 3 0 5 0 7-1-2 5-6 7-10 8 2 1 4 1 6 0-3 5-8 6-14 4z" fill="#f2f6fb"/>`,
  dynastie: `<circle cx="32" cy="32" r="28" fill="none" stroke="#d9ac3a" stroke-width="4"/>
    <path d="M45 15c-9-4-19-1-21 6-2 8 7 10 13 13 5 2 6 7 1 9-6 3-14 0-18-6 0 9 8 16 18 14 9-1 14-9 11-16-3-6-10-8-15-10-4-2-3-5 1-5 3 0 6 1 9 4l2-4 4 1-2-4 5-1-5-2z" fill="currentColor"/>
    <path d="M37 15l-3-6 7 4zM27 18l-6-3 3 6zM24 26l-6 1 5 3zM47 36l6-1-4 4zM45 45l5 2-6 1zM31 50l-1 6-3-6z" fill="#d9ac3a"/><circle cx="41" cy="18" r="1.6" fill="#12171a"/>`,
  duna: `<path d="M32 60c-4 0-7-4-7-10s2-9 2-13 2-8 5-8 5 4 5 8 2 7 2 13-3 10-7 10z" fill="currentColor"/>
    <path d="M32 29c-3-5-2-9 3-10 5 0 8-3 7-7-1-3-5-4-8-2l-1-6-5 6 5 4c2-2 4-2 4 0 0 1-1 1-3 1-8 1-10 8-7 15z" fill="#22b8ae"/>
    <path d="M25 40l-9-3-6 4M25 45l-10 1-5 6M27 51l-8 5-1 5M39 40l9-3 6 4M39 45l10 1 5 6M37 51l8 5 1 5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
    <path d="M27 34c-8 0-13-5-13-11-5 0-7-6-4-10 1 3 3 4 5 3 0-3-1-5-4-6 7-2 11 3 9 9 0 5 4 9 9 10zM37 34c8 0 13-5 13-11 5 0 7-6 4-10-1 3-3 4-5 3 0-3 1-5 4-6-7-2-11 3-9 9 0 5-4 9-9 10z" fill="currentColor"/>`,
  imperium: `<path d="M32 3l25 14v30L32 61 7 47V17z" fill="none" stroke="currentColor" stroke-width="4"/><path d="M14 23h36v7c-8 0-12 3-13 8l6 9H21l6-9c-1-4-4-6-9-6-2-3-4-5-4-9z" fill="currentColor"/><path d="M18 15h28v4H18z" fill="#8b9096"/>`,
};
export function emblem(f, cls = '') {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 64 64'); s.setAttribute('aria-hidden', 'true'); if (cls) s.setAttribute('class', cls);
  s.innerHTML = SHAPES[f]; return s; // pevné kresby výše, nikdy text od hráče
}
