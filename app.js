// v4.3 — même fonctionnalités, sans gestion de thème.
dayjs.extend(dayjs_plugin_relativeTime); dayjs.locale('fr');

const state = {
  me: { id: 'me', name: localStorage.getItem('givy_name') || 'Invité' },
  radius: parseInt(localStorage.getItem('givy_radius')||'800',10),
  categoryFilter: '',
  interests: JSON.parse(localStorage.getItem('givy_interests')||'["meubles","vetements"]'),
  consent: JSON.parse(localStorage.getItem('givy_consent')||'null'),
  map: null, tiles: null, myDot: null, circle: null, myPos: null,
  requests: JSON.parse(localStorage.getItem('givy_requests')||'[]'),
  offers: JSON.parse(localStorage.getItem('givy_offers')||'[]'),
  chats: JSON.parse(localStorage.getItem('givy_chats')||'{}'),
  ratings: JSON.parse(localStorage.getItem('givy_ratings')||'{"seller":null,"buyer":null,"level":"Débutant"}'),
};

function save(k,v){ localStorage.setItem(k, JSON.stringify(v)); }

/* Cookies */
const cookieBanner=document.getElementById('cookieBanner'); const cookiePrefsModal=document.getElementById('modal-cookies');
function showCookieBannerIfNeeded(){ if(!state.consent){ cookieBanner.classList.remove('hidden'); } }
document.getElementById('cookieAccept').addEventListener('click', ()=>{ state.consent={analytics:true,personalization:true,ts:Date.now()}; save('givy_consent', state.consent); cookieBanner.classList.add('hidden'); });
document.getElementById('cookieDecline').addEventListener('click', ()=>{ state.consent={analytics:false,personalization:false,ts:Date.now()}; save('givy_consent', state.consent); cookieBanner.classList.add('hidden'); });
document.getElementById('cookieMore').addEventListener('click', ()=> cookiePrefsModal.showModal());
document.getElementById('btnCookiePrefs').addEventListener('click', ()=> cookiePrefsModal.showModal());
document.getElementById('saveCookies').addEventListener('click', ()=>{ const c={analytics:document.getElementById('ckAnalytics').checked, personalization:document.getElementById('ckPersonalization').checked, ts:Date.now()}; state.consent=c; save('givy_consent', c); });
function initCookiePrefs(){ const c=state.consent||{analytics:false,personalization:false}; document.getElementById('ckAnalytics').checked=!!c.analytics; document.getElementById('ckPersonalization').checked=!!c.personalization; }

/* Tabs */
const tabs=[['tab-map','screen-map'],['tab-feed','screen-feed'],['tab-messages','screen-messages'],['tab-profil','screen-profil']];
const ink=document.querySelector('.tabs .ink');
function moveInk(el){ const r=el.getBoundingClientRect(), p=el.parentElement.getBoundingClientRect(); ink.style.transform=`translateX(${r.left-p.left}px)`; ink.style.width=r.width+'px'; }
tabs.forEach(([btn,screen],i)=>{ const el=document.getElementById(btn); if(i===0) setTimeout(()=>moveInk(el),80);
  el.addEventListener('click',()=>{ document.querySelectorAll('.tab').forEach(b=>b.classList.remove('active')); el.classList.add('active'); moveInk(el);
    document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active')); document.getElementById(screen).classList.add('active');
    if(screen==='screen-feed') renderFeed(); if(screen==='screen-messages') renderConversations(); if(screen==='screen-profil') renderProfile(); if(screen==='screen-map') setTimeout(()=>{ state.map.invalidateSize(); renderMapMarkers(); },80);
  });
});

