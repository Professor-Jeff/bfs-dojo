/* dojo-core.js: plumbing shared by the dojo pages that record a student's
   steps in the link (seeded randomness, link reading/writing, seal, start and
   submit times, saved work, instructor key). Copied from the SCC explorer's
   scc-core.js; each dojo keeps its own copy so a change here can never break
   links that students already submitted to another dojo. Exposes window.DOJO. */
(function (root) {
'use strict';

/* ================= seeded randomness ================= */
function hashStr(str) {               // cyrb53 -> 32-bit seed
  var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (var i = 0; i < str.length; i++) {
    var ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 ^ h1) >>> 0;
}
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    var t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function shuffle(arr, rnd) {
  for (var i = arr.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
  return arr;
}
/* practice seeds: six lowercase letters/digits (no look-alikes) */
function practiceSeed() { var c = 'abcdefghjkmnpqrstuvwxyz23456789', s = ''; for (var i = 0; i < 6; i++) s += c[Math.floor(Math.random() * c.length)]; return s; }
function isPracticeSeed(q) { return /^[a-z0-9]{6}$/.test(q.s || '') && !q.lock && !q.per && !q.g; }

/* ================= links ================= */
function readHash(src) {
  var h = String(src || '').replace(/^[^#]*#/, '').replace(/^#/, ''), out = {};
  h.split('&').forEach(function (kv) { if (!kv) return; var i = kv.indexOf('='); var k = i < 0 ? kv : kv.slice(0, i); var v = i < 0 ? '' : kv.slice(i + 1); try { out[k] = decodeURIComponent(v.replace(/\+/g, ' ')); } catch (e) { out[k] = v; } });
  return out;
}
function enc(v) { return encodeURIComponent(v).replace(/%3A/g, ':').replace(/%2F/gi, '/'); }
/* fields: the link's keys in order; the seal z is added when the link carries answers */
function buildHash(q, fields, sealFn) {
  var parts = [];
  fields.forEach(function (k) { if (q[k] !== undefined && q[k] !== '' && q[k] !== null) parts.push(k + '=' + enc(q[k])); });
  if (q.a || q.p) parts.push('z=' + sealFn(q));
  return '#' + parts.join('&');
}

/* Seal: a keyed checksum over every field of the link. Hand-edited links fail
   it. It only keeps honest people honest: the key is in the page, so someone
   who reads the code can forge it.                                         */
function makeSealer(key, fields) {
  function seal(q) {
    var str = fields.map(function (k) { return k + '=' + (q[k] === undefined || q[k] === null ? '' : String(q[k])); }).join('&');
    var a = hashStr(key + '|' + str), b = hashStr(str + '|' + key + '|' + a);
    return a.toString(36).padStart(7, '0') + b.toString(36).padStart(7, '0');
  }
  return { seal: seal, ok: function (q) { return !q.a && !q.p ? true : q.z === seal(q); } };
}

/* per=1: each student gets their own graph via a random code r kept in the link */
function graphSeedOf(q) { return q.per ? q.s + '/' + (q.r || (q.name || '').trim().toLowerCase()) : q.s; }

/* at / t0 are millisecond timestamps in base 36. t0 = when this answer was
   first opened (kept through reloads), at = when the submit link was made.  */
function toDate(b36) { if (!b36) return null; var d = new Date(parseInt(b36, 36)); return isNaN(d) ? null : d; }
function fmtT(s) { var m = Math.floor(s / 60), r = s % 60; return m + ':' + (r < 10 ? '0' : '') + r; }
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

/* ================= instructor key (hash only; key itself not in source) =================
   Same key as the SCC explorer, and the same localStorage slot: the toys share
   the professor-jeff.github.io origin, so unlocking one unlocks them all.   */
var KEY_HASH = '2452ae6f6e5af04e4fbda87f2b2dad6d2d00b047eb0a7ca1337ee8281df67d86';
var KEY_SLOT = 'scc_key';
async function sha256(s) {
  var b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(b)).map(function (x) { return x.toString(16).padStart(2, '0'); }).join('');
}
async function tryKey(k) {
  try { if (k && await sha256(k.trim()) === KEY_HASH) { localStorage.setItem(KEY_SLOT, k.trim()); return true; } } catch (e) {}
  return false;
}
async function savedKeyOk() { var k = null; try { k = localStorage.getItem(KEY_SLOT); } catch (e) {} return tryKey(k); }
function forgetKey() { try { localStorage.removeItem(KEY_SLOT); } catch (e) {} }

root.DOJO = { hashStr: hashStr, mulberry32: mulberry32, shuffle: shuffle, practiceSeed: practiceSeed, isPracticeSeed: isPracticeSeed,
  readHash: readHash, enc: enc, buildHash: buildHash, makeSealer: makeSealer, graphSeedOf: graphSeedOf,
  toDate: toDate, fmtT: fmtT, esc: esc, KEY_HASH: KEY_HASH, sha256: sha256, tryKey: tryKey, savedKeyOk: savedKeyOk, forgetKey: forgetKey };
})(typeof window !== 'undefined' ? window : global);
