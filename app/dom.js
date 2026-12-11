// Safe DOM building for the product pages (help, settings, changelog, onboarding, network notices).
// Text always goes in through textContent, never innerHTML, so nothing a user or a data file holds can become markup.
// h('p', { class: 'x', onclick: fn }, 'text', child) -> element. Attribute values are set with setAttribute.
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;  // static, trusted markup only (icons written in this codebase)
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof window.Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