/* Map */
function setTiles(style){ if(state.tiles) state.map.removeLayer(state.tiles); const url=`https://{s}.basemaps.cartocdn.com/${style}/{z}/{x}/{y}{r}.png`; state.tiles=L.tileLayer(url,{maxZoom:19}); state.tiles.addTo(state.map); }
function initMap(){ state.map=L.map('map'); setTiles('light_all');
  if(navigator.geolocation){ navigator.geolocation.getCurrentPosition(pos=>{ state.myPos=[pos.coords.latitude,pos.coords.longitude]; state.map.setView(state.myPos,15); drawMyDot(); drawCircle(); renderMapMarkers(); },()=>{ state.myPos=[48.8566,2.3522]; state.map.setView(state.myPos,13); drawMyDot(); drawCircle(); renderMapMarkers(); }); }
}
function drawMyDot(){ if(!state.myPos) return; if(state.myDot){ state.map.removeLayer(state.myDot); } const div=L.divIcon({className:'pulse-dot'}); state.myDot=L.marker(state.myPos,{icon:div,interactive:false}).addTo(state.map); }
function drawCircle(){ if(state.circle) state.map.removeLayer(state.circle); state.circle=L.circle(state.myPos,{radius:state.radius,fillOpacity:0.08,color:'#7856FF'}).addTo(state.map); }

document.getElementById('mapStyle').addEventListener('change', e=> setTiles(e.target.value));
document.getElementById('btnLocate').addEventListener('click', ()=>{ if(state.myPos) state.map.setView(state.myPos,15); });
let pickingPos=false; document.getElementById('btnPickPos').addEventListener('click', ()=>{ pickingPos=true; alert('Cliquez sur la carte pour définir votre position.'); });
setTimeout(()=>{ document.getElementById('map').addEventListener('click', ev=>{ if(!pickingPos) return; const p=state.map.mouseEventToLatLng(ev); state.myPos=[p.lat,p.lng]; drawMyDot(); drawCircle(); renderMapMarkers(); pickingPos=false; }); }, 400);

/* Controls */
const radiusInput=document.getElementById('radius'), radiusLabel=document.getElementById('radiusLabel');
radiusInput.value=state.radius; radiusLabel.textContent=`${state.radius} m`;
radiusInput.addEventListener('input', e=>{ state.radius=parseInt(e.target.value,10); localStorage.setItem('givy_radius', state.radius); radiusLabel.textContent=`${state.radius} m`; drawCircle(); renderMapMarkers(); renderFeed(); });
document.getElementById('categoryFilter').addEventListener('change', e=>{ state.categoryFilter=e.target.value; renderMapMarkers(); renderFeed(); });
document.getElementById('newRequest').addEventListener('click', ()=> document.getElementById('modalNew').showModal());
document.getElementById('fab').addEventListener('click', ()=> document.getElementById('modalNew').showModal());

/* Images helper */
function fileToDataURL(file){ return new Promise((res,rej)=>{ const r=new FileReader(); r.onload=()=>res(r.result); r.onerror=rej; r.readAsDataURL(file); }); }
function compressImage(dataUrl, maxW=1280, maxH=1280, quality=0.82){ return new Promise((resolve)=>{ const img=new Image(); img.onload=()=>{ let w=img.width,h=img.height,ratio=Math.min(maxW/w,maxH/h,1); const c=document.createElement('canvas'); c.width=w*ratio; c.height=h*ratio; const ctx=c.getContext('2d'); ctx.drawImage(img,0,0,c.width,c.height); resolve(c.toDataURL('image/jpeg',quality)); }; img.src=dataUrl; }); }
async function filesToCompressedArray(fileList, cap=3){ const arr=[]; for(let i=0;i<Math.min(fileList.length,cap);i++){ const data=await fileToDataURL(fileList[i]); arr.push(await compressImage(data)); } return arr; }
function renderPreviews(container, images){ container.innerHTML=''; images.forEach(src=>{ const im=document.createElement('img'); im.src=src; im.className='preview-thumb'; container.appendChild(im); }); }

