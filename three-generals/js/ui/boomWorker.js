// Zvuky střelby se počítají v samostatném vlákně, aby se obraz na začátku bitvy nezadrhával.
import { render } from './boom.js';
onmessage = ({ data: list }) => { for (const [kind, i] of list) { const d = render(kind, i); postMessage([kind, i, d], [d.buffer]); } postMessage(null); };
