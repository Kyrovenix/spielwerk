// Erzeugt den Block "ma" (Räume von Meme Area) in firebase/database.rules.json und setzt ihn ein.
// Die Regeln sind zu lang, um sie von Hand zu pflegen: Änderungen gehören hierher, danach
//   node tools/memearea-rules.mjs
// ausführen, die Tests laufen lassen (cd tests/rules && npm test) und die Regeln in der Firebase-
// Konsole veröffentlichen (siehe docs/memearea.md).
import { readFileSync, writeFileSync } from 'node:fs';
const file = process.argv[2] || new URL('../firebase/database.rules.json', import.meta.url);
const ROOM = "root.child('ma').child($code)";
const MEMTOK = `${ROOM}.child('mem').child(auth.uid).val()`;
const MYSEAT = `${ROOM}.child('tok').child(${MEMTOK}).val()`;
const NOTKICKED = `!${ROOM}.child('kick').child(${MEMTOK}).exists()`;
const MEMBER = `auth != null && ${ROOM}.child('mem').child(auth.uid).exists() && ${NOTKICKED} && ${ROOM}.child('seat').child(${MYSEAT}).val() === auth.uid`;
const ISHOST = `${MEMBER} && ${ROOM}.child('meta/h').val() === ${MYSEAT}`;
const OWN = (s) => `auth != null && ${ROOM}.child('mem').child(auth.uid).exists() && ${MYSEAT} === ${s} && ${ROOM}.child('seat').child(${s}).val() === auth.uid && ${NOTKICKED}`;
const PH = `${ROOM}.child('st/ph').val()`;
const RK = `${ROOM}.child('st/rk').val()`;
const NOTBANNED = "(!root.child('bans').child(auth.uid).exists() || root.child('bans').child(auth.uid).val() < now)";
const ADMIN = "root.child('admins').child(auth.uid).val() === true";
const PLAYER = (s) => `${s}.matches(/^([0-9]|1[0-5])$/)`;
const RND = (r) => `${ROOM}.child('rnd').child(${r})`;
const RESET = `${ISHOST} && !newData.exists() && newData.parent().child('st/ph').val() === 'lobby'`;
const num = (lo, hi) => ({ '.validate': `newData.isNumber() && newData.val() >= ${lo} && newData.val() <= ${hi}` });
const int = (lo, hi) => ({ '.validate': `newData.isNumber() && newData.val() >= ${lo} && newData.val() <= ${hi} && newData.val() % 1 === 0` });
const bool = { '.validate': 'newData.isBoolean()' };
const no = { '.validate': false };
const hidden = (r) => `!(${RK} === ${r} && (${PH} === 'create' || ${PH} === 'reveal' || ${PH} === 'vote'))`;
const WIN = (r, k) => `now >= ${RND(r)}.child('win').child(${k}).child('a').val() - 1500 && now <= ${RND(r)}.child('win').child(${k}).child('b').val() + 2500`;
const once = (extra = 'true') => `${ISHOST} && !data.exists() && newData.exists() && ${extra}`;

