// Malý pomocník na tvorbu prvků. Texty se vkládají bezpečně (nikdy jako HTML).
export function el(tag, props = {}, ...kids) {
  const [name, ...cls] = tag.split('.'), e = document.createElement(name || 'div');
  if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (k === 'on') { if (v) e.classList.add('on'); } else if (k === 'class') { if (v) e.classList.add(...v.split(' ')); }
    else if (k === 'vars') for (const c in v) e.style.setProperty(c, v[c]);
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e) e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}
export const btn = (text, onclick, props = {}) => el('button.btn', { type: 'button', onclick, ...props }, text);
