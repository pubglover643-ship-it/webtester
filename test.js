const fs = require("fs");

const urls = fs.readFileSync("urls.txt", "utf8")
  .split("\n").map(s => s.trim())
  .filter(s => s && !s.startsWith("#"));

const rounds = 20;       // requests per URL
const delayMs = 500;     // pause between requests
const timeoutMs = 1000;  // give up after this long

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function timeOnce(url) {
  const start = performance.now();
  try {
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
    await res.arrayBuffer(); // include download time
    return { ok: res.ok, ms: performance.now() - start, reason: "HTTP " + res.status };
  } catch (e) {
    const reason = e.name === "TimeoutError" ? "timeout" : (e.cause?.code || e.message);
    return { ok: false, ms: performance.now() - start, reason };
  }
}

(async () => {
  if (!urls.length) {
    console.log("No URLs found in urls.txt");
    process.exit(1);
  }
  let totalFails = 0;
  for (const url of urls) {
    console.log("Testing " + url);
    const times = [];
    const fails = {};
    for (let i = 1; i <= rounds; i++) {
      const r = await timeOnce(url);
      console.log(`  Run ${i}: ${r.ok ? "OK" : "FAILED"} (${r.reason}) ${r.ms.toFixed(0)} ms`);
      if (r.ok) times.push(r.ms);
      else { fails[r.reason] = (fails[r.reason] || 0) + 1; totalFails++; }
      await sleep(delayMs);
    }
    console.log(`  -- ok=${times.length} fail=${rounds - times.length}`);
    for (const [k, v] of Object.entries(fails)) console.log(`     ${k}: ${v}`);
    if (times.length) {
      const avg = times.reduce((a, b) => a + b, 0) / times.length;
      console.log(`  Avg ${avg.toFixed(0)} ms | Min ${Math.min(...times).toFixed(0)} | Max ${Math.max(...times).toFixed(0)}`);
    }
  }
  if (totalFails) process.exitCode = 1; // marks the workflow run as failed
})();