const ma = {
  '.read': `auth != null && ${ADMIN}`,
  '.indexOn': ['meta/x'],
  $code: {
    '.write': `auth != null && $code.matches(/^[a-z2-9]{6}$/) && ((newData.exists() && newData.child('seat/0').val() === auth.uid && newData.child('meta/h').val() === '0' && (!data.exists() || !data.child('meta/x').exists() || data.child('meta/x').val() < now) && ${NOTBANNED}) || (!newData.exists() && (data.child('meta/x').val() < now || ${ADMIN} || (${ISHOST}))))`,
    '.validate': "newData.hasChildren(['meta'])",
    meta: {
      '.read': 'auth != null',
      '.validate': "newData.hasChildren(['h', 'x', 's'])",
      h: {
        '.write': `${MEMBER} && ((data.val() === ${MYSEAT} && ${ROOM}.child('seat').child(newData.val()).exists() && ${ROOM}.child('peers').child(newData.val()).exists()) || (newData.val() === ${MYSEAT} && (!${ROOM}.child('peers').child(data.val()).exists() || ${ROOM}.child('meta/hb').val() < now - 25000)))`,
        '.validate': 'newData.isString() && newData.val().matches(/^([0-9]|1[0-5])$/)',
      },
      x: { '.write': ISHOST, '.validate': 'newData.isNumber() && newData.val() > now && newData.val() <= now + 21600000' },
      s: { '.write': ISHOST, '.validate': 'newData.isString() && newData.val().matches(/^,(([0-9]|1[0-9]|2[0-3]),)*$/)' },
      hb: { '.write': ISHOST, '.validate': 'newData.isNumber() && newData.val() <= now' },
      pub: { '.write': ISHOST, '.validate': 'newData.isBoolean()' },
      n: { '.write': ISHOST, ...int(0, 24) },
      v: { '.validate': 'newData.isNumber()' },
      c: { '.validate': 'newData.isNumber()' },
      $other: no,
    },
    cfg: {
      '.read': MEMBER,
      '.write': `${ISHOST} && ${PH} === 'lobby'`,
      '.validate': "newData.hasChildren(['max', 'rounds', 'mode', 'ct', 'vt', 'rr', 'cats'])",
      max: int(2, 16), rounds: int(1, 10), ct: int(30, 180), rr: int(0, 5),
      vt: { '.validate': 'newData.isNumber() && (newData.val() === 0 || (newData.val() >= 5 && newData.val() <= 20))' },
      mode: { '.validate': 'newData.isString() && newData.val().matches(/^[a-z]{2,12}$/)' },
      cats: { '.validate': 'newData.isString() && newData.val().length <= 200 && newData.val().matches(/^[a-z,]*$/)' },
      gif: bool, bud: bool, spec: bool, filt: bool, late: bool, lead: bool,
      // bekannte Templates (0 aus, 1 gemischt, 2 nur bekannte): einschalten nur ein Admin in einer
      // privaten Lobby; ein anderer Host darf den Wert nur stehen lassen oder ausschalten
      xt: { '.validate': `newData.isNumber() && (newData.val() === 0 || newData.val() === data.val() || ((newData.val() === 1 || newData.val() === 2) && ${ADMIN} && ${ROOM}.child('meta/pub').val() !== true))` },
      $other: no,
    },
    st: {
      '.read': MEMBER,
      '.write': ISHOST,
      '.validate': `newData.hasChildren(['ph', 'rk', 'n', 'N', 'd']) && (newData.child('ph').val() === 'lobby' || (newData.child('ph').val() === data.child('ph').val() && newData.child('rk').val() === data.child('rk').val() && newData.child('ph').val() === 'final') || (newData.child('ph').val() === 'create' && newData.child('rk').val() !== data.child('rk').val() && (data.child('ph').val() === 'lobby' || data.child('ph').val() === 'results') && !${ROOM}.child('sub').child(newData.child('rk').val()).exists() && newData.parent().child('rnd').child(newData.child('rk').val()).child('pl').exists() && newData.child('d').val() > now && newData.child('d').val() <= now + 200000) || (newData.child('ph').val() === 'reveal' && data.child('ph').val() === 'create' && newData.child('rk').val() === data.child('rk').val()) || (newData.child('ph').val() === 'vote' && data.child('ph').val() === 'reveal' && newData.child('rk').val() === data.child('rk').val() && newData.parent().child('rnd').child(newData.child('rk').val()).child('ord').exists()) || (newData.child('ph').val() === 'results' && newData.child('rk').val() === data.child('rk').val() && ((data.child('ph').val() === 'vote' && now >= data.child('d').val() - 2000) || (data.child('ph').val() === 'reveal' && !newData.parent().child('rnd').child(newData.child('rk').val()).child('ord').exists()))) || (newData.child('ph').val() === 'final' && data.child('ph').val() === 'results'))`,
      ph: { '.validate': 'newData.isString() && newData.val().matches(/^(lobby|create|reveal|vote|results|final)$/)' },
      rk: { '.validate': 'newData.isString() && newData.val().matches(/^(r([1-9]|1[0-9]|20))?$/)' },
      n: int(0, 20), N: int(1, 10),
      d: { '.validate': 'newData.isNumber()' },
      sd: { '.validate': 'newData.isString() && newData.val().length <= 24' },
      m: { '.validate': 'newData.isString() && newData.val().length <= 12' },
      msg: { '.validate': 'newData.isString() && newData.val().length <= 20' },
      $other: no,
    },
    seat: {
      $s: {
        '.write': `auth != null && $s.matches(/^([0-9]|1[0-9]|2[0-3])$/) && ((!data.exists() && newData.val() === auth.uid && ${ROOM}.child('meta/s').val().contains(',' + $s + ',') && ${ROOM}.child('meta/x').val() > now && newData.parent().parent().child('tok').child(newData.parent().parent().child('mem').child(auth.uid).val()).val() === $s && (!${ROOM}.child('mem').child(auth.uid).exists() || !${ROOM}.child('kick').child(${MEMTOK}).exists()) && ${NOTBANNED}) || (data.val() === auth.uid && !newData.exists()) || (!newData.exists() && ${ISHOST}))`,
        '.validate': 'newData.isString() && newData.val() === auth.uid',
      },
    },
    mem: {
      $uid: {
        '.read': 'auth != null && auth.uid === $uid',
        '.write': `auth != null && $uid === auth.uid && ((newData.exists() && newData.parent().parent().child('seat').child(newData.parent().parent().child('tok').child(newData.val()).val()).val() === auth.uid && (!data.exists() || !${ROOM}.child('kick').child(data.val()).exists())) || (!newData.exists() && !${ROOM}.child('kick').child(data.val()).exists()))`,
        '.validate': 'newData.isString() && newData.val().matches(/^k[a-z0-9]{12}$/)',
      },
    },
    tok: {
      $t: {
        '.read': `auth != null && ${MEMTOK} === $t`,
        '.write': `auth != null && $t.matches(/^k[a-z0-9]{12}$/) && ((newData.exists() && !data.exists() && newData.parent().parent().child('mem').child(auth.uid).val() === $t && newData.parent().parent().child('seat').child(newData.val()).val() === auth.uid) || (!newData.exists() && (${MEMTOK} === $t || (${ISHOST}))))`,
        '.validate': 'newData.isString() && newData.val().matches(/^([0-9]|1[0-9]|2[0-3])$/)',
      },
    },
    peers: {
      '.read': MEMBER,
      $s: {
        '.write': `auth != null && ((newData.exists() && newData.parent().parent().child('seat').child($s).val() === auth.uid && newData.parent().parent().child('tok').child(newData.parent().parent().child('mem').child(auth.uid).val()).val() === $s && !${ROOM}.child('kick').child(newData.parent().parent().child('mem').child(auth.uid).val()).exists()) || (!newData.exists() && (${ROOM}.child('seat').child($s).val() === auth.uid || (${ISHOST}))))`,
        '.validate': "newData.hasChildren(['p', 'k', 't'])",
        p: { '.validate': 'newData.isString() && newData.val().length <= 600' },
        k: { '.validate': "newData.val() === newData.parent().parent().parent().child('mem').child(auth.uid).val()" },
        t: { '.validate': 'newData.isNumber() && newData.val() <= now' },
        $other: no,
      },
    },
    kick: {
      $t: {
        '.read': `auth != null && ${MEMTOK} === $t`,
        '.write': `${ISHOST} && ${ROOM}.child('tok').child($t).exists() && ${ROOM}.child('tok').child($t).val() !== ${MYSEAT}`,
        '.validate': 'newData.val() === true',
      },
    },
    as: {
      '.read': MEMBER,
      '.write': RESET,
      $r: {
        '.write': `${ISHOST} && !newData.exists() && newData.parent().parent().child('st/rk').val() !== $r`,
        $s: { $k: { '.write': once(), '.validate': "$k.matches(/^([0-9]|10)$/) && newData.isString() && newData.val().matches(/^[A-Za-z0-9_-]{1,40}$/)" } },
      },
    },
    rnd: {
      '.read': MEMBER,
      '.write': RESET,
      $r: {
        pl: { '.write': once(), '.validate': 'newData.isString() && newData.val().matches(/^,(([0-9]|1[0-5]),){2,16}$/)' },
        rr: { '.write': once(), ...int(0, 5) },
        ct: { '.write': once(), ...int(10, 300) },
        vt: { '.write': once(), ...num(1, 60) },
        bd: { '.write': once(), ...bool },
        tk: { $s: { '.write': once(), '.validate': "$s.matches(/^([0-9]|1[0-5])$/) && newData.isString() && newData.val().matches(/^k[a-z0-9]{12}$/)" } },
        ord: { $k: { '.write': once(), '.validate': "$k.matches(/^([0-9]|1[0-5])$/) && newData.isString() && newData.val().matches(/^([0-9]|1[0-5])$/) && newData.parent().parent().child('pl').val().contains(',' + newData.val() + ',')" } },
        win: { $k: { '.write': once(), '.validate': "$k.matches(/^([0-9]|1[0-5])$/) && newData.hasChildren(['a', 'b'])", a: { '.validate': 'newData.isNumber()' }, b: { '.validate': 'newData.isNumber() && newData.val() > newData.parent().child(\'a\').val()' }, $other: no } },
        $other: no,
      },
    },
    sub: {
      '.write': RESET,
      $r: {
        '.read': `${MEMBER} && !(${RK} === $r && ${PH} === 'create')`,
        '.write': `${ISHOST} && !newData.exists() && newData.parent().parent().child('st/rk').val() !== $r`,
        $s: {
          '.read': `${OWN('$s')}`,
          '.write': `${OWN('$s')} && newData.exists() && ${PLAYER('$s')} && ${RK} === $r && ${PH} === 'create' && now <= ${ROOM}.child('st/d').val() + 3000 && ${RND('$r')}.child('pl').val().contains(',' + $s + ',')`,
          '.validate': `newData.hasChildren(['t', 'k']) && ${ROOM}.child('as').child($r).child($s).child(newData.child('k').val()).val() === newData.child('t').val()`,
          t: { '.validate': 'newData.isString()' },
          k: { '.validate': 'newData.isString() && newData.val().matches(/^([0-9]|10)$/)' },
          L: {
            $i: {
              '.validate': "$i.matches(/^([0-9]|1[01])$/) && newData.hasChildren(['tx', 'x', 'y', 'w', 's'])",
              tx: { '.validate': 'newData.isString() && newData.val().length <= 300' },
              x: num(-0.2, 1.2), y: num(-0.2, 1.2), w: num(0.05, 1.5), s: num(0.012, 0.4), r: num(-180, 180), sw: num(0, 0.3), sh: num(0, 1), o: num(0.1, 1),
              f: { '.validate': 'newData.isString() && newData.val().matches(/^[a-z0-9]{2,12}$/)' },
              c: { '.validate': 'newData.isString() && newData.val().matches(/^#[0-9a-f]{6}$/)' },
              sc: { '.validate': 'newData.isString() && newData.val().matches(/^#[0-9a-f]{6}$/)' },
              a: { '.validate': 'newData.isString() && newData.val().matches(/^[lcr]$/)' },
              b: bool, i: bool, u: bool,
              $other: no,
            },
          },
          $other: no,
        },
      },
    },
    vote: {
      '.write': RESET,
      $r: {
        '.read': `${MEMBER} && ${hidden('$r')}`,
        $k: {
          $s: {
            '.write': `${OWN('$s')} && newData.exists() && ${PLAYER('$s')} && ${RK} === $r && ${PH} === 'vote' && ${RND('$r')}.child('pl').val().contains(',' + $s + ',') && ${RND('$r')}.child('ord').child($k).exists() && ${RND('$r')}.child('ord').child($k).val() !== $s && ${WIN('$r', '$k')}`,
            '.validate': 'newData.isNumber() && (newData.val() === 1 || newData.val() === 0 || newData.val() === -1)',
          },
        },
      },
    },
    bud: {
      '.write': RESET,
      $r: {
        '.read': `${MEMBER} && ${hidden('$r')}`,
        $s: {
          '.write': `${OWN('$s')} && newData.exists() && !data.exists() && ${PLAYER('$s')} && ${RK} === $r && ${PH} === 'vote' && ${RND('$r')}.child('bd').val() === true && ${RND('$r')}.child('pl').val().contains(',' + $s + ',') && ${RND('$r')}.child('ord').child(newData.val()).exists() && ${RND('$r')}.child('ord').child(newData.val()).val() !== $s && ${WIN('$r', 'newData.val()')}`,
          '.validate': 'newData.isString() && newData.val().matches(/^([0-9]|1[0-5])$/)',
        },
      },
    },
    used: { '.read': MEMBER, '.write': ISHOST, '.validate': 'newData.isString() && newData.val().length <= 20000' },
    // Bilder der bekannten Templates dieser Partie: schreibt nur ein Admin als Host einer privaten Lobby
    // (die Bilder selbst liest nur er aus Firestore memeExt), lesen nur die Mitglieder; gelöscht mit der Partie
    xi: {
      '.read': MEMBER,
      '.write': RESET,
      $t: {
        '.write': `${ISHOST} && (!newData.exists() || (${ADMIN} && ${ROOM}.child('meta/pub').val() !== true && ${ROOM}.child('cfg/xt').val() >= 1))`,
        '.validate': "$t.matches(/^x_[A-Za-z0-9]{20}$/) && newData.hasChildren(['m', 'd', 'w', 'h'])",
        m: { '.validate': 'newData.isString() && newData.val().matches(/^image\\/(webp|jpeg|png|gif)$/)' },
        d: { '.validate': 'newData.isString() && newData.val().length >= 100 && newData.val().length <= 1400000' },
        w: int(1, 4096), h: int(1, 4096), fr: int(1, 400),
        n: { '.validate': 'newData.isString() && newData.val().length <= 60' },
        c: { '.validate': 'newData.isString() && newData.val().length <= 60' },
        $other: no,
      },
    },
    rx: {
      '.read': MEMBER,
      $s: {
        '.write': `${OWN('$s')} && (!newData.exists() || !data.exists() || now > data.child('t').val() + 1000)`,
        '.validate': "newData.hasChildren(['e', 't'])",
        e: int(0, 7),
        t: { '.validate': 'newData.isNumber() && newData.val() <= now' },
        $other: no,
      },
    },
    $other: no,
  },
};

let text = readFileSync(file, 'utf8');
const block = JSON.stringify(ma, null, 2).split('\n').map((l, i) => (i ? '    ' + l : l)).join('\n');
const at = text.indexOf('    "ma": {');
if (at >= 0) { const end = text.indexOf('\n\n    "lobby": {', at); text = text.slice(0, at) + text.slice(end + 2); }
text = text.split(`    "lobby": {`).join(`    "ma": ${block},\n\n    "lobby": {`);
text = text.replace(`".read": "auth != null && $game === 'wb'",`, `".read": "auth != null && ($game === 'wb' || $game === 'ma')",`);
text = text.replace(`".write": "auth != null && $game === 'wb' && $peer.matches`, `".write": "auth != null && ($game === 'wb' || $game === 'ma') && $peer.matches`);
JSON.parse(text);
writeFileSync(file, text);
console.log('written', text.length, 'chars');
