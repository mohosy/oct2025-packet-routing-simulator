const canvas = document.getElementById("net");
const ctx = canvas.getContext("2d");

const rateEl = document.getElementById("rate");
const failEl = document.getElementById("fail");
const recoverEl = document.getElementById("recover");

const deliveredEl = document.getElementById("delivered");
const droppedEl = document.getElementById("dropped");
const hopsEl = document.getElementById("hops");
const latencyEl = document.getElementById("latency");
const eventsEl = document.getElementById("events");

const nodes = [
  { id: 0, x: 100, y: 110 },
  { id: 1, x: 250, y: 70 },
  { id: 2, x: 420, y: 90 },
  { id: 3, x: 620, y: 120 },
  { id: 4, x: 720, y: 240 },
  { id: 5, x: 620, y: 360 },
  { id: 6, x: 430, y: 390 },
  { id: 7, x: 240, y: 350 },
  { id: 8, x: 100, y: 250 }
];

const links = [
  [0,1,2],[1,2,2],[2,3,2],[3,4,2],[4,5,2],[5,6,2],[6,7,2],[7,8,2],[8,0,2],
  [0,2,3],[2,4,3],[4,6,3],[6,8,3],[1,7,4],[3,5,2]
].map(([a,b,w]) => ({ a, b, w, up: true, q: 0 }));

let running = true;
let burst = 0;
let packets = [];
let delivered = 0;
let dropped = 0;
let sumHops = 0;
let sumLatency = 0;

function log(msg, color = "#a9bfd3") {
  const li = document.createElement("li");
  li.textContent = `${new Date().toLocaleTimeString()} - ${msg}`;
  li.style.color = color;
  eventsEl.prepend(li);
  if (eventsEl.children.length > 30) eventsEl.removeChild(eventsEl.lastChild);
}

function neighbors(id) {
  return links
    .filter((l) => l.up && (l.a === id || l.b === id))
    .map((l) => ({ to: l.a === id ? l.b : l.a, w: l.w + l.q * 0.12, link: l }));
}

function shortestPath(src, dst) {
  const dist = Array(nodes.length).fill(Infinity);
  const prev = Array(nodes.length).fill(-1);
  const used = Array(nodes.length).fill(false);
  dist[src] = 0;

  for (let i = 0; i < nodes.length; i += 1) {
    let u = -1;
    for (let j = 0; j < nodes.length; j += 1) {
      if (!used[j] && (u === -1 || dist[j] < dist[u])) u = j;
    }
    if (u === -1 || dist[u] === Infinity) break;
    used[u] = true;
    if (u === dst) break;

    neighbors(u).forEach((n) => {
      const nd = dist[u] + n.w;
      if (nd < dist[n.to]) {
        dist[n.to] = nd;
        prev[n.to] = u;
      }
    });
  }

  if (dist[dst] === Infinity) return null;
  const path = [];
  for (let at = dst; at !== -1; at = prev[at]) path.push(at);
  path.reverse();
  return path;
}

function enqueuePackets() {
  const perTick = Math.round(((Number(rateEl.value) + burst) / 10));
  for (let i = 0; i < perTick; i += 1) {
    let src = Math.floor(Math.random() * nodes.length);
    let dst = Math.floor(Math.random() * nodes.length);
    while (dst === src) dst = Math.floor(Math.random() * nodes.length);

    const path = shortestPath(src, dst);
    if (!path || path.length < 2) {
      dropped += 1;
      continue;
    }

    packets.push({ path, idx: 0, born: performance.now(), hops: 0 });
  }
}

function mutateLinks() {
  const failP = Number(failEl.value) / 1000;
  const recP = Number(recoverEl.value) / 1000;

  links.forEach((l) => {
    if (l.up && Math.random() < failP) {
      l.up = false;
      l.q = 0;
      log(`Link ${l.a}-${l.b} failed`, "#ff9ea8");
    } else if (!l.up && Math.random() < recP) {
      l.up = true;
      log(`Link ${l.a}-${l.b} recovered`, "#9de6bf");
    }
  });
}

function routePackets() {
  const now = performance.now();
  const next = [];

  packets.forEach((p) => {
    if (p.idx >= p.path.length - 1) {
      delivered += 1;
      sumHops += p.hops;
      sumLatency += now - p.born;
      return;
    }

    const a = p.path[p.idx];
    const b = p.path[p.idx + 1];
    const link = links.find((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a));

    if (!link || !link.up) {
      const reroute = shortestPath(a, p.path[p.path.length - 1]);
      if (!reroute) {
        dropped += 1;
        return;
      }
      p.path = [ ...p.path.slice(0, p.idx + 1), ...reroute.slice(1) ];
      next.push(p);
      return;
    }

    link.q += 1;
    p.idx += 1;
    p.hops += 1;
    next.push(p);
  });

  packets = next;
  links.forEach((l) => { l.q = Math.max(0, l.q - 0.65); });
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#0f171f";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  links.forEach((l) => {
    const n1 = nodes[l.a];
    const n2 = nodes[l.b];
    const q = Math.min(1, l.q / 10);
    if (!l.up) ctx.strokeStyle = "rgba(255,110,130,0.45)";
    else ctx.strokeStyle = `rgba(${120 + q * 120}, ${180 - q * 90}, ${255 - q * 100}, 0.72)`;
    ctx.lineWidth = 2 + q * 4;
    ctx.beginPath();
    ctx.moveTo(n1.x, n1.y);
    ctx.lineTo(n2.x, n2.y);
    ctx.stroke();
  });

  nodes.forEach((n) => {
    ctx.fillStyle = "#9ed6ff";
    ctx.beginPath();
    ctx.arc(n.x, n.y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0f171f";
    ctx.font = "bold 12px monospace";
    ctx.textAlign = "center";
    ctx.fillText(String(n.id), n.x, n.y + 4);
  });

  packets.slice(0, 80).forEach((p) => {
    const n = nodes[p.path[Math.min(p.idx, p.path.length - 1)]];
    ctx.fillStyle = "#ffe09c";
    ctx.beginPath();
    ctx.arc(n.x + (Math.random() - 0.5) * 5, n.y + (Math.random() - 0.5) * 5, 3, 0, Math.PI * 2);
    ctx.fill();
  });

  deliveredEl.textContent = String(delivered);
  droppedEl.textContent = String(dropped);
  hopsEl.textContent = delivered ? (sumHops / delivered).toFixed(2) : "0";
  latencyEl.textContent = delivered ? `${(sumLatency / delivered).toFixed(1)} ms` : "0 ms";
}

function tick() {
  if (running) {
    enqueuePackets();
    routePackets();
    mutateLinks();
    burst = Math.max(0, burst - 1.8);
  }
  draw();
}

document.getElementById("toggle").addEventListener("click", (e) => {
  running = !running;
  e.target.textContent = running ? "Pause" : "Resume";
});

document.getElementById("burst").addEventListener("click", () => {
  burst += Number(rateEl.value) * 2;
  log("Traffic burst injected", "#9ddfff");
});

document.getElementById("heal").addEventListener("click", () => {
  links.forEach((l) => { l.up = true; l.q = 0; });
  log("All links healed", "#9de6bf");
});

document.getElementById("reset").addEventListener("click", () => {
  packets = [];
  delivered = 0;
  dropped = 0;
  sumHops = 0;
  sumLatency = 0;
  burst = 0;
  eventsEl.innerHTML = "";
  log("Stats reset", "#ffd89d");
});

setInterval(tick, 100);
log("Simulator started");
