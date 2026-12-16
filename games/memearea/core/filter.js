// Text filter for meme texts and names. Two levels:
//   always:  slurs and words that attack people for who they are, calls for self-harm (masked in
//            every game)
//   family:  strong swear words and sexual terms (masked when the lobby's family filter is on)
// The words are matched after undoing common disguises (l33t, repeated letters, dots in between).
// Words that are harmless in the other language (German "dick" = thick, "Blasen" = bubbles) are
// left out on purpose. A filter is never complete: players can still report memes and the host can
// remove players.

const ALWAYS = [
  // German
  'neger', 'kanake', 'kanacke', 'zigeuner', 'judensau', 'saujude', 'untermensch', 'schwuchtel', 'kinderficker', 'spast', 'spasti', 'krüppel',
  'tunte', 'transe', 'heil hitler', 'sieg heil', 'missgeburt', 'behindi', 'bring dich um', 'häng dich auf',
  // English
  'nigger', 'nigga', 'niggah', 'faggot', 'fag', 'retard', 'retarded', 'tranny', 'kike', 'chink', 'spic', 'wetback', 'gook', 'coon', 'raghead', 'towelhead',
  'beaner', 'dyke', 'paki', 'golliwog', 'kys', 'kill yourself', 'hang yourself', 'white power',
];
const FAMILY = [
  // German
  'fick', 'ficken', 'gefickt', 'wichser', 'wixer', 'hurensohn', 'hure', 'nutte', 'schlampe', 'arschloch', 'scheisse', 'scheiße', 'scheiss', 'scheiß',
  'pisser', 'titten', 'muschi', 'pimmel', 'fotze', 'porno', 'vögeln', 'bumsen', 'verpiss', 'drecksau',
  // English
  'fuck', 'fucking', 'fucker', 'motherfucker', 'shit', 'bullshit', 'bitch', 'asshole', 'cock', 'pussy', 'whore', 'slut', 'porn', 'cunt',
  'boobs', 'tits', 'wank', 'wanker', 'dildo', 'twat', 'prick', 'dumbass',
  // both
  'sex', 'penis', 'vagina', 'bastard',
];

const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i', '€': 'e', '|': 'l' };
// A copy of the text with disguises undone, one character per UTF-16 unit, so the positions match
// the original exactly (emoji halves become "_").
function plain(text) {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const lo = text[i].toLowerCase();
    const ch = lo.length === 1 ? lo : '_';
    out += LEET[ch] ?? (/[a-zäöüß]/.test(ch) ? ch : /\s/.test(ch) ? ' ' : '_');
  }
  return out;
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// each letter may repeat and be separated by up to two other characters ("f.u.c.k", "fuuuck")
const pattern = (w) => w.split('').map((c) => (c === ' ' ? '[ _]+' : `${escapeRe(c)}+`)).join('_{0,2}');
const build = (words) => new RegExp(`(^|[^a-zäöüß])(${[...new Set(words)].sort((a, b) => b.length - a.length).map(pattern).join('|')})(?=$|[^a-zäöüß])`, 'g');
const RE_ALWAYS = build(ALWAYS);
const RE_FAMILY = build(FAMILY);

function maskWith(text, re) {
  const p = plain(text);
  const hits = [];
  re.lastIndex = 0;
  let m;
  while ((m = re.exec(p))) {
    const start = m.index + m[1].length;
    hits.push([start, start + m[2].length]);
    if (re.lastIndex <= m.index) re.lastIndex = m.index + 1;
  }
  let s = text;
  for (const [a, b] of hits.reverse()) s = s.slice(0, a) + s.slice(a, b).replace(/\S/g, '★') + s.slice(b);
  return s;
}

// family: the lobby's family filter. Returns the text with the matches masked by ★.
export function maskText(text, family = true) {
  let s = String(text ?? '');
  s = maskWith(s, RE_ALWAYS);
  if (family) s = maskWith(s, RE_FAMILY);
  return s;
}

export const hasBad = (text, family = true) => maskText(text, family) !== String(text ?? '');

// names: slurs only (the site's own list of blocked names is checked as well)
export const nameBad = (name) => hasBad(name, false);