/* New Request */
const newPhotosInput=document.querySelector('#newForm input[name=photos]'); const newPreview=document.getElementById('previewNew'); let newImages=[];
newPhotosInput?.addEventListener('change', async (e)=>{ newImages=await filesToCompressedArray(e.target.files); renderPreviews(newPreview, newImages); });
document.getElementById('newCancel').addEventListener('click', ()=>{ const dlg=document.getElementById('modalNew'); dlg.close(); newImages=[]; newPreview.innerHTML=''; });
document.getElementById('modalNew').addEventListener('close', ()=>{ newImages=[]; newPreview.innerHTML=''; });
document.getElementById('newForm').addEventListener('submit', async (e)=>{
  e.preventDefault(); const fd=new FormData(e.target);
  const req={ id:'r_'+Math.random().toString(36).slice(2), title:fd.get('title'), category:fd.get('category'), budget:parseFloat(fd.get('budget')), desc:fd.get('desc')||'', photos:newImages||[], createdAt:Date.now(), expiresAt:Date.now()+15*60*1000, owner:state.me.name, ...(()=>{ const meters=Math.random()*100; const bearing=Math.random()*2*Math.PI; const dLat=(meters*Math.cos(bearing))/111320; const dLng=(meters*Math.sin(bearing))/(111320*Math.cos((state.myPos?state.myPos[0]:48.85)*Math.PI/180)); const base=state.myPos||[48.8566,2.3522]; return {lat:base[0]+dLat,lng:base[1]+dLng}; })() };
  state.requests.push(req); save('givy_requests', state.requests); newImages=[]; newPreview.innerHTML=''; e.target.closest('dialog').close(); renderMapMarkers(); renderFeed();
});

/* Offer */
const offerPhotosInput=document.querySelector('#offerForm input[name=photos]'); const offerPreview=document.getElementById('previewOffer'); let offerImages=[]; let currentTarget=null;
offerPhotosInput?.addEventListener('change', async (e)=>{ offerImages=await filesToCompressedArray(e.target.files); renderPreviews(offerPreview, offerImages); });
function openOfferModal(reqId){ currentTarget=state.requests.find(r=>r.id===reqId); document.getElementById('offerTarget').textContent=`${currentTarget.title} — Budget max ${currentTarget.budget}€`; document.getElementById('modalOffer').showModal(); }
document.getElementById('offerCancel').addEventListener('click', ()=>{ const dlg=document.getElementById('modalOffer'); dlg.close(); currentTarget=null; offerImages=[]; offerPreview.innerHTML=''; });
document.getElementById('modalOffer').addEventListener('close', ()=>{ currentTarget=null; offerImages=[]; offerPreview.innerHTML=''; });
document.getElementById('offerForm').addEventListener('submit',(e)=>{
  e.preventDefault(); if(!currentTarget) return; const fd=new FormData(e.target); const price=parseFloat(fd.get('price')); if(price>currentTarget.budget){ alert('Le prix doit être ≤ au budget max.'); return; }
  const offer={ id:'o_'+Math.random().toString(36).slice(2), reqId:currentTarget.id, price, msg:fd.get('msg')||'', photos:offerImages||[], seller:state.me.name, status:'en_attente' };
  state.offers.push(offer); save('givy_offers', state.offers); currentTarget=null; offerImages=[]; offerPreview.innerHTML=''; e.target.closest('dialog').close(); renderFeed();
});

/* Payment */
function openPayment(reqId, offerId){ const code=Math.random().toString(36).slice(2,8).toUpperCase(); document.getElementById('escrowCode').textContent=code; document.getElementById('modalPayment').showModal(); const offer=state.offers.find(o=>o.id===offerId); offer.status='accepte'; save('givy_offers', state.offers); const chatId='c_'+reqId; state.chats[chatId]=state.chats[chatId]||[]; state.chats[chatId].push({from:'system',text:`Paiement sécurisé initié. Code de déblocage : ${code}`}); save('givy_chats', state.chats); renderConversations(); }

