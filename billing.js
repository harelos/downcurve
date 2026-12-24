// Halflife — Play Billing (Digital Goods API) + paywall. Loaded after the app.
// 3.0 (19.12.2026): Google Play sells one product, pro_yearly (7-day trial); $14.99 is the US price
// Play sells (since 24.12.2026, was $6.99); the installed app shows the price Play returns (getDetails).
(function(){'use strict';
const CFG={"key": "dc_ent", "event": "halflife-pro-changed", "app": "Halflife", "accent": "#38BDF8", "bg": "#0B0F14", "p1": "#10161E", "line": "#1F2A37", "ink": "#E8EEF5", "mut": "#94A3B8", "title": "Find your real coffee cutoff", "sub": "Free forever: unlimited logging, the 5-hour curve and your sleep cutoff. Pro fits it to your body.", "benefits": ["<b>Personal half-life</b>: fast to slow metabolizer, 3.5 to 7 hours", "<b>Sleep Correlation Insights</b>: 1-tap morning check-in, bedtime caffeine vs your sleep over 14 nights", "<b>Last safe coffee reminder</b>: a ping 30 minutes before your cutoff", "<b>My Drinks</b> as 1-tap buttons + <b>30-day caffeine history</b>"], "plans": [{"key": "pro_yearly", "name": "Pro Yearly", "price": "$14.99", "per": "/yr", "tag": "Cancel anytime in Google Play", "hero": true}], "grants": {"pro_yearly": "pro"}};
// --- shared body v3 (23.12.2026) ---
// v3: the sheet says what happens today and on day 7 (every plan sold has a 7-day trial in Play),
// a purchase is confirmed by the tbg-billing-ack Worker (TBG_CONFIG.ackUrl).
// v2 fixes: shows only plans Google Play actually sells (getDetails), so a missing
// lifetime/add-on is never preselected ("Could not start checkout"); Pro follows the
// active purchases Play reports (a lapsed subscription ends Pro); paywall_viewed event;
// purchases are sent to TBG_CONFIG.ackUrl when set (Play refunds anything not
// acknowledged by a server within 3 days, and the Digital Goods API v2 has no
// acknowledge() of its own); text >= 13px and taps >= 44px.
const BILLING='https://play.google.com/billing';
const KIT=window.TBG_CONFIG||{};
let dgs=null,ready=false,sellable=null,ent=read();
let selected=pickDefault();
function pickDefault(){const list=plans();const h=list.find(p=>p.hero)||list[0];return h?h.key:null}
function plans(){return sellable?CFG.plans.filter(p=>sellable.has(p.key)):CFG.plans.filter(p=>!p.optional)}
function read(){try{return JSON.parse(localStorage.getItem(CFG.key))||{pro:false}}catch{return{pro:false}}}
function write(e){ent=e;try{localStorage.setItem(CFG.key,JSON.stringify(e))}catch{}document.dispatchEvent(new CustomEvent(CFG.event,{detail:e}))}
function track(n,p){try{if(window.TBG)window.TBG.track(n,p)}catch{}}
async function init(){if(typeof window.getDigitalGoodsService!=='function')return;try{dgs=await window.getDigitalGoodsService(BILLING);if(!dgs)return;ready=true;await refreshOwned();await refreshPrices()}catch(e){console.warn('[billing]',e)}}
async function refreshOwned(){if(!ready)return;try{const ps=(await dgs.listPurchases())||[];const pro=ps.some(p=>CFG.grants[p.itemId]==='pro');for(const p of ps)ack(p.itemId,p.purchaseToken);write({pro});if(pro)closePaywall()}catch(e){console.warn(e)}}
async function refreshPrices(){if(!ready||!dgs.getDetails)return;try{const d=(await dgs.getDetails(CFG.plans.map(p=>p.key)))||[];const by={};d.forEach(x=>by[x.itemId]=x);sellable=new Set(Object.keys(by));CFG.plans.forEach(p=>{const a=by[p.key]&&by[p.key].price;if(a&&a.value!=null){p.price=fmt(a);}});if(!plans().some(p=>p.key===selected))selected=pickDefault();if(document.getElementById('pwPlans'))renderPlans()}catch{}}
function fmt(a){try{return new Intl.NumberFormat(undefined,{style:'currency',currency:a.currency}).format(+a.value)}catch{return(a.currency==='USD'?'$':a.currency+' ')+a.value}}
function ack(sku,token){if(!KIT.ackUrl||!token)return;try{fetch(KIT.ackUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pkg:KIT.pkg,sku,token}),keepalive:true}).catch(()=>{})}catch{}}
async function buy(key){if(!key){toast('Not available on Google Play yet.');return}if(!ready||typeof window.PaymentRequest!=='function'){toast('Purchases open in the installed app from Google Play.');return}try{track('checkout_started',{sku:key});const req=new PaymentRequest([{supportedMethods:BILLING,data:{sku:key}}],{total:{label:CFG.app,amount:{currency:'USD',value:'0'}}});const resp=await req.show();const token=resp.details&&resp.details.token;await resp.complete('success');ack(key,token);track('purchase_completed',{sku:key});write({pro:CFG.grants[key]==='pro'||ent.pro});closePaywall();toast('Unlocked ✓')}catch(e){if(e&&(e.name==='AbortError'||/cancel/i.test(e.message||'')))return;toast('Could not start checkout.')}}
async function restore(){if(!ready){toast('Open the installed app to restore.');return}toast('Restoring…');await refreshOwned();toast(ent.pro?'Restored ✓':'No purchases found')}
function zero(p){const m=(p||'').match(/^[^0-9]*/)[0].trim();return m&&m.length<3?m+'0':'free'}
function perMonth(p){if(p.per!=='/yr')return '';const n=parseFloat((p.price||'').replace(/[^0-9.]/g,''));if(!n)return '';const sym=(p.price||'').replace(/[0-9.,\s]/g,'')||'$';return sym+(n/12).toFixed(2)+' a month, billed yearly'}
function openPaywall(trigger,copy){if(ent.pro){toast("You're Pro ✓");return}const T=(copy&&copy.title)||CFG.title,SUB=(copy&&copy.sub)||CFG.sub;
track('paywall_viewed',{trigger:String(trigger||'unknown')});
let ov=document.getElementById('pwOv');if(!ov){ov=document.createElement('div');ov.id='pwOv';ov.className='pw-ov';document.body.appendChild(ov);ov.addEventListener('click',e=>{if(e.target===ov)closePaywall()})}
ov.innerHTML='<div class="pw-sheet" role="dialog" aria-modal="true"><button class="pw-x" aria-label="Close" onclick="Billing.closePaywall()">×</button>'+
'<div class="pw-t">'+T+'</div><div class="pw-sub">'+SUB+'</div>'+
'<ul class="pw-b">'+CFG.benefits.map(b=>'<li>'+b+'</li>').join('')+'</ul>'+
'<div class="pw-trust">No account. No ads. Your entries stay on your phone.</div>'+
'<div class="pw-plans" id="pwPlans"></div><div id="pwTl"></div>'+
'<button class="pw-cta" id="pwCta" onclick="Billing._buy()">Continue</button>'+
'<div class="pw-risk">Cancel anytime in Google Play</div>'+
'<button class="pw-restore" onclick="Billing.restore()">Restore purchases</button></div>';
ov.classList.add('open');renderPlans()}
function closePaywall(){const o=document.getElementById('pwOv');if(o)o.classList.remove('open')}
function renderPlans(){const w=document.getElementById('pwPlans');if(!w)return;const list=plans();
w.innerHTML=list.map(p=>{const pm=perMonth(p);return '<button class="pw-plan'+(selected===p.key?' sel':'')+(p.hero&&list.length>1?' hero':'')+'" onclick="Billing._sel(\''+p.key+'\')">'+
(p.hero&&list.length>1?'<span class="pw-flag">Most popular</span>':'')+'<span class="pw-pn">'+p.name+'</span><span class="pw-pp">'+p.price+'<em>'+p.per+'</em></span>'+
'<span class="pw-pt">'+(p.per==='/yr'?'<b>7 days free</b>'+(pm?', then '+pm:''):p.tag)+'</span></button>'}).join('');
const tl=document.getElementById('pwTl');if(tl){const y=list.find(p=>p.key===selected&&p.per==='/yr');tl.innerHTML=y?'<ol class="pw-tl"><li><b>Today: '+zero(y.price)+'</b><span>Everything in Pro opens right away</span></li><li><b>Day 7: '+y.price+' for the year</b><span>Cancel before then and you pay nothing</span></li></ol>':''}
const c=document.getElementById('pwCta');if(c){const pl=list.find(p=>p.key===selected);c.textContent=!pl?'Not available yet':(pl.per==='/yr'?'Try 7 days free':(pl.per===' tip'?'Send ':'Get ')+pl.name+' — '+pl.price);c.disabled=!pl}}
const css='.pw-ov{position:fixed;inset:0;z-index:400;background:rgba(5,4,3,.74);display:flex;align-items:flex-end;justify-content:center;opacity:0;pointer-events:none;transition:opacity .2s}'+
'.pw-ov.open{opacity:1;pointer-events:auto}'+
'.pw-sheet{width:100%;max-width:440px;max-height:94%;overflow-y:auto;background:'+CFG.bg+';border-top:1px solid '+CFG.accent+'59;border-radius:20px 20px 0 0;padding:24px 20px calc(22px + env(safe-area-inset-bottom));position:relative;font-family:inherit;color:'+CFG.ink+';transform:translateY(16px);transition:transform .22s}'+
'.pw-ov.open .pw-sheet{transform:translateY(0)}'+
'.pw-x{position:absolute;top:8px;right:8px;width:44px;height:44px;border-radius:50%;border:1px solid '+CFG.line+';background:transparent;color:'+CFG.mut+';font-size:22px;line-height:1;cursor:pointer}'+
'.pw-t{font-size:22px;font-weight:700;letter-spacing:-.02em;max-width:15ch}'+
'.pw-sub{font-size:14px;color:'+CFG.mut+';line-height:1.5;margin-top:6px}'+
'.pw-b{list-style:none;margin:16px 0 10px;padding:0;display:flex;flex-direction:column;gap:9px}'+
'.pw-b li{position:relative;padding-left:24px;font-size:14px;line-height:1.45}'+
'.pw-b li::before{content:"";position:absolute;left:2px;top:5px;width:12px;height:7px;border-left:2.5px solid #10B981;border-bottom:2.5px solid #10B981;transform:rotate(-45deg)}'+
'.pw-b b{color:'+CFG.accent+'}'+
'.pw-trust{font-size:13px;color:'+CFG.mut+';border-top:1px solid '+CFG.line+';border-bottom:1px solid '+CFG.line+';padding:10px 0;margin-bottom:14px;text-align:center}'+
'.pw-plans{display:flex;flex-direction:column;gap:10px;margin-bottom:14px}'+
'.pw-plan{position:relative;display:flex;align-items:center;gap:8px;flex-wrap:wrap;text-align:left;width:100%;min-height:56px;padding:14px 13px;border-radius:13px;border:1.5px solid '+CFG.line+';background:'+CFG.p1+';color:'+CFG.ink+';cursor:pointer;font-family:inherit;transition:border-color .15s}'+
'.pw-plan.sel{border-color:'+CFG.accent+';background:linear-gradient(135deg,'+CFG.accent+'24,'+CFG.accent+'08)}'+
'.pw-flag{position:absolute;top:-11px;left:13px;font-size:13px;font-weight:700;color:'+CFG.bg+';background:'+CFG.accent+';padding:1px 10px;border-radius:999px}'+
'.pw-pn{font-size:15px;font-weight:700}.pw-pp{margin-left:auto;font-size:17px;font-weight:800}.pw-pp em{font-style:normal;font-size:13px;color:'+CFG.mut+';font-weight:600}'+
'.pw-pt{flex-basis:100%;font-size:13px;color:'+CFG.mut+'}'+
'.pw-cta{width:100%;min-height:52px;padding:16px;border:none;border-radius:13px;background:'+CFG.accent+';color:'+CFG.bg+';font-family:inherit;font-weight:800;font-size:16px;cursor:pointer}'+
'.pw-cta:disabled{opacity:.5}'+
'.pw-tl{list-style:none;margin:0 0 14px;padding:0 4px;position:relative}.pw-tl li{position:relative;padding:0 0 12px 24px;font-size:14px;line-height:1.4}.pw-tl li:last-child{padding-bottom:0}.pw-tl li::before{content:"";position:absolute;left:3px;top:5px;width:9px;height:9px;border-radius:50%;background:'+CFG.accent+'}.pw-tl li:last-child::before{background:transparent;border:2px solid '+CFG.accent+';width:7px;height:7px}.pw-tl li:first-child::after{content:"";position:absolute;left:7px;top:16px;bottom:-4px;width:1.5px;background:'+CFG.accent+'66}.pw-tl b{display:block;font-weight:700}.pw-tl span{color:'+CFG.mut+';font-size:13px}'+
'.pw-risk{font-size:13px;color:'+CFG.mut+';text-align:center;margin-top:9px}'+
'.pw-restore{display:block;min-height:44px;min-width:160px;margin:6px auto 0;background:none;border:none;color:'+CFG.mut+';font-size:14px;font-weight:600;text-decoration:underline;cursor:pointer;font-family:inherit}';
function toast(m){try{if(typeof window.toast==='function'){window.toast(String(m).toUpperCase());return}}catch{}const t=document.createElement('div');t.textContent=m;t.style.cssText='position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:500;background:'+CFG.p1+';border:1px solid '+CFG.accent+';color:'+CFG.accent+';font-size:14px;padding:10px 16px;border-radius:999px;font-family:inherit';document.body.appendChild(t);setTimeout(()=>t.remove(),1900)}
const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
window.Billing={isPro:()=>!!ent.pro,openPaywall,closePaywall,restore,requirePro(t,copy){if(ent.pro)return true;openPaywall(t,copy);return false},sellable:()=>sellable?[...sellable]:null,_sel(k){selected=k;renderPlans()},_buy(){buy(selected)}};
document.dispatchEvent(new CustomEvent(CFG.event,{detail:ent}));
init();
})();
