// Makes the pieces of the page. Every word goes in as text, never as HTML: names of dishes and restaurants come from
// strangers.

/** el('p.small', { id: 'x' }, 'Hello') is <p class="small" id="x">Hello</p>. Empty children are left out. */
export function el(tag, ...children) {
  const props = children[0]?.constructor === Object ? children.shift() : {};
  const [name, ...classes] = tag.split('.');
  const node = document.createElement(name);
  if (classes.length) node.setAttribute('class', classes.join(' '));
  for (const [key, value] of Object.entries(props)) {
    if (key === 'onclick') node.addEventListener('click', value);
    else if (value === true) node.setAttribute(key, '');
    else if (value !== false && value !== undefined) node.setAttribute(key, value);
  }
  node.append(...children.flat().filter(child => child || child === 0));
  return node;
}

export const button = (words, onclick, props) => el('button', { type: 'button', onclick, ...props }, words);

/** One of the drawings in card.html. Without a label it is only decoration. */
export function drawing(name, look, label) {
  const SVG = 'http://www.w3.org/2000/svg';
  const [svg, use] = [document.createElementNS(SVG, 'svg'), document.createElementNS(SVG, 'use')];
  svg.setAttribute('class', look);
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('role', 'img');
  svg.setAttribute(label ? 'aria-label' : 'aria-hidden', label ?? 'true');
  use.setAttribute('href', `#${name}`);
  svg.append(use);
  return svg;
}

/** The drawing for a dish, with the colour of the food and of the bits on it. Tried from the top. */
const PLATES = [
  [/dosa/, 'dosa', '#e3a13c', '#c67c1f'],
  [/lemon rice/, 'rice', '#f6cf45', '#b8462a'],
  [/fried rice/, 'rice', '#d98b3a', '#5d9b45'],
  [/biryani/, 'rice', '#e9a531', '#8a3a1c'],
  [/khichdi|upma|bhel/, 'rice', '#e6cf90', '#5d9b45'],
  [/rice/, 'rice', '#fffdf6', '#8f6a3a'],
  [/noodle/, 'noodles', '#e7b04a', '#5d9b45'],
  [/salad|sprouts/, 'rice', '#6fae48', '#d2481f'],
  [/vada pav|pav bhaji|dabeli|roll/, 'bun', '#e0a04a', '#c8502a'],
  [/vada|idli/, 'balls', '#fffaf0', '#d9a253'],
  [/pani puri/, 'balls', '#dba049', '#4f7f2a'],
  [/gulab jamun|manchurian/, 'balls', '#8a3a1c', '#c6764c'],
  [/paratha|bhature/, 'bread', '#e7b25a', '#c98a32'],
  [/brownie|chikki/, 'grill', '#5a2f1b', '#c99a5b'],
  [/fry|grilled|crab/, 'grill', '#c4682c', '#7c3414'],
  [/custard|rasmalai/, 'curry', '#fbe7a6', '#d2481f'],
  [/thali/, 'curry', '#d9a02c', '#5d9b45'],
  [/dal/, 'curry', '#8f4a22', '#f4e6b5'],
  [/butter|prawn/, 'curry', '#e2702a', '#fff3d6'],
  [/./, 'curry', '#c04a1f', '#fff3d6'],
];
export function plate(dishName) {
  const [, shape, food, bits] = PLATES.find(([words]) => words.test(dishName.toLowerCase())) ?? PLATES.at(-1);
  const svg = drawing(shape, 'plate');
  svg.style.setProperty('--food', food);
  svg.style.setProperty('--bits', bits);
  return svg;
}