/* Utils */
function isActive(r){ return r.expiresAt>Date.now(); }
function withinRadius(lat,lng){ if(!state.myPos) return false; const R=6371000,toRad=d=>d*Math.PI/180; const dLat=toRad(lat-state.myPos[0]); const dLon=toRad(lng-state.myPos[1]); const a=Math.sin(dLat/2)**2 + Math.cos(toRad(state.myPos[0]))*Math.cos(toRad(lat))*Math.sin(dLon/2)**2; return (R*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a))) <= state.radius; }
function filteredRequests(){ cleanupExpired(); return state.requests.filter(r=>isActive(r)).filter(r=>withinRadius(r.lat,r.lng)).filter(r=>!state.categoryFilter || r.category===state.categoryFilter).sort((a,b)=>a.expiresAt-b.expiresAt); }

/* Render */
function renderMapMarkers(){ if(!state.map) return; const toRemove=[]; state.map.eachLayer(l=>{ if(l instanceof L.Marker && l!==state.myDot) toRemove.push(l); }); toRemove.forEach(l=>state.map.removeLayer(l));
  filteredRequests().forEach(r=>{ const m=L.marker([r.lat,r.lng]).addTo(state.map); const mins=Math.max(0,Math.ceil((r.expiresAt-Date.now())/60000)); const gallery=(r.photos||[]).slice(0,3).map(src=>`<img src="${src}" style="width:80px;height:60px;object-fit:cover;border-radius:6px;border:1px solid #eee;margin-right:4px">`).join(''); m.bindPopup(`<strong>${r.title}</strong><br>Catégorie: ${r.category}<br>Budget max: ${r.budget}€<br>Expire dans: ${mins} min<br>${gallery}<br><button class='leaflet-btn' onclick="window.offer('${r.id}')">Proposer</button>`); });
}
window.offer = openOfferModal;

function renderFeed(){ const feed=document.getElementById('feed'); feed.innerHTML=''; filteredRequests().forEach(r=>{ const mins=Math.max(0,Math.ceil((r.expiresAt-Date.now())/60000)); const card=document.createElement('div'); card.className='card'; const hasPhotos=(r.photos||[]).length>0; card.innerHTML=`${hasPhotos?`<img class="thumb" src="${r.photos[0]}" alt="photo"><div class="thumb-more">${r.photos.length>1?`+${r.photos.length-1}`:''}</div>`:''}<div class="meta"><span class="badge cat">${r.category}</span><span class="badge time">Expire dans ${mins} min</span></div><h3>${r.title}</h3><div>${r.desc?r.desc:''}</div><div class="meta">Budget max: <span class="price">${r.budget}€</span> · Par ${r.owner}</div><div class="actions" style="justify-content:space-between;margin-top:8px"><div class="left"><button class="btn ghost" onclick="window.offer('${r.id}')">Proposer</button><button class="btn" onclick="window.viewOffers('${r.id}')">Voir propositions</button></div><div class="right"><button class="btn tiny" onclick="window.reportAbuse('${r.id}')">Signaler</button></div></div>`; feed.appendChild(card); }); }
window.viewOffers=(reqId)=>{ const offers=state.offers.filter(o=>o.reqId===reqId); if(offers.length===0){ alert('Aucune proposition pour le moment.'); return; } const labels=offers.map((o,i)=>`${i+1}) ${o.seller} — ${o.price}€`).join('\n'); const accepted=offers.find(o=>o.status==='accepte'); const list=offers.map(o=>`• ${o.seller} propose ${o.price}€ ${o.status==='accepte'?'(accepté)':''}`).join('\n'); if(accepted){ if(confirm(list+'\n\nOuvrir la messagerie ?')){ openChat('c_'+reqId,'Transaction'); document.getElementById('tab-messages').click(); } }else{ const choice=prompt('Accepter quelle offre ?\n'+labels+'\n\nEntrez le numéro :'); const idx=parseInt(choice,10)-1; if(!isNaN(idx)&&offers[idx]) openPayment(reqId, offers[idx].id); } };
window.reportAbuse=(reqId)=> alert('Merci, ton signalement a été enregistré (démo).');

