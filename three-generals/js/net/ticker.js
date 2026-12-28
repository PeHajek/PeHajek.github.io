// Časovač ve vlastním vlákně. Prohlížeč ve skrytém okně zpomaluje běžné časovače,
// ale tenhle ne, takže hra u hostitele běží dál.
export function startTicker(ms, fn) {
  let worker = null, timer = null;
  try {
    worker = new Worker(new URL('./tick-worker.js', import.meta.url));
    worker.onmessage = fn; worker.postMessage(ms);
    worker.onerror = () => { worker.terminate(); worker = null; if (!timer) timer = setInterval(fn, ms); };
  } catch { timer = setInterval(fn, ms); }
  return () => { worker?.terminate(); worker = null; clearInterval(timer); };
}
