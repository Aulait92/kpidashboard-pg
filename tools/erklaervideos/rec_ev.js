const EV=process.env.EV_DIR||'/var/tmp/ev'; require('fs').mkdirSync(EV,{recursive:true});
const { chromium } = require('playwright');
// Aufruf: APP=http://localhost:3123 [PW_CHROME=/usr/bin/google-chrome] node rec_ev.js kurz|lang
const B=process.env.APP||'http://localhost:3123';
const W=1440,H=810;const SC=W/1920;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const INIT=`(()=>{try{localStorage.setItem('pg-push-hint-dismissed',String(Date.now()))}catch(e){}
 const mk=()=>{ if(document.getElementById('__cur'))return;
 const st=document.createElement('style');st.textContent='nextjs-portal{display:none!important}#__cur{position:fixed;z-index:2147483647;left:0;top:0;width:26px;height:26px;pointer-events:none;transform:translate(-4px,-3px);transition:transform .05s}#__cur svg{filter:drop-shadow(0 2px 4px rgba(0,0,0,.35))}#__cap{position:fixed;z-index:2147483646;left:50%;bottom:34px;transform:translateX(-50%) translateY(20px);opacity:0;transition:all .45s ease;background:#0b1220;color:#fff;font:600 23px/1.3 Geist,ui-sans-serif,system-ui,sans-serif;letter-spacing:-.3px;padding:14px 26px;border-radius:999px;box-shadow:0 20px 50px -15px rgba(11,18,32,.6);display:flex;gap:16px;align-items:center;white-space:nowrap}#__cap.on{opacity:1;transform:translateX(-50%) translateY(0)}#__cap i{width:12px;height:12px;border-radius:50%;background:#2563eb;box-shadow:0 0 0 6px rgba(37,99,235,.3);display:block}#__ring{position:fixed;z-index:2147483645;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgba(37,99,235,.28);pointer-events:none;transform:scale(0);opacity:0}#__ring.go{animation:rg .5s ease-out}@keyframes rg{0%{transform:scale(.2);opacity:1}100%{transform:scale(1.6);opacity:0}}';
 document.head.appendChild(st);
 const c=document.createElement('div');c.id='__cur';c.innerHTML='<svg width="26" height="26" viewBox="0 0 24 24"><path d="M4 2l16 9.5-7 1.6-3.6 6.9z" fill="#0b1220" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';document.body.appendChild(c);
 const r=document.createElement('div');r.id='__ring';document.body.appendChild(r);
 const cap=document.createElement('div');cap.id='__cap';cap.innerHTML='<i></i><span></span>';document.body.appendChild(cap);
 const p=window.__pos||{x:${W/2},y:${H/2}};c.style.left=p.x+'px';c.style.top=p.y+'px';
 document.addEventListener('mousemove',e=>{c.style.left=e.clientX+'px';c.style.top=e.clientY+'px';window.__pos={x:e.clientX,y:e.clientY};sessionStorage.setItem('__pos',JSON.stringify(window.__pos))},true);
 document.addEventListener('mousedown',e=>{r.style.left=e.clientX+'px';r.style.top=e.clientY+'px';r.classList.remove('go');void r.offsetWidth;r.classList.add('go')},true);
 const t=location.protocol==='file:'?null:sessionStorage.getItem('__capt');if(t){cap.querySelector('span').textContent=t;cap.classList.add('on');}
};
 try{window.__pos=JSON.parse(sessionStorage.getItem('__pos'))}catch(e){}
 if(document.readyState!=='loading')mk();else document.addEventListener('DOMContentLoaded',mk);
 window.__cap=(t)=>{const cap=document.getElementById('__cap');if(!cap)return;if(t&&cap.classList.contains('on')&&cap.querySelector('span').textContent===t)return;if(!t){cap.classList.remove('on');sessionStorage.removeItem('__capt');return}sessionStorage.setItem('__capt',t);cap.classList.remove('on');setTimeout(()=>{cap.querySelector('span').textContent=t;cap.classList.add('on')},350)};
})()`;
let cur={x:W/2,y:H/2};
async function moveTo(p,x,y,ms=900){const steps=Math.max(12,Math.round(ms/16));const sx=cur.x,sy=cur.y;
 for(let i=1;i<=steps;i++){const t=i/steps;const e=t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;await p.mouse.move(sx+(x-sx)*e,sy+(y-sy)*e);await sleep(ms/steps);}cur={x,y};}
