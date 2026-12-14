const { readFileSync, readdirSync, writeFileSync } = require('node:fs');

// Top-10 word frequency, fastest-entry style.
//
// One pass over the raw bytes. A word of at most 11 letters is encoded
// exactly into a Float64 key: base-27 digits (a=1 .. z=26) left-aligned
// in 11 digit positions, trailing positions zero. The largest key is
// 27^11 - 1 < 2^53, so every key is an exact integer, distinct words
// get distinct keys, and numeric key order is exactly lexicographic
// byte order (a word that begins another has zeros where the longer
// word has a letter digit, so it sorts first). Short words are counted
// in a custom open-addressing hash table keyed by that exact key, so
// engineered 32-bit hash collisions in the input cannot merge words:
// the hash only picks a slot, equality is the full key compare.
//
// Words longer than 11 letters go to a second open-addressing table
// keyed by an exemplar offset into the input buffer: a sampled hash
// (first-11-letters key, length, and bytes at fixed positions) picks
// the slot and equality is an exact byte-for-byte compare against the
// exemplar, so long words sharing a 2,999-letter prefix stay distinct
// and no long string is ever built or hashed whole.

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir).find((f) => f.endsWith('.in'));
const buf = readFileSync(inDir + '/' + name);
const n = buf.length;

// Positional weights for the left-aligned base-27 encoding.
const W = new Float64Array(11);
for (let i = 0; i < 11; i++) W[i] = 27 ** (10 - i);

// Short-word table, sized from the input length, grown past 0.7 load.
let size = 1024;
while (size < 262144 && size * 8 < n) size <<= 1;
let mask = size - 1;
let keys = new Float64Array(size);
let counts = new Int32Array(size);
let distinct = 0;

function growShort() {
  const oldKeys = keys;
  const oldCounts = counts;
  size <<= 1;
  mask = size - 1;
  keys = new Float64Array(size);
  counts = new Int32Array(size);
  for (let i = 0; i < oldKeys.length; i++) {
    const k = oldKeys[i];
    if (k === 0) continue;
    // First letter is the key's leading base-27 digit.
    const first = 96 + Math.floor(k / W[0]);
    let s = Math.imul((k | 0) ^ (first << 24), 2654435761) & mask;
    while (keys[s] !== 0) s = (s + 1) & mask;
    keys[s] = k;
    counts[s] = oldCounts[i];
  }
}

// Long-word table, allocated lazily on the first long word.
let lsize = 0;
let lmask = 0;
let lstart = null; // exemplar start offset + 1 (0 = empty slot)
let llen = null;
let lcount = null;
let lhash = null;
let ldistinct = 0;

function growLong() {
  const ostart = lstart;
  const olen = llen;
  const ocount = lcount;
  const ohash = lhash;
  lsize <<= 1;
  lmask = lsize - 1;
  lstart = new Int32Array(lsize);
  llen = new Int32Array(lsize);
  lcount = new Int32Array(lsize);
  lhash = new Int32Array(lsize);
  for (let i = 0; i < ostart.length; i++) {
    if (ostart[i] === 0) continue;
    let s = ohash[i] & lmask;
    while (lstart[s] !== 0) s = (s + 1) & lmask;
    lstart[s] = ostart[i];
    llen[s] = olen[i];
    lcount[s] = ocount[i];
    lhash[s] = ohash[i];
  }
}

let i = 0;
while (i < n) {
  // Skip whitespace (anything that is not a-z).
  let c = buf[i];
  while (c < 97 || c > 122) {
    i++;
    if (i >= n) break;
    c = buf[i];
  }
  if (i >= n) break;
  const start = i;
  const first = c;
  let key = 0;
  let len = 0;
  // First 11 letters build the exact key; any rest just extend len.
  while (len < 11 && i < n) {
    c = buf[i];
    if (c < 97 || c > 122) break;
    key += (c - 96) * W[len];
    len++;
    i++;
  }
  if (len === 11) {
    while (i < n) {
      c = buf[i];
      if (c < 97 || c > 122) break;
      i++;
    }
    len = i - start;
  }
  if (len <= 11) {
    let s = Math.imul((key | 0) ^ (first << 24), 2654435761) & mask;
    for (;;) {
      const k = keys[s];
      if (k === key) {
        counts[s]++;
        break;
      }
      if (k === 0) {
        keys[s] = key;
        counts[s] = 1;
        distinct++;
        if (distinct * 10 > size * 7) growShort();
        break;
      }
      s = (s + 1) & mask;
    }
  } else {
    if (lsize === 0) {
      lsize = 16384;
      lmask = lsize - 1;
      lstart = new Int32Array(lsize);
      llen = new Int32Array(lsize);
      lcount = new Int32Array(lsize);
      lhash = new Int32Array(lsize);
    }
    let h = Math.imul((key | 0) ^ len, 2654435761);
    h = Math.imul(h ^ buf[start + 11], 16777619);
    h = Math.imul(h ^ buf[start + (len >> 1)], 16777619);
    h = Math.imul(h ^ buf[i - 1], 16777619);
    let s = h & lmask;
    for (;;) {
      const st = lstart[s];
      if (st === 0) {
        lstart[s] = start + 1;
        llen[s] = len;
        lcount[s] = 1;
        lhash[s] = h;
        ldistinct++;
        if (ldistinct * 10 > lsize * 7) growLong();
        break;
      }
      if (lhash[s] === h && llen[s] === len) {
        const es = st - 1;
        let eq = true;
        for (let j = 0; j < len; j++) {
          if (buf[es + j] !== buf[start + j]) {
            eq = false;
            break;
          }
        }
        if (eq) {
          lcount[s]++;
          break;
        }
      }
      s = (s + 1) & lmask;
    }
  }
}

