(function (root) {
  'use strict';

  // 512 座標。路點依 minimap 實圖微調：噴泉約 256,256；河在西側 x≈58–100；橋在 y≈248–268。
  var WAYPOINTS = {
    n_gate: { x: 256, y: 128 },
    plaza_n: { x: 256, y: 198 },
    plaza_s: { x: 256, y: 318 },
    plaza_e: { x: 318, y: 256 },
    plaza_w: { x: 198, y: 256 },
    ring_n: { x: 256, y: 220 },
    ring_s: { x: 256, y: 292 },
    ring_e: { x: 292, y: 256 },
    ring_w: { x: 220, y: 256 },
    bridge_e: { x: 188, y: 256 },
    bridge_m: { x: 150, y: 256 },
    bridge_w: { x: 116, y: 256 },
    west_n: { x: 112, y: 228 },
    west_s: { x: 112, y: 298 },
    h1: { x: 198, y: 174 },
    h2: { x: 318, y: 176 },
    h3: { x: 346, y: 214 },
    h4: { x: 348, y: 338 },
    h5: { x: 318, y: 356 },
    h6: { x: 200, y: 356 },
    h7: { x: 108, y: 228 },
    h8: { x: 108, y: 300 },
    s_gate: { x: 256, y: 418 },
    stall: { x: 278, y: 348 },
    fountain: { x: 256, y: 292 },
    plaza: { x: 256, y: 318 }
  };

  var EDGES = [
    ['n_gate', 'plaza_n'],
    ['plaza_n', 'ring_n'],
    ['plaza_n', 'h1'],
    ['plaza_n', 'h2'],
    ['ring_n', 'ring_e'],
    ['ring_n', 'ring_w'],
    ['ring_e', 'ring_s'],
    ['ring_w', 'ring_s'],
    ['ring_e', 'plaza_e'],
    ['ring_w', 'plaza_w'],
    ['ring_s', 'plaza_s'],
    ['plaza_e', 'h3'],
    ['plaza_e', 'h4'],
    ['plaza_s', 'h5'],
    ['plaza_s', 'h6'],
    ['plaza_s', 'stall'],
    ['plaza_s', 's_gate'],
    ['plaza_s', 'fountain'],
    ['plaza_s', 'plaza'],
    ['plaza_w', 'bridge_e'],
    ['bridge_e', 'bridge_m'],
    ['bridge_m', 'bridge_w'],
    ['bridge_w', 'west_n'],
    ['bridge_w', 'west_s'],
    ['west_n', 'h7'],
    ['west_s', 'h8'],
    ['h1', 'plaza_w'],
    ['h2', 'plaza_e'],
    ['h6', 'plaza_w'],
    ['h4', 'stall']
  ];

  var LOC_TO_WP = {
    h1: 'h1', h2: 'h2', h3: 'h3', h4: 'h4', h5: 'h5', h6: 'h6', h7: 'h7', h8: 'h8',
    bakery: 'h1', church: 'h3', tavern: 'h5', seance: 'h7',
    fountain: 'fountain', plaza: 'plaza', plaza_s: 'stall', stall: 'stall',
    north_gate: 'n_gate', south_gate: 's_gate', bridge: 'bridge_m'
  };

  var HOUSES = [
    { id: 'H1', x: 188, y: 149, w: 36, h: 28 },
    { id: 'H2', x: 332, y: 149, w: 36, h: 28 },
    { id: 'H3', x: 373, y: 196, w: 34, h: 28 },
    { id: 'H4', x: 375, y: 321, w: 34, h: 28 },
    { id: 'H5', x: 335, y: 371, w: 36, h: 28 },
    { id: 'H6', x: 181, y: 378, w: 34, h: 28 },
    { id: 'H7', x: 77, y: 216, w: 32, h: 26 },
    { id: 'H8', x: 73, y: 290, w: 32, h: 26 }
  ];

  function dist(a, b) {
    var dx = a.x - b.x, dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function buildGraph() {
    var g = {};
    Object.keys(WAYPOINTS).forEach(function (k) { g[k] = []; });
    EDGES.forEach(function (e) {
      var a = e[0], b = e[1];
      var d = dist(WAYPOINTS[a], WAYPOINTS[b]);
      g[a].push({ to: b, d: d });
      g[b].push({ to: a, d: d });
    });
    return g;
  }

  var GRAPH = buildGraph();

  function nearestWaypoint(x, y) {
    var best = null, bestD = 1e9;
    Object.keys(WAYPOINTS).forEach(function (k) {
      var d = dist({ x: x, y: y }, WAYPOINTS[k]);
      if (d < bestD) { bestD = d; best = k; }
    });
    return best;
  }

  function findPath(fromId, toId) {
    if (fromId === toId) return [fromId];
    var open = [fromId];
    var came = {};
    var cost = {};
    cost[fromId] = 0;
    while (open.length) {
      open.sort(function (a, b) { return cost[a] - cost[b]; });
      var cur = open.shift();
      if (cur === toId) break;
      (GRAPH[cur] || []).forEach(function (edge) {
        var nc = cost[cur] + edge.d;
        if (cost[edge.to] === undefined || nc < cost[edge.to]) {
          cost[edge.to] = nc;
          came[edge.to] = cur;
          if (open.indexOf(edge.to) < 0) open.push(edge.to);
        }
      });
    }
    if (came[toId] === undefined && fromId !== toId) return [fromId, toId];
    var path = [toId];
    var c = toId;
    while (c !== fromId) {
      c = came[c];
      if (!c) break;
      path.push(c);
    }
    path.reverse();
    return path;
  }

  function pathToLocation(x, y, locId) {
    var start = nearestWaypoint(x, y);
    var goal = LOC_TO_WP[locId] || locId;
    if (!WAYPOINTS[goal]) goal = nearestWaypoint(WAYPOINTS.plaza.x, WAYPOINTS.plaza.y);
    var ids = findPath(start, goal);
    return ids.map(function (id) { return { id: id, x: WAYPOINTS[id].x, y: WAYPOINTS[id].y }; });
  }

  function inRect(x, y, r) {
    return x >= r.x - r.w / 2 && x <= r.x + r.w / 2 && y >= r.y - r.h / 2 && y <= r.y + r.h / 2;
  }

  function blocked(x, y) {
    if (x < 48 || y < 78 || x > 470 || y > 448) return true;
    var dx = x - 256, dy = y - 256;
    if (dx * dx + dy * dy < 26 * 26) return true;
    var onBridge = y >= 246 && y <= 268 && x >= 108 && x <= 198;
    if (!onBridge && x >= 56 && x <= 102 && y >= 70 && y <= 450) return true;
    for (var i = 0; i < HOUSES.length; i++) {
      if (inRect(x, y, HOUSES[i])) return true;
    }
    return false;
  }

  function clampWalk(x, y, nx, ny) {
    if (!blocked(nx, ny)) return { x: nx, y: ny };
    if (!blocked(nx, y)) return { x: nx, y: y };
    if (!blocked(x, ny)) return { x: x, y: ny };
    return { x: x, y: y };
  }

  function locationPoint(locId) {
    var wp = LOC_TO_WP[locId] || locId;
    return WAYPOINTS[wp] || WAYPOINTS.plaza;
  }

  var api = {
    WAYPOINTS: WAYPOINTS,
    EDGES: EDGES,
    HOUSES: HOUSES,
    LOC_TO_WP: LOC_TO_WP,
    dist: dist,
    nearestWaypoint: nearestWaypoint,
    findPath: findPath,
    pathToLocation: pathToLocation,
    blocked: blocked,
    clampWalk: clampWalk,
    locationPoint: locationPoint
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CandyLifeMap = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