/* Chats */
function renderConversations(){ const box=document.getElementById('conversations'); box.innerHTML=''; const keys=Object.keys(state.chats); if(keys.length===0){ box.innerHTML='<p>Aucune conversation.</p>'; return; } keys.forEach(cid=>{ const item=document.createElement('div'); item.className='card'; item.innerHTML=`<strong>Conversation ${cid.slice(2)}</strong><br><div class="actions" style="margin-top:8px"><button class="btn primary">Ouvrir</button></div>`; item.querySelector('button').addEventListener('click',()=> openChat(cid,'Transaction')); box.appendChild(item); }); }
function openChat(cid,title){ document.getElementById('chat').classList.remove('hidden'); document.getElementById('chatHeader').textContent=title; renderChat(cid); document.getElementById('chatSend').onclick=()=>{ const v=document.getElementById('chatInput').value.trim(); if(!v) return; state.chats[cid]=state.chats[cid]||[]; state.chats[cid].push({from:'me', text:v, at:Date.now()}); save('givy_chats', state.chats); document.getElementById('chatInput').value=''; renderChat(cid); }; }
function renderChat(cid){ const box=document.getElementById('chatMessages'); box.innerHTML=''; (state.chats[cid]||[]).forEach(m=>{ const div=document.createElement('div'); div.className='msg '+(m.from==='me'?'me':'them'); div.textContent=m.text; box.appendChild(div); }); box.scrollTop=box.scrollHeight; }

/* Profile */
function renderProfile(){ document.getElementById('username').value=state.me.name; document.getElementById('displayName').textContent=state.me.name; document.getElementById('avatar').textContent=(state.me.name||'G')[0].toUpperCase(); document.querySelectorAll('.interest').forEach(cb=> cb.checked = state.interests.includes(cb.value) ); document.getElementById('sellerScore').textContent = state.ratings.seller ?? '—'; document.getElementById('buyerScore').textContent = state.ratings.buyer ?? '—'; document.getElementById('trustBadge').textContent = state.ratings.level; }
document.getElementById('saveProfile').addEventListener('click', ()=>{ const name=document.getElementById('username').value.trim() || 'Invité'; state.me.name=name; localStorage.setItem('givy_name', name); const ints=Array.from(document.querySelectorAll('.interest')).filter(x=>x.checked).map(x=>x.value); state.interests=ints; localStorage.setItem('givy_interests', JSON.stringify(ints)); renderProfile(); alert('Profil enregistré.'); });
document.getElementById('clearData').addEventListener('click', ()=>{ if(confirm('Effacer toutes les données locales (annonces, messages, photos) ?')){ localStorage.clear(); location.reload(); } });

/* Expiry */
function cleanupExpired(){ const before=state.requests.length, now=Date.now(); state.requests=state.requests.filter(r=>r.expiresAt>now); if(state.requests.length!==before) save('givy_requests', state.requests); }
setInterval(()=>{ cleanupExpired(); renderMapMarkers(); renderFeed(); }, 10000);

/* Seed */
if(state.requests.length===0){ const seed=[ {title:'Lampe de chevet', category:'meubles', budget:20, desc:'Style scandinave', photos:[]}, {title:'Pull chaud M', category:'vetements', budget:15, desc:'Hiver', photos:[]}, {title:'Mixeur', category:'electro', budget:30, desc:'Peu servi', photos:[]}, ]; const base=[48.8566,2.3522]; seed.forEach((s,i)=> state.requests.push({ id:'seed_'+i, ...s, createdAt:Date.now(), expiresAt: Date.now()+(10+i*2)*60*1000, owner:'Voisin', lat: base[0]+(Math.random()-0.5)*0.002, lng: base[1]+(Math.random()-0.5)*0.002 }) ); save('givy_requests', state.requests); }

/* Boot */
window.addEventListener('load', ()=>{ initCookiePrefs(); showCookieBannerIfNeeded(); initMap(); renderFeed(); renderProfile(); if('serviceWorker' in navigator){ navigator.serviceWorker.register('sw.js').catch(()=>{}); } });
