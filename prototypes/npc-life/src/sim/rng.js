(function (root) {
  'use strict';

  function mulberry32(seed) {
    var t = seed >>> 0;
    return function () {
      t += 0x6D2B79F5;
      var r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createRng(seed) {
    var state = (seed >>> 0) || 1;
    function next() {
      state |= 0;
      state = (state + 0x6D2B79F5) | 0;
      var t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    return {
      seed: seed >>> 0,
      next: next,
      getState: function () { return state >>> 0; },
      setState: function (s) { state = s >>> 0; },
      float: function (a, b) {
        if (b === undefined) { b = a; a = 0; }
        return a + (b - a) * next();
      },
      int: function (a, b) {
        return a + Math.floor(next() * (b - a + 1));
      },
      chance: function (p) { return next() < p; },
      pick: function (arr) { return arr[Math.floor(next() * arr.length)]; },
      shuffle: function (arr) {
        var a = arr.slice();
        for (var i = a.length - 1; i > 0; i--) {
          var j = Math.floor(next() * (i + 1));
          var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
        }
        return a;
      }
    };
  }

  var api = { createRng: createRng, mulberry32: mulberry32 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CandyLifeRng = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
