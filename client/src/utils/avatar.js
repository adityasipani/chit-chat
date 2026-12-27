const pick = (list) => list[Math.floor(Math.random() * list.length)];

const BACKGROUNDS = [
  "#4e0eff",
  "#9a86f3",
  "#0ea5a4",
  "#f97316",
  "#e11d48",
  "#2563eb",
];
const SKINS = ["#ffdbb4", "#edb98a", "#d08b5b", "#ae5d29", "#fd9841"];
const HAIR = ["#2c1b18", "#4a312c", "#724133", "#b58143", "#262e33"];
const HAIR_SHAPES = [
  "M25 45a25 25 0 0 1 50 0q-25-16-50 0z",
  "M24 52V42a26 26 0 0 1 52 0v10l-6-14q-20 6-40 0z",
  "M27 40q4-20 23-20t23 20q-10-8-23-4t-23 4z",
];
const MOUTHS = ["M40 63q10 9 20 0", "M42 65h16", "M40 62q10 14 20 0z"];

// Drawn in the browser, so sign-up does not depend on another website.
export const createAvatar = () =>
  window.btoa(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">` +
      `<circle cx="50" cy="50" r="50" fill="${pick(BACKGROUNDS)}"/>` +
      `<circle cx="50" cy="50" r="25" fill="${pick(SKINS)}"/>` +
      `<path d="${pick(HAIR_SHAPES)}" fill="${pick(HAIR)}"/>` +
      `<circle cx="41" cy="51" r="3" fill="#222"/><circle cx="59" cy="51" r="3" fill="#222"/>` +
      `<path d="${pick(
        MOUTHS
      )}" fill="none" stroke="#222" stroke-width="2.5" stroke-linecap="round"/>` +
      `</svg>`
  );
