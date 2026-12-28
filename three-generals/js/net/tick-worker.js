let t; onmessage = (e) => { clearInterval(t); t = setInterval(() => postMessage(0), e.data); };
