import { sculpt } from './sculpt.js';
self.onmessage = e => { const d = sculpt(e.data); self.postMessage(d, [d.v, d.i.buffer, d.p]); };
