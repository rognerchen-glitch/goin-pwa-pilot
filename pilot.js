'use strict';
(() => {
  const $=id=>document.getElementById(id), cfg=window.GOIN_PILOT||{};
  const valid=/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(cfg.endpoint||'');
  let device='',nonce='',token='',expiresAt=0,epoch=0,gisReady=false,nonceExpires=0,preparing=false,loginPending=false;
  const errors={PILOT_DISABLED:'中央唯讀測試尚未開啟。',CONFIG_REQUIRED:'中央 API 私密設定尚未完成。',DEVICE_NOT_FOUND:'Google 身分已驗證，但本設備尚未取得中央授權。',DEVICE_DISABLED:'Google 身分已驗證，但本設備已停用或不屬於此帳號。',ACCOUNT_DENIED:'此帳號不在本次試行授權範圍。',TOKEN_REJECTED:'Google 登入憑證未通過驗證，請重新登入。',CHALLENGE_EXPIRED:'登入驗證已過期，請重新準備登入。',SESSION_EXPIRED:'已達 2 小時登入期限，請重新登入。',SESSION_DENIED:'登入已失效，請重新登入。',DB_UNSAFE:'中央資料庫測試設定或欄位未通過安全檢查。',DB_UNAVAILABLE:'中央資料庫暫時無法讀取。',RATE_LIMIT:'測試請求過多，請稍候再試。',GOOGLE_SERVICE_ERROR:'Google 驗證服務暫時無法連線。',BUSY:'中央服務忙碌，請重試。',ACCESS_DISABLED:'此操作尚未開放。'};
  function msg(code){return errors[code]||'中央服務無法連線或回應異常。請重新測試。';}
  function status(t,good=false){$('status').textContent=t;$('status').classList.toggle('good',good);}
  function random(){return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
  function getDevice(){let d=localStorage.getItem('goin-isolated-pilot-device');if(!/^B-[A-Za-z0-9_-]{43}$/.test(d||'')){d='B-'+random();localStorage.setItem('goin-isolated-pilot-device',d);}return d;}
  async function api(action,body={}){
    if(!valid||!navigator.onLine)throw Error('OFFLINE');
    const r=await fetch(cfg.endpoint,{method:'POST',credentials:'omit',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({action,deviceId:device,...body}),cache:'no-store',redirect:'follow',signal:AbortSignal.timeout(20000)});
    const x=await r.json();if(!r.ok||x.version!=='B V0.1.7-pilot.1'||x.externalWrites!==false||x.pilotOnly!==true)throw Error('UNEXPECTED_RESPONSE');return x;
  }
  function clear(t){epoch++;token='';nonce='';expiresAt=0;nonceExpires=0;preparing=false;loginPending=false;$('results').replaceChildren();$('dashboard').hidden=true;$('auth').hidden=false;$('google').replaceChildren();$('prepare').hidden=!valid||!gisReady||!device;$('prepare').disabled=false;status(t);}
  function loadGoogle(){return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.async=true;s.onload=resolve;s.onerror=reject;document.head.append(s);});}
  async function prepare(){
    if(preparing||loginPending)return;const run=++epoch;preparing=true;$('prepare').disabled=true;$('google').replaceChildren();status('向中央取得一次性登入驗證…');
    try{const r=await api('challenge',{entropy:random()});if(run!==epoch)return;if(!r.ok)throw Error(r.code);
      if(!/^[A-Za-z0-9_-]{43}$/.test(r.nonce))throw Error('UNEXPECTED_RESPONSE');nonce=r.nonce;nonceExpires=Date.now()+300000;
      google.accounts.id.initialize({client_id:cfg.clientId,nonce,auto_select:false,callback:(x)=>login(x,run)});
      google.accounts.id.renderButton($('google'),{theme:'outline',size:'large',locale:'zh_TW',text:'signin_with'});status('請選擇 Google 帳號登入。');$('prepare').hidden=true;
    }catch(e){if(run===epoch){clear(msg(e.message));}}finally{if(run===epoch){preparing=false;$('prepare').disabled=false;}}
  }
  async function login(x,run){
    if(run!==epoch||loginPending)return;if(!nonce||Date.now()>=nonceExpires){clear(msg('CHALLENGE_EXPIRED'));return;}
    loginPending=true;const challenge=nonce;nonce='';$('google').replaceChildren();status('中央驗證 Google 身分與設備授權…');
    try{const r=await api('login',{idToken:x.credential,nonce:challenge});if(run!==epoch)return;if(!r.ok){clear(msg(r.code));return;}
      if(r.systemAccess!==true||r.scope!=='READ_ONLY_SUMMARY'||!r.identityVerified||!/^[A-Za-z0-9_-]{43}$/.test(r.token)||!Number.isFinite(r.expiresAt)||r.expiresAt<=Date.now()||r.expiresAt>Date.now()+7200000+60000)throw Error('UNEXPECTED_RESPONSE');
      token=r.token;expiresAt=r.expiresAt;$('auth').hidden=true;$('dashboard').hidden=false;await refresh();
    }catch(e){if(run===epoch)clear(msg(e.message));}finally{loginPending=false;}
  }
  function element(tag,text){const e=document.createElement(tag);if(text!==undefined)e.textContent=String(text);return e;}
  function render(data){
    if(!data||!Array.isArray(data.organizations))throw Error('UNEXPECTED_RESPONSE');
    const out=document.createDocumentFragment();if(!data.organizations.length)out.append(element('p','目前沒有有效組織。'));
    for(const o of data.organizations){const section=element('section');section.className='org';section.append(element('h2',o.name));for(const p of o.projects){const div=element('div');div.className='project';div.append(element('h3',p.name));const table=element('table');const head=element('tr');for(const t of ['工程／工區','累計進場事件','累計離場事件'])head.append(element('th',t));const thead=element('thead');thead.append(head);table.append(thead);const body=element('tbody');for(const a of p.areas){const tr=element('tr');for(const t of [a.name,a.entries,a.exits])tr.append(element('td',t));body.append(tr);}table.append(body);div.append(table);section.append(div);}out.append(section);}
    $('results').replaceChildren(out);
    $('readStatus').textContent='中央讀取成功｜'+new Date(data.asOf).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})+'｜事件總數非目前在場人數';
    $('readStatus').classList.add('good');
  }
  async function refresh(){
    if(!token||Date.now()>=expiresAt){clear(msg('SESSION_EXPIRED'));return;}
    const run=epoch;$('refresh').disabled=true;$('results').replaceChildren();$('readStatus').classList.remove('good');$('readStatus').textContent='中央資料讀取中……';
    try{const r=await api('summary',{token});if(run!==epoch)return;if(!r.ok)throw Error(r.code);if(r.systemAccess!==true||r.scope!=='READ_ONLY_SUMMARY'||r.expiresAt!==expiresAt||Date.now()>=expiresAt)throw Error('SESSION_DENIED');render(r.data);}catch(e){if(run===epoch)clear(msg(e.message));}finally{$('refresh').disabled=false;}
  }
  $('prepare').onclick=prepare;$('refresh').onclick=refresh;
  $('logout').onclick=async()=>{const old=token;clear('已從此設備登出。');google?.accounts?.id?.disableAutoSelect();try{if(old){const r=await api('logout',{token:old});if(!r.ok)throw Error();}}catch(_){status('已清除本機登入；中央登出未確認，最遲於原期限失效。');}};
  $('copy').onclick=async()=>{try{await navigator.clipboard.writeText(device);$('copy').textContent='已複製';}catch(_){$('copy').textContent='請選取識別碼後複製';}};
  addEventListener('offline',()=>clear('網路已中斷；中央資料已從畫面清除。'));
  addEventListener('pagehide',()=>{clear('已離開中央測試；請重新登入。');});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&token)$('results').replaceChildren();else if(!document.hidden&&token)refresh();});
  setInterval(()=>{if(token){if(Date.now()>=expiresAt)clear(msg('SESSION_EXPIRED'));else $('expiry').textContent='登入到期：'+new Date(expiresAt).toLocaleTimeString('zh-TW',{timeZone:'Asia/Taipei',hour12:false});}else if(nonce&&Date.now()>=nonceExpires)clear(msg('CHALLENGE_EXPIRED'));},1000);
  try{device=getDevice();$('device').textContent=device;$('copy').disabled=false;}catch(_){status('無法建立本設備識別碼，請使用支援安全儲存的瀏覽器。');return;}
  if(!valid){status('尚未設定新的中央唯讀測試 API。可以先使用原本的本機測試控制台。');return;}
  loadGoogle().then(()=>{gisReady=true;clear('尚未登入；中央權限未驗證。');}).catch(()=>status('Google 登入服務載入失敗；請使用一般瀏覽器。'));
})();