// Long words as [word, count] pairs; only distinct ones are decoded.
const longList = [];
if (lsize !== 0) {
  for (let s = 0; s < lsize; s++) {
    if (lcount[s] !== 0) {
      longList.push([
        buf.toString('latin1', lstart[s] - 1, lstart[s] - 1 + llen[s]),
        lcount[s],
      ]);
    }
  }
}

// Find the 10th-place count threshold over all distinct words.
const totalDistinct = distinct + longList.length;
let threshold = 1;
if (totalDistinct > 10) {
  let maxCount = 0;
  for (let s = 0; s < size; s++) {
    const c = counts[s];
    if (c > maxCount) maxCount = c;
  }
  for (const [, c] of longList) if (c > maxCount) maxCount = c;
  const freq = new Int32Array(maxCount + 1);
  for (let s = 0; s < size; s++) {
    const c = counts[s];
    if (c !== 0) freq[c]++;
  }
  for (const [, c] of longList) freq[c]++;
  let acc = 0;
  for (let c = maxCount; c >= 1; c--) {
    acc += freq[c];
    if (acc >= 10) {
      threshold = c;
      break;
    }
  }
}

// Decode a short-word key back to its letters (exact via BigInt).
function decode(key) {
  let k = BigInt(key);
  let out = '';
  for (let p = 0; p < 11; p++) {
    const w = BigInt(W[p]);
    const d = Number(k / w);
    if (d === 0) break;
    out += String.fromCharCode(96 + d);
    k -= BigInt(d) * w;
  }
  return out;
}

// Everything above the threshold makes the answer. On the threshold,
// the lexicographically smallest words fill the remaining places:
// numeric key order is lexicographic order, so keep only the smallest
// `need` short keys and the smallest `need` long words, then merge.
const above = [];
for (const [w, c] of longList) {
  if (c > threshold || totalDistinct <= 10) above.push([w, c]);
}
let aboveShort = 0;
if (totalDistinct > 10) {
  for (let s = 0; s < size; s++) if (counts[s] > threshold) aboveShort++;
}
const need = totalDistinct > 10 ? 10 - above.length - aboveShort : 0;
const kept = [];
let keptWorst = Infinity;
for (let s = 0; s < size; s++) {
  const c = counts[s];
  if (c === 0) continue;
  if (c > threshold || totalDistinct <= 10) {
    above.push([decode(keys[s]), c]);
  } else if (c === threshold && need > 0) {
    const k = keys[s];
    if (kept.length < need) {
      kept.push(k);
      if (kept.length === 1 || k > keptWorst) keptWorst = Math.max(...kept);
    } else if (k < keptWorst) {
      kept[kept.indexOf(keptWorst)] = k;
      keptWorst = Math.max(...kept);
    }
  }
}
if (need > 0) {
  const tie = kept.map(decode);
  const keptLong = [];
  for (const [w, c] of longList) {
    if (c !== threshold) continue;
    if (keptLong.length < need) {
      keptLong.push(w);
    } else {
      let worst = 0;
      for (let j = 1; j < keptLong.length; j++) {
        if (keptLong[j] > keptLong[worst]) worst = j;
      }
      if (w < keptLong[worst]) keptLong[worst] = w;
    }
  }
  for (const w of keptLong) tie.push(w);
  tie.sort();
  for (let j = 0; j < need && j < tie.length; j++) {
    above.push([tie[j], threshold]);
  }
}

above.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
let out = '';
for (const [w, c] of above) out += w + ' ' + c + '\n';
writeFileSync(outDir + '/' + name.slice(0, -3) + '.out', out);