async function clickLoc(p,loc,ms=900){await loc.scrollIntoViewIfNeeded().catch(()=>{});const b=await loc.boundingBox();if(!b){console.log('nobox');return false;}
 await moveTo(p,b.x+Math.min(b.width/2,120),b.y+b.height/2,ms);await sleep(250);await p.mouse.down();await sleep(90);await p.mouse.up();return true;}
async function cap(p,t){await p.evaluate(t=>window.__cap&&window.__cap(t),t).catch(()=>{});}
async function smoothScroll(p,sel,dy,ms=1600){await p.evaluate(async([sel,dy,ms])=>{const el=sel?document.querySelector(sel):document.scrollingElement;const s=el.scrollTop,st=performance.now();
 await new Promise(r=>{const f=n=>{const t=Math.min(1,(n-st)/ms);const e=t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;el.scrollTop=s+dy*e;t<1?requestAnimationFrame(f):r()};requestAnimationFrame(f)})},[sel,dy,ms]);}
async function wheel(p,dy,ms=1600){const n=Math.round(ms/40);for(let i=0;i<n;i++){await p.mouse.wheel(0,dy/n);await sleep(40);}}

async function hoverEl(p,loc,ms=900){const b=await loc.boundingBox({timeout:4000}).catch(()=>null);if(!b)console.log('nobox',String(loc));if(b)await moveTo(p,b.x+Math.min(b.width/2,120),b.y+b.height/2,ms);}
async function hoverText(p,t,ms=900){return hoverEl(p,p.getByText(t).first(),ms);}
// Seite weich scrollen, bis das Element etwa 180 px unter dem oberen Rand steht (Karten auf „Heute“ liegen seit 19.12.2026 tiefer)
async function scrollTo(p,loc,ms=1000){const b=await loc.boundingBox({timeout:4000}).catch(()=>null);if(!b)return;const d=b.y-180;if(Math.abs(d)<40&&b.y+b.height<H-60)return;await smoothScroll(p,null,d,ms);await sleep(150);}
async function scrollTop(p,ms=700){await p.evaluate(async ms=>{const el=document.scrollingElement;const s=el.scrollTop,st=performance.now();await new Promise(r=>{const f=n=>{const t=Math.min(1,(n-st)/ms);const e=t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;el.scrollTop=s-s*e;t<1?requestAnimationFrame(f):r()};requestAnimationFrame(f)})},ms);await sleep(150);}
// Knopf/Text im Kontakt rechts (Heute mit Kontakt rechts): sichtbares Element mit genau diesem Text rechts von x=760
async function rechts(p,t,ms=800){const all=p.getByText(t,{exact:true});const n=await all.count();for(let i=0;i<n;i++){const b=await all.nth(i).boundingBox().catch(()=>null);if(b&&b.x>760&&b.y>0&&b.y<H){await moveTo(p,b.x+Math.min(b.width/2,120),b.y+b.height/2,ms);return true;}}console.log('nobox rechts',t);return false;}
// Termin in der Karte „Termine“ auf „Heute“ (Stand 19.12.2026: Wartet auf Sie, Neue Leads, Wie lief es?, Heute fällig, Termine)
const termineItem=p=>p.locator('#termine').locator('..').getByText('Verena Martin').first();
const cardHead=(p,id,t)=>p.locator('#'+id).locator('..').getByText(t).first();
const CARDS='file://'+__dirname+'/cards/';
const VERSION=process.argv[2];
// Teilaufnahme bei knappem Speicher (Dev-Server zwischendurch neu starten): EV_PART=langA EV_FROM=0 EV_TO=8 node rec_ev.js lang
// schreibt langA.json/langA_log.json; danach mux.py je Teil und die Teile aneinanderhängen.
const PART=process.env.EV_PART||VERSION;
const scenes=JSON.parse(require('fs').readFileSync(EV+'/'+VERSION+'.json')).slice(+(process.env.EV_FROM||0),process.env.EV_TO!=null?+process.env.EV_TO+1:undefined);
if(PART!==VERSION)require('fs').writeFileSync(EV+'/'+PART+'.json',JSON.stringify(scenes,null,1));
async function nav(p,name){const l=p.getByRole('link',{name:new RegExp('^\\s*'+name)}).first();const href=await l.getAttribute('href').catch(()=>null);await clickLoc(p,l);if(href){const ok=await p.waitForURL(u=>u.pathname===href.split('?')[0],{timeout:15000}).then(()=>true).catch(()=>false);if(!ok){console.log('nav fallback',name);await p.goto(B+href,{waitUntil:'load',timeout:15000}).catch(()=>{});}}await p.waitForLoadState('networkidle',{timeout:5000}).catch(()=>{});await sleep(900);}
let CUR='';
async function go(p,u){await p.goto(B+u,{waitUntil:'load',timeout:15000}).catch(()=>{});await p.waitForLoadState('networkidle',{timeout:5000}).catch(()=>{});await sleep(150);await cap(p,CUR);}
const A={
 intro: async p=>{await p.goto(CARDS+'ev_intro_'+VERSION+'.html');await p.evaluate(()=>sessionStorage.clear());},
 outro: async p=>{await p.goto(CARDS+'ev_outro.html');await p.evaluate(()=>{sessionStorage.clear();const c=document.getElementById('__cap');if(c)c.classList.remove('on')});},
 heute: async p=>{const t0=Date.now();const L=m=>process.env.EV_DEBUG&&console.log(m,Date.now()-t0);await go(p,'/buyer');L('go');await p.waitForSelector('#termine',{state:'attached',timeout:15000}).catch(()=>{});L('sel');await sleep(600);await hoverEl(p,cardHead(p,'chats','Wartet auf Sie'),900);await sleep(600);await hoverEl(p,cardHead(p,'faellig','Heute fällig'),900);L('h1');await sleep(500);await scrollTo(p,cardHead(p,'termine','Termine'),1000);await hoverEl(p,termineItem(p),800);L('h2');await sleep(500);await scrollTo(p,cardHead(p,'anrufen','Anrufen'),900);await hoverEl(p,cardHead(p,'anrufen','Anrufen'),700);L('h3');},
 // Am Desktop ist rechts schon die erste Aufgabe offen; Klick auf den Termin zeigt den Kontakt mit der Zusammenfassung
 termin: async p=>{if(!/\/buyer$/.test(new URL(p.url()).pathname))await go(p,'/buyer');await scrollTo(p,termineItem(p),900);await clickLoc(p,termineItem(p));await sleep(1500);const pr=await p.getByText('Präsentation',{exact:true}).filter({visible:true}).first().boundingBox().catch(()=>null);if(pr)await moveTo(p,pr.x-60,pr.y+75,1200);else console.log('nobox Präsentation');},
 nachrichten_chat: async p=>{await nav(p,'Nachrichten');await clickLoc(p,p.getByText('Eva Pohl').first());await sleep(1200);await moveTo(p,1100*SC,600*SC,1000);},
 kontakte_pipeline: async p=>{await nav(p,'Kontakte');await sleep(600);await clickLoc(p,p.getByText('Pipeline').first());await sleep(1200);await moveTo(p,1300*SC,520*SC,1100);},
 // Sprungmarken oben auf Wachstum entfallen (20.12.2026): zum Werbebudget weich scrollen (#budget)
 // Wachstum neu (19.11.2026): oben „Rechnet sich das?“, darunter „Vom Lead zum Kunden“ (data-trichter), Werbebudget weiter unten
 wachstum_zahlen: async p=>{await nav(p,'Wachstum');await p.locator('[data-trichter]').first().waitFor({timeout:15000}).catch(()=>{});await hoverText(p,'Rechnet sich das?',700);await sleep(300);for(const t of ['Leads','Termine','Kunden']){const l=p.locator('[data-trichter]').getByText(t,{exact:true}).first();await hoverEl(p,l,600);await sleep(250);}await scrollTo(p,p.locator('#budget').first(),1300);await sleep(700);await hoverEl(p,p.getByText(/^pro Tag · Betrag zum Ändern/).first(),800);},
 nav: async p=>{await go(p,'/buyer');await sleep(500);for(const y of [195,260,325,390]){await moveTo(p,130*SC,y*SC,700);await sleep(650);} },
 heute_lang: async p=>{await go(p,'/buyer');await p.waitForSelector('#termine',{state:'attached',timeout:15000}).catch(()=>{});await sleep(500);for(const [id,t] of [['chats','Wartet auf Sie'],['ergebnis','Wie lief es?'],['faellig','Heute fällig'],['termine','Termine'],['anrufen','Anrufen']]){await scrollTo(p,cardHead(p,id,t),800);await hoverEl(p,cardHead(p,id,t),800);await sleep(650);}await scrollTop(p,900);await moveTo(p,1060,260,1000);},
 braucht: async p=>{await scrollTop(p,500);const l=p.getByText('Franziska Albrecht').first();const b=await l.boundingBox();if(b){await moveTo(p,b.x+60,b.y+10,900);await sleep(900);}const a=p.getByRole('button',{name:/Antworten/}).first();const bb=await a.boundingBox();if(bb)await moveTo(p,bb.x+bb.width/2,bb.y+bb.height/2,900);},
 // Stand 19.12.2026: Abschluss und Verloren nicht mehr als eigene Knöpfe; im schmalen Kontakt rechts über den Phasen-Chip („Phase ändern“)
 phase: async p=>{const chip=p.getByRole('button',{name:/Termin vereinbart/}).filter({visible:true}).first();await hoverEl(p,chip,900);await sleep(700);await clickLoc(p,chip,500);await sleep(900);const d=p.getByRole('dialog').filter({visible:true}).first();for(const t of ['Abschluss','Kein Interesse']){await hoverEl(p,d.getByText(t,{exact:true}).first(),800);await sleep(700);}await clickLoc(p,d.getByText('Abbrechen',{exact:true}).first(),800);await sleep(400);},
 // Kopf des Kontakts (19.12.2026): Anrufen, Chat, Wiedervorlage, Mehr; „Erreicht / Nicht erreicht“ erst nach dem Anruf (nicht klicken: tel:)
 aktionen: async p=>{for(const t of ['Anrufen','Chat','Wiedervorlage']){await rechts(p,t,700);await sleep(650);}await rechts(p,'Mehr',700);await sleep(300);},
 // Stand 19.11.2026: Kontakt rechts ist eine eigene scrollbare <section>; Angaben, Dokumente, „Notizen & Verlauf“ liegen weiter unten
 notizen: async p=>{const pane=async(t,ms)=>p.evaluate(async([t,ms])=>{const s=[...document.querySelectorAll('section')].find(e=>e.scrollHeight>e.clientHeight+50&&e.getBoundingClientRect().left>500);if(!s)return;const h=[...s.querySelectorAll('*')].find(e=>e.children.length===0&&e.textContent.trim()===t);if(!h)return;const d=h.getBoundingClientRect().top-s.getBoundingClientRect().top-90;const a=s.scrollTop,st=performance.now();await new Promise(r=>{const f=n=>{const k=Math.min(1,(n-st)/ms);const e=k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2;s.scrollTop=a+d*e;k<1?requestAnimationFrame(f):r()};requestAnimationFrame(f)})},[t,ms]);
  await moveTo(p,1060,420,700);await pane('Angaben',1300);await sleep(200);await hoverEl(p,p.getByText('Angaben',{exact:true}).first(),700);await sleep(600);await pane('Notizen & Verlauf',1300);await sleep(200);await hoverEl(p,p.getByText('Notizen & Verlauf',{exact:true}).first(),700);},
 // Link „Vorbereiten: Angebot rechnen“ in der Terminzeile; Seite neu (19.11.2026): „Angebot für den Termin“ (Beiträge eintragen), oben „Präsentation öffnen“
 vorbereiten: async p=>{await clickLoc(p,p.locator('[data-termin-vorbereiten]').first());await p.waitForURL(/vorbereitung/,{timeout:15000}).catch(()=>{});await p.waitForLoadState('networkidle',{timeout:5000}).catch(()=>{});await sleep(700);await cap(p,CUR);await hoverText(p,'Angebot für den Termin',1000);await sleep(400);await hoverEl(p,p.getByText('Beitrag fehlt').first(),800);await sleep(700);await hoverEl(p,p.getByText('Präsentation öffnen').filter({visible:true}).first(),900);},
 // Stand 29.11.2026: Wiedervorlagen stehen ganz oben in „Heute fällig“ (Erledigt, Morgen), dort auch „Anrufliste starten“
 // Stand 19.12.2026: je Zeile ein Hauptknopf „Anrufen“, „Morgen wieder“ und „Erledigt“ unter „…“ (Mehr zu …); oben „Anrufliste starten“. Menü mit erneutem Klick schließen: Escape schließt auch den Kontakt rechts
 anrufliste: async p=>{await go(p,'/buyer');await sleep(400);const f=cardHead(p,'faellig','Heute fällig');await scrollTo(p,f,900);await hoverEl(p,f,800);await sleep(400);await hoverEl(p,p.locator('[data-ueberfaellig]').first(),800);await sleep(900);const k=p.locator('[data-faellig-knoepfe]').first();await hoverEl(p,k.getByText('Anrufen',{exact:true}).first(),800);await sleep(700);const m=k.getByRole('button',{name:/^Mehr zu/}).first();await clickLoc(p,m,700);await sleep(700);for(const t of ['Morgen wieder','Erledigt']){await hoverEl(p,p.getByRole('menuitem',{name:t}).or(p.getByText(t,{exact:true})).filter({visible:true}).first(),600);await sleep(500);}await clickLoc(p,m,700);await sleep(500);await hoverEl(p,p.getByRole('button',{name:/Anrufliste starten/}).first(),900);},
 nachrichten: async p=>{await nav(p,'Nachrichten');await moveTo(p,450*SC,500*SC,1000);await sleep(400);await moveTo(p,450*SC,700*SC,800);},
 chat: async p=>{await clickLoc(p,p.getByText('Eva Pohl').first());await sleep(1200);await moveTo(p,1100*SC,560*SC,900);await sleep(600);await p.evaluate(async()=>{const els=[...document.querySelectorAll('*')].filter(e=>e.scrollHeight>e.clientHeight+50&&getComputedStyle(e).overflowY.match(/auto|scroll/)&&e.getBoundingClientRect().left>500&&e.getBoundingClientRect().left<900);const el=els[0];if(!el)return;const s=el.scrollTop;const st=performance.now();await new Promise(r=>{const f=n=>{const t=Math.min(1,(n-st)/2500);el.scrollTop=s-600*(t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2);t<1?requestAnimationFrame(f):r()};requestAnimationFrame(f)});await new Promise(r=>setTimeout(r,1500));const s2=el.scrollTop;const st2=performance.now();await new Promise(r=>{const f=n=>{const t=Math.min(1,(n-st2)/2500);el.scrollTop=s2+700*(t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2);t<1?requestAnimationFrame(f):r()};requestAnimationFrame(f)});});await moveTo(p,1500*SC,560*SC,1000);},
 // „Übernehmen“ (Titel „Selbst schreiben, der Assistent pausiert …“, Stand 17.11.2026)
 selbst: async p=>{const s=p.getByRole('button',{name:'Übernehmen'}).filter({visible:true}).first();const b=await s.boundingBox();if(b){await moveTo(p,b.x+b.width/2,b.y+b.height/2,900);await sleep(900);}const i=p.getByPlaceholder(/Nachricht/).first();const ib=await i.boundingBox();if(ib)await moveTo(p,ib.x+150,ib.y+ib.height/2,900);},
 // Stand 19.12.2026 (UX-Paket 2): Knopf „Nächsten Schritt festlegen“ statt „Festlegen“, Pipeline-Karte „Kein nächster Schritt“
 kontakte: async p=>{await nav(p,'Kontakte');await hoverEl(p,p.locator('th',{hasText:'Phase'}).first(),900);await sleep(500);await hoverEl(p,p.locator('th',{hasText:'Nächster Schritt'}).first(),900);await sleep(400);await wheel(p,420,1500);await sleep(300);await hoverEl(p,p.getByRole('button',{name:'Nächsten Schritt festlegen'}).filter({visible:true}).first(),900);},
 pipeline: async p=>{await smoothScroll(p,null,-2000,600);await clickLoc(p,p.getByText('Pipeline').first());await sleep(1200);await moveTo(p,700*SC,500*SC,900);await sleep(600);await moveTo(p,1250*SC,500*SC,1200);await sleep(600);await hoverEl(p,p.getByText('Verloren',{exact:true}).filter({visible:true}).first(),900);},
 wachstum: async p=>{await nav(p,'Wachstum');await p.locator('[data-trichter]').first().waitFor({timeout:15000}).catch(()=>{});await hoverText(p,'Rechnet sich das?',800);await sleep(900);await p.evaluate(async()=>{const h=[...document.querySelectorAll('*')].find(e=>e.children.length===0&&e.textContent.trim()==='Vom Lead zum Kunden');const el=document.scrollingElement;if(!h)return;const d=h.getBoundingClientRect().top-90;const a=el.scrollTop,st=performance.now();await new Promise(r=>{const f=n=>{const k=Math.min(1,(n-st)/1200);const e=k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2;el.scrollTop=a+d*e;k<1?requestAnimationFrame(f):r()};requestAnimationFrame(f)})});await hoverText(p,'Vom Lead zum Kunden',700);await sleep(300);for(const t of ['Leads','erreicht','Termine','Kunden']){const l=p.locator('[data-trichter]').getByText(t,{exact:true}).first();await hoverEl(p,l,700);await sleep(500);}},
 budget: async p=>{await scrollTo(p,p.locator('#budget').first(),1300);await sleep(600);await hoverEl(p,p.getByText(/^pro Tag · Betrag zum Ändern/).first(),800);await sleep(700);await p.getByText('Produkte',{exact:true}).last().scrollIntoViewIfNeeded().catch(()=>{});await hoverEl(p,p.getByText('Produkte',{exact:true}).last(),700);await sleep(500);await p.getByText('Pause / Urlaub',{exact:true}).first().scrollIntoViewIfNeeded().catch(()=>{});await hoverText(p,'Pause / Urlaub',700);},
 kalender: async p=>{await go(p,'/buyer/kalender');await sleep(600);await moveTo(p,620*SC,250*SC,900);await sleep(700);await wheel(p,330,1600);await moveTo(p,700*SC,560*SC,900);},
 team: async p=>{await go(p,'/buyer/team');await sleep(600);await moveTo(p,900*SC,250*SC,900);await sleep(600);await moveTo(p,800*SC,570*SC,900);},
};
(async()=>{
 const b=await chromium.launch(process.env.PW_CHROME?{executablePath:process.env.PW_CHROME}:{});
 const c0=await b.newContext({viewport:{width:W,height:H},locale:'de-DE',timezoneId:'Europe/Berlin'});
 const q=await c0.newPage();await q.goto(B+'/login');await q.fill('input[type=email]','demo@pg.local');await q.fill('input[type=password]','Demo12345!');await q.click('button[type=submit]');await q.waitForURL(u=>!u.pathname.startsWith('/login'),{timeout:90000}).catch(()=>{});await q.waitForTimeout(1500);
 await q.goto(B+'/buyer',{waitUntil:'networkidle'}).catch(()=>{});await q.waitForTimeout(1500);
 for(let i=0;i<4;i++){const l=q.locator('button[aria-label="Video ausblenden"], button[aria-label="Hinweis ausblenden"]').filter({visible:true}).first();if(!(await l.count()))break;await l.click().catch(()=>{});await q.waitForTimeout(900);}
 // Banner „KI-Hilfe und gemeinsames Anzeigenlernen“ (24.11.2026) vor der Aufnahme bestätigen, sonst steht es über jeder Seite
 {const b=q.locator('[data-datennutzung-verstanden]').filter({visible:true}).first();if(await b.count()){await b.click().catch(()=>{});await q.waitForTimeout(1500);}}
 for(const u of (process.env.EV_WARM?process.env.EV_WARM.split(','):['/buyer','/buyer/chats','/buyer/kontakte','/buyer/kontakte?modus=pipeline','/buyer/kalender','/buyer/wachstum','/buyer/team'])){await q.goto(B+u,{waitUntil:'networkidle'}).catch(()=>{});}
 const state=await c0.storageState();await c0.close();
 const ctx=await b.newContext({viewport:{width:W,height:H},locale:'de-DE',timezoneId:'Europe/Berlin',storageState:state,recordVideo:{dir:EV+'/raw_'+PART,size:{width:W,height:H}}});
 await ctx.addInitScript(INIT);
 const p=await ctx.newPage(); p.setDefaultTimeout(5000); const T0=Date.now();
 if(scenes[0].act!=='intro'){await p.goto(B+'/buyer',{waitUntil:'load',timeout:60000}).catch(()=>{});await sleep(2500);}else await p.goto('about:blank'); await sleep(300);
 const log=[];
 for(const s of scenes){
   const st=(Date.now()-T0)/1000; log.push(st);
   CUR=s.cap||''; await cap(p,CUR);
   try{await A[(VERSION==='lang'&&A[s.act+'_lang'])?s.act+'_lang':s.act](p);}catch(e){console.log('ERR',s.act,e.message);}
   if(s.cap) await cap(p,s.cap);
   if(s.cap===''){} 
   const need=s.dur+0.9 - ((Date.now()-T0)/1000-st);
   if(need>0) await sleep(need*1000);
 }
 const end=(Date.now()-T0)/1000;
 await p.close(); const v=await p.video().path(); await ctx.close(); await b.close();
 require('fs').writeFileSync(EV+'/'+PART+'_log.json',JSON.stringify({video:v,starts:log,end}));
 console.log(VERSION,v,end);
})();
