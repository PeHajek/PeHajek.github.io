// Mluvené hlášky. Mluví český hlas, který je součástí počítače (na Macu Zuzana), nic se nestahuje ani neposílá.
// Když počítač český hlas nemá, hra mlčí a zůstávají psaná hlášení.
const LOOK = { pechota: ['strelec', 'raketak'], stroj: ['dzip', 'tank', 'protiletadlo', 'zvlastni'], vzduch: ['vrtulnik'], sberac: ['sberac'], buldozer: ['buldozer'], lod: ['clun', 'lod'], ponorka: ['ponorka'], specialista: ['specialista'], elita: ['elita'] };
const KIND = {}; for (const k in LOOK) for (const r of LOOK[k]) KIND[r] = k;
// Hlas frakce: výška, rychlost
const TONE = { unie: [1.12, 1.18], dynastie: [0.78, 1.02], duna: [1.4, 1.28], imperium: [0.4, 0.95], hlasatel: [1, 1.14] };
const SHIFT = { pechota: 0.08, stroj: -0.06, vzduch: 0.16, sberac: 0.02, buldozer: -0.08, lod: -0.1, ponorka: -0.16, specialista: -0.03, elita: -0.05 };
// Společné věty podle druhu jednotky
const ROLE = {
  pechota: { vyber: ['Pěchota čeká.', 'Zbraně nabité.'], presun: ['Vyrážíme.', 'Poklusem!'], ukryt: ['Mizíme pod zem.', 'Do tunelu, rychle!', 'Nikdo nás neuvidí.'], utok: ['Kryjte nás!', 'Palte!'] },
  stroj: { vyber: ['Motor běží.', 'Posádka na místě.'], presun: ['Šlapeme na plyn.', 'Rozjíždíme se.'], ukryt: ['Vjíždíme do tunelu.', 'Zhasínáme světla.'], utok: ['Cíl v hledáčku.', 'Nabito, pal!'] },
  vzduch: { vyber: ['Jsme ve vzduchu.', 'Rotory v pořádku.'], presun: ['Měníme kurz.', 'Letíme tam.'], utok: ['Jdeme na ně shora.', 'Střely připravené.'] },
  sberac: { vyber: ['Jedu pro krystaly.', 'Peníze na cestě.'], presun: ['Už tam jedu.', 'Těžba počká.'], ukryt: ['Schovám náklad.'] },
  buldozer: { vyber: ['Co mám postavit?', 'Nářadí je připravené.', 'Radlice je dole.'], presun: ['Už tam jedu.', 'Uhněte, jede stroj.'], prace: ['Dám se do práce.', 'Postavím to.', 'Základy budou hned.'], ukryt: ['Parkuju pod zem.'] },
  lod: { vyber: ['Posádka na palubě.', 'Moře je klidné.'], presun: ['Zvedáme kotvy.', 'Plnou parou vpřed.'], utok: ['Děla na cíl!', 'Pálíme z moře.'] },
  ponorka: { vyber: ['Tiše, posloucháme.', 'Periskop dole.'], presun: ['Plujeme pod hladinou.', 'Neuvidí nás.'], utok: ['Torpéda připravená.', 'Torpédo ven!'] },
};
// Jednotky se schopností: každá mluví po svém
const SPEC = {
  unie: { vyber: ['Rušička naladěna.', 'Slyšíme každou jejich vysílačku.', 'Výpadek na povel.'], presun: ['Přesouváme vysílač.', 'Hlídejte nás, nemáme zbraně.'], schopnost: ['Zhasínám jim světla!', 'Výpadek spuštěn!', 'Ticho na všech kanálech.'] },
  dynastie: { vyber: ['Velitelství na pásech.', 'Vlajka vlaje.', 'Moji muži čekají.'], presun: ['Následujte vlajku.', 'Vedu kolonu.'], utok: ['Půjdu první!', 'Všichni za mnou!'], schopnost: ['Celé vojsko, pal!', 'Teď, bratři a sestry!', 'Za vlajkou, vpřed!'] },
  duna: { vyber: ['Vrták se točí.', 'Kam to prokopeme?', 'Místo pro pět, nastupovat.'], presun: ['Zatím jedeme po povrchu.', 'Šetřím vrták.'], schopnost: ['Držte si přilby, jdeme dolů!', 'Uvidíme se na druhé straně!', 'Kopeme!'] },
  imperium: { vyber: ['Pec je žhavá.', 'Přines železo.'], presun: ['Kovárna se valí.', 'Pomalu, ale jistě.'], schopnost: ['Z vraků povstane ocel!', 'Kujeme nový tank.'] },
};
// Vrcholné jednotky: bombardér, dvouhlavňový tank, tankový pirát
const TOP = {
  unie: { vyber: ['Bombardér ve vzduchu.', 'Pumovnice je plná.', 'Vidíme je z výšky.'], presun: ['Měníme kurz.', 'Držíme výšku.'], utok: ['Otvíráme pumovnici!', 'Nálet začíná!', 'Pumy pryč za tři, dva, jedna.'] },
  dynastie: { vyber: ['Obě hlavně nabité.', 'Země se třese.', 'Nic většího tu není.'], presun: ['Pomalu, ale nezastavitelně.', 'Cestu uvolníme sami.'], utok: ['Levá, pravá, pal!', 'Dvakrát, pro jistotu!', 'Zbude po nich kráter!'], ukryt: ['Snad se tam vejdu.'] },
  duna: { vyber: ['Komu vezmeme tank?', 'Klíčky nepotřebuju.', 'Jen ukaž, který chceš.'], presun: ['Po špičkách.', 'Nikdo mě neviděl.'], utok: ['Tenhle bude náš!', 'Vystupovat, přebírám řízení!', 'Skáču na něj!'], ukryt: ['Tady počkám na kořist.'] },
};
// Vlastní věty frakcí
const OWN = {
  unie: { vyber: ['Unie slyší.', 'Systémy v pořádku.', 'Data přijata.'], presun: ['Trasa potvrzena.', 'Kurz zadán.'], utok: ['Cíl zaměřen.', 'Přesný zásah zaručen.'] },
  dynastie: { vyber: ['Dynastie stojí při tobě.', 'Čekáme na povel.', 'Řady jsou sevřené.'], presun: ['Postupujeme společně.', 'Pochodujeme.'], utok: ['Za Dynastii!', 'Nikdo neuhne.'] },
  duna: { vyber: ['Poušť nás skrývá.', 'Jsme tu, šéfe.', 'Tak co podnikneme?'], presun: ['Mizíme.', 'Než mrkneš, jsme tam.'], utok: ['Ani nás neuvidí!', 'Udeř a zmiz!'] },
  imperium: { vyber: ['Impérium čeká.', 'Mluv.', 'Ocel je připravená.'], presun: ['Nic nás nezastaví.', 'Drtíme cestu.'], utok: ['Rozdrtit!', 'Nezůstane kámen na kameni.'] },
};

