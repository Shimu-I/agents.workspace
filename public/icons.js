// Simple line icons, drawn for this app.
const paths = {
  logo: '<circle cx="12" cy="7" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>',
  door: '<path d="M4 21h16M6 21V3h12v18"/><path d="M14.5 12v1"/>',
  chair: '<path d="M7 3h10v9H7zM5 9v6h14V9M12 15v4M8 21l4-2 4 2"/>',
  desk: '<rect x="6" y="4" width="12" height="8" rx="1"/><path d="M12 12v3M2 15h20M4 15v6M20 15v6"/>',
  screen: '<path d="M3 4h18M4 4v11h16V4M12 15v3M8 21l4-3 4 3M8 11l3-3 2 2 3-3"/>',
  cup: '<path d="M5 9h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM17 10h2a2 2 0 0 1 0 5h-2M9 3v3M13 3v3"/>',
  people: '<circle cx="12" cy="8" r="3"/><circle cx="5" cy="10" r="2"/><circle cx="19" cy="10" r="2"/><path d="M6.500 20a5.500 5.500 0 0 1 11 0M2 18a3.500 3.500 0 0 1 4-3.500M22 18a3.500 3.500 0 0 0-4-3.500"/>',
  dots: '<path d="M5 12h.01M12 12h.01M19 12h.01"/>',
  hand: '<path d="M7 12V6a1.500 1.500 0 0 1 3 0V4a1.500 1.500 0 0 1 3 0v1a1.500 1.500 0 0 1 3 0v2a1.500 1.500 0 0 1 3 0v7a7 7 0 0 1-7 7c-3 0-4.500-1.500-6-4l-2.500-4a1.500 1.500 0 0 1 2.500-1.500z"/>',
  leave: '<path d="M10 4H4v16h6M15 8l4 4-4 4M19 12H9"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11"/>',
  silent: '<path d="M4 9v6h4l5 4V5L8 9zM17 9.500l5 5M22 9.500l-5 5"/>',
  chart: '<path d="M4 20h16M7 17v-5M12 17V6M17 17V9"/>',
  history: '<path d="M4 5h16v11H11l-4 4v-4H4zM8 9h8M8 12h5"/>',
  board: '<path d="M8 4h8v3H8zM8 5H5v16h14V5h-3M9 13l2 2 4-4"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  send: '<path d="M4 12L20 4l-5 16-3.500-6.500z"/>',
  shake: '<path d="M2 7l4-1 5 2 3-1.500 4 .5 4-1M2 16l3 .5 5 4 2 0 6-4 4-.5M11 8l-3 4c1.500 1.500 3 1 4.500-1l5.500 5"/>',
  heart: '<path d="M12 20S3.500 14.500 3.500 9A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8.500 2c0 5.500-8.500 11-8.500 11z"/>',
  task: '<path d="M6 3h9l4 4v14H6zM12.500 10v7M9 13.500h7"/>',
  computer: '<rect x="3" y="4" width="18" height="12" rx="1.500"/><path d="M12 16v4M8 20h8M7 8h6M7 11h9"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  eye: '<path d="M2 12s4-6.500 10-6.500S22 12 22 12s-4 6.500-10 6.500S2 12 2 12z"/><circle cx="12" cy="12" r="2.800"/>',
  body: '<circle cx="12" cy="5" r="2.500"/><path d="M12 8v7M7 11l5-2 5 2M9 21l3-6 3 6"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>', down: '<path d="M5 9l7 7 7-7"/>', up: '<path d="M5 15l7-7 7 7"/>',
  chat: '<path d="M4 5h16v11H11l-4 4v-4H4z"/>',
  later: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>',
  retry: '<path d="M19 12a7 7 0 1 1-2-5l2 2M19 4v5h-5"/>', yes: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  call: '<path d="M6 17V11a6 6 0 0 1 12 0v6M4 17h16M10.500 20.500h3M12 3v2"/>',
  walk: '<circle cx="13" cy="4.500" r="2"/><path d="M13 8l-2 6 4 3 1 4M11 14l-4 7M12.500 9L8 11v3M13.500 9.500l4 3"/>',
  clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>', warn: '<path d="M12 4l9 16H3zM12 10v4M12 17v.5"/>', star: '<path d="M12 3.500l2.600 5.500 6 .8-4.400 4.200 1.100 6-5.300-2.900L6.700 20l1.100-6L3.400 9.800l6-.8z"/>',
  code: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>', tool: '<path d="M14.500 6.500a4 4 0 0 0-5 5L4 17l3 3 5.500-5.500a4 4 0 0 0 5-5L15 12l-3-3z"/>', book: '<path d="M12 6C9.500 4 6 4 3 5v14c3-1 6.500-1 9 1 2.500-2 6-2 9-1V5c-3-1-6.500-1-9 1zM12 6v14"/>',
  bulb: '<path d="M9 18h6M10 21h4M8.500 15a6 6 0 1 1 7 0v0.500h-7z"/>',
  laptop: '<rect x="4" y="5" width="16" height="11" rx="1.500"/><path d="M2 19.500h20"/>', calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>', search: '<circle cx="10.500" cy="10.500" r="6"/><path d="M15 15l5.500 5.500"/>',
  file: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>', globe: '<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c5 5 5 12 0 17M12 3.500c-5 5-5 12 0 17"/>', helper: '<path d="M4 13v-1a8 8 0 0 1 16 0v1M4 13h3v5H4zM17 13h3v5h-3zM19 18c0 2-2 3-5 3"/>', inbox: '<path d="M4 13l3-8h10l3 8v6H4zM4 13h5l1 2h4l1-2h5"/>',
  turn: '<path d="M12 20V6M7 11l5-5 5 5"/><path d="M4 16a9 5 0 0 0 16 0"/>',
  pause: '<path d="M8 5v14M16 5v14"/>', play: '<path d="M7 5l12 7-12 7z"/>', keys: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M8 14h8"/>',
};
export const icon = (name) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
/** Turn a button into a picture. Its name appears when you point at it, and screen readers read it. */
export function dress(button, name, label) {
  if (button.dataset.now === `${name}|${label}`) return;
  button.dataset.now = `${name}|${label}`; button.innerHTML = icon(name); button.setAttribute("aria-label", label); button.dataset.tip = label; button.classList.add("pic");
}
