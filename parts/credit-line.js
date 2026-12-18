// parts/credit-line.js: the line at the bottom left of the page, "Photo: author / licence", for the photo being
// shown. It links to the photo's page on Wikimedia Commons.
// (The credit printed on the card itself is not this part: the licences ask for it, so it stays in the core.)
// Listens to: 'draw'. Its look is the .credit rule in index.html.
// If another part is showing a different photo on the card on top (parts/lenticular.js: lean the card and another
// photo of the place comes in), it says so in app.data.lenticular.showing, and the line credits that photo for as
// long as it is in view. Without that part there is nothing to read, and the line is what it always was.
export default { name: 'credit', needs: [], setup };

function setup(app) {
  const el = document.createElement('a');
  el.className = 'credit'; el.id = 'credit'; el.target = '_blank'; el.rel = 'noopener';
  app.dom.corner.prepend(el);

  let shown = null;
  app.on('draw', ({ state }) => {
    // in the pile, the photo on top; on the ring, the cover photo of the place in front
    const other = app.data.lenticular && app.data.lenticular.showing;
    const ph = state.inFlow ? state.front.photos[0] : other || state.photo, key = ph && ph.artist ? ph.file : '';
    if (key === shown) return;
    shown = key; el.textContent = key ? app.creditText(ph) : '';
    if (key && String(ph.commonsUrl || '').startsWith('https:')) el.href = ph.commonsUrl; else el.removeAttribute('href');
  });
}