export class Voice {
  constructor(sound, volume = 0.7) { this.sound = sound; this.volume = volume; this.log = []; this.queue = []; this.now = null; this.used = {}; this.last = {}; this.api = typeof speechSynthesis === 'undefined' ? null : speechSynthesis; if (this.api) { this.find(); this.api.addEventListener?.('voiceschanged', () => this.find()); } }
  // Jen hlas uložený v počítači; hlasy z internetu by posílaly text ven.
  find() { const l = this.api.getVoices().filter((v) => /^cs/i.test(v.lang) && v.localService !== false); this.voice = l.find((v) => /enhanced|premium|vylepš/i.test(v.name)) || l[0] || this.voice || null; }
  get level() { return this.sound.volume ? this.volume : 0; }
  setVolume(v) { this.volume = v; if (!v) this.stop(); }
  stop() { this.queue = []; this.end(); this.api?.cancel(); }
  end() { clearTimeout(this.guard); this.now = null; this.sound.duck?.(false); }
  speak(p) {
    this.now = p; this.log.push(p.text); if (this.log.length > 40) this.log.shift(); const u = (p.u = new SpeechSynthesisUtterance(p.text)), [pitch, rate] = TONE[p.who]; u.voice = this.voice; u.lang = this.voice.lang; u.pitch = Math.max(0.1, Math.min(2, pitch + (p.shift || 0))); u.rate = rate; u.volume = this.level * (p.who === 'hlasatel' ? 1 : 0.8);
    const done = () => { if (this.now !== p) return; this.end(); this.next(); }; u.onend = u.onerror = done; u.onstart = () => { p.on = true; }; this.guard = setTimeout(() => { if (this.now === p) { this.api.cancel(); done(); } }, 6500); this.sound.duck?.(p.who === 'hlasatel'); this.api.speak(u);
  }
  next() { const t = performance.now(); while (this.queue.length) { const p = this.queue.shift(); if (t - p.t < 6000) return this.speak(p); } }
  // Hlasatel má přednost před jednotkami. Stejnou zprávu neopakuje dřív než za gap ms, starou zahodí.
  say(text, key = text, gap = 8000) {
    if (!this.voice || !this.level) return false; const t = performance.now(); if (t - (this.last[key] ?? -1e9) < gap) return false; this.last[key] = t; const p = { text, who: 'hlasatel', t };
    if (this.now?.who === 'hlasatel') { if (this.queue.length < 2) this.queue.push(p); return true; } this.replace(p); return true;
  }
  // Prohlížeč někdy zahodí větu řečenou hned po zrušení předchozí, proto krátká pauza.
  replace(p) { const busy = !!this.now; this.end(); if (!busy) return this.speak(p); this.api.cancel(); this.now = p; setTimeout(() => { if (this.now === p) { if (this.level) this.speak(p); else this.end(); } }, 60); }
  // Odpověď jednotky: vyber, presun, utok, prace, ukryt
  unit(what, units, faction) {
    if (!this.voice || !this.level || !units.length) return false; const t = performance.now(), n = this.now, gap = what === 'vyber' ? 2200 : 1500; if (n?.who === 'hlasatel' || t - (this.last.unit ?? -1e9) < (n?.what === 'vyber' && what !== 'vyber' ? 350 : gap)) return false;
    const c = {}; for (const u of units) { const k = KIND[u.def.role]; c[k] = (c[k] || 0) + 1; } const kind = Object.keys(c).reduce((a, b) => (c[b] > c[a] ? b : a)), R = kind === 'elita' ? TOP[faction] : kind === 'specialista' ? SPEC[faction] : ROLE[kind], pool = [...(R[what] || R.presun), ...(kind === 'sberac' || kind === 'buldozer' ? [] : OWN[faction][what] || [])], fresh = pool.filter((x) => !(this.used[what] || []).includes(x)), text = (fresh.length ? fresh : pool)[Math.floor(Math.random() * (fresh.length || pool.length))];
    this.used[what] = [...(this.used[what] || []), text].slice(-3); this.last.unit = t; this.replace({ text, who: faction, shift: SHIFT[kind], what, t }); return true;
  }
}
