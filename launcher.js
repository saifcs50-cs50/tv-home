// URL flags: ?keys=1 show and log every key, ?hour=17.5 preview a time of day.
(function(){
  'use strict';
  var Q = new URLSearchParams(location.search);
  var ON_MAC = location.port==='8765';                    // served by server.py for testing: it keeps the logs
  var OPEN_TIMEOUT_MS = 12000, TOAST_MS = 3500, PRESSED_MS = 2000, POWER_AGAIN_MS = 3000;
  var WALLPAPER_EVERY_MS = 60*1000, FADE_MS = 1200, AWAKE_EVERY_MS = 3*60*1000, AWAKE_CHECK_MS = 15000, FIRST_AWAKE_MS = 2500, STAY_AWAKE_MS = 2*60*60*1000, CLOCK_SYNC_EVERY_MS = 10*60*1000, IST_OFFSET_MS = 330*60000;
  var $ = function(id){ return document.getElementById(id); };
  var all = function(selector){ return [].slice.call(document.querySelectorAll(selector)); };
  var apps = all('.app'), buttons = all('.round');
  var place = {area:'dock', dock:0, top:0, row:0};          // area: dock, top or panel
  var rows = [], opening = null, toastTimer;
  var glow = $('glow'), dockX = apps.map(function(a){ return a.offsetLeft-apps[0].offsetLeft; });   // measured once: no layout work per press
  var lastUsed = Date.now(), lastPress = lastUsed;        // by a person; by anyone, our own awake press included

  function post(url, data){
    return fetch(url, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)});
  }
  function report(data){ if(ON_MAC && Q.get('keys')) post('/log', data).catch(function(){}); }

  // ---- what is highlighted
  function mark(list, i){ list.forEach(function(el,k){ el.classList.toggle('on', k===i); }); }
  function show(){
    glow.classList.toggle('away', place.area!=='dock');
    glow.style.transform = 'translate3d('+dockX[place.dock]+'px,0,0)';
    mark(buttons, place.area==='top' ? place.top : -1);
    mark(all('.row'), place.area==='panel' ? place.row : -1);
  }
  function within(i, list){ return Math.max(0, Math.min(list.length-1, i)); }

  // ---- round buttons and their menus. A row: {text, note, run}
  function wallpaperRows(){
    var chosen = saved('wallpaper');
    return [{id:'', name:'Follow the day'}].concat(WALLPAPERS).map(function(w){
      return {text:w.name, note:chosen===w.id ? 'On' : '', run:function(){ save('wallpaper', w.id); wallpaper(); fill('wallpaper'); }};
    });
  }
  function wifiRows(){
    var net = {};
    try { net = JSON.parse(window.qjyBrowser.deviceInfo).netInfo || {}; } catch(e) { /* not on the TV */ }
    if(!net.connected) return [{text:'Wi-Fi', note:'No details'}];
    return [{text:net.name || 'Connected', note:net.type==='wireless' ? net.strength+'%' : 'Cable'}, {text:'TV address', note:net.ip}];
  }
  function tvRows(){
    return [{text:'Go to normal TV', note:'HDMI, settings', run:function(){ closePanel(); launch('normal', 'Normal TV'); }},
            {text:'Button sounds', note:saved('sounds')==='off' ? 'Off' : 'On', run:function(){ save('sounds', saved('sounds')==='off' ? '' : 'off'); fill('tv'); }},
            {text:'Reload launcher', run:function(){ location.reload(); }}];
  }
  var PANELS = {wallpaper:wallpaperRows, wifi:wifiRows, tv:tvRows};
  function fill(name){
    rows = PANELS[name]();
    $('panel').replaceChildren.apply($('panel'), rows.map(function(r){
      var el = document.createElement('div'), note = document.createElement('small');
      el.className = 'row'; el.textContent = r.text; note.textContent = r.note || ''; el.appendChild(note);
      return el;
    }));
    show();
  }
  function openPanel(button){
    place.area = 'panel'; place.row = 0;
    button.classList.add('open'); $('panel').hidden = false;
    fill(button.dataset.panel);
  }
  function closePanel(){
    buttons.forEach(function(b){ b.classList.remove('open'); });
    $('panel').hidden = true; place.area = 'top'; show();
  }

  // ---- opening apps
  function toast(message, stay){
    $('toast').textContent = message; $('toast').className = 'show';
    clearTimeout(toastTimer); if(!stay) toastTimer = setTimeout(hideToast, TOAST_MS);
  }
  function hideToast(){ $('toast').className = ''; }
  function doneOpening(){ clearTimeout(opening); opening = null; hideToast(); }
  var HOTSTAR = 'https://livingroom.hotstar.com/?platform=coolita&customPlatform=true';   // a web app: the old home never loads
  var OPEN = {
    youtube:function(){ return TVKeys.open('Cobalt'); },
    hotstar:function(){ location.href = HOTSTAR; return Promise.resolve(); },
    normal:function(){                                    // the TV's own home: stop our helper first, or it would put us back
      return TVKeys.close('WebKitBrowser').then(function(){ return TVKeys.close('ChromeHtmlApp'); });
    }
  };
  function launch(app, name){
    if(opening) return;
    toast('Opening '+name+'...', true);
    opening = setTimeout(doneOpening, OPEN_TIMEOUT_MS);
    OPEN[app]().catch(function(e){ doneOpening(); toast("Couldn't open "+name); report({event:'open-failed', app:app, why:String(e)}); });
  }

  // ---- input: real key events, from the TV remote or the phone remote (which presses the TV's own buttons)
  var KEY_NAMES = {ArrowLeft:'left', ArrowRight:'right', ArrowUp:'up', ArrowDown:'down', Enter:'enter', Escape:'back', Backspace:'back', GoBack:'back', BrowserBack:'back'};
  var KEY_CODES = {37:'left', 39:'right', 38:'up', 40:'down', 13:'enter', 8:'back', 27:'back', 461:'back', 10009:'back'};
  var ACTIONS = {
    dock: {
      left:function(){ place.dock = within(place.dock-1, apps); },
      right:function(){ place.dock = within(place.dock+1, apps); },
      up:function(){ place.area = 'top'; },
      enter:function(){ var a = apps[place.dock]; launch(a.dataset.app, a.dataset.name); }
    },
    top: {
      left:function(){ place.top = within(place.top-1, buttons); },
      right:function(){ place.top = within(place.top+1, buttons); },
      down:function(){ place.area = 'dock'; },
      back:function(){ place.area = 'dock'; },
      enter:function(){ openPanel(buttons[place.top]); }
    },
    panel: {
      up:function(){ if(place.row===0) closePanel(); else place.row--; },
      down:function(){ place.row = within(place.row+1, rows); },
      left:function(){ closePanel(); },
      back:function(){ closePanel(); },
      enter:function(){ var r = rows[place.row]; if(r.run) r.run(); }
    }
  };
  function soundsOn(){ return (!Q.get('keys') || !!Q.get('sounds')) && saved('sounds')!=='off'; }       // ?keys=1 is testing: silent
  function sound(name){
    Sounds.play(name).then(function(){ report({event:'sound', played:name}); }, function(e){ report({event:'sound', failed:String(e)}); });   // no sound is fine
  }
  function press(name){
    var action = ACTIONS[place.area][name], before = JSON.stringify(place);
    if(!action) return;
    action(); show();
    if(!soundsOn()) return;
    if(name==='enter') sound('open');
    else if(name==='back') sound('back');
    else if(JSON.stringify(place)!==before) sound('move');                  // nothing moved at the end of a row: no sound
  }
  // ---- the button just pressed, as an icon in the bottom right corner
  var ICONS = {
    up:'M6 15l6-6 6 6', down:'M6 9l6 6 6-6', left:'M15 6l-6 6 6 6', right:'M9 6l6 6-6 6',
    enter:'M5 12.5l4.5 4.5L19 7.5', back:'M9 6L4 11l5 5M4 11h10a5 5 0 0 1 0 10h-3',
    AudioVolumeUp:'M4 9.5v5h3.5L12 18.500V5.500L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18.200 6.500a8 8 0 0 1 0 11',
    AudioVolumeDown:'M4 9.5v5h3.5L12 18.500V5.500L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6',
    AudioVolumeMute:'M4 9.5v5h3.5L12 18.500V5.500L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5'
  };
  var pressedTimer;
  function showPressed(name){
    var icon = ICONS[name], path = $('pressed').querySelector('path');
    if(!icon) return;
    if(path.getAttribute('d')!==icon) path.setAttribute('d', icon);
    $('pressed').className = 'show';
    clearTimeout(pressedTimer); pressedTimer = setTimeout(function(){ $('pressed').className = ''; }, PRESSED_MS);
  }
  function timeMove(){                // ?keys=1: how smooth was this move on the TV?
    var start = performance.now(), last = start, frames = 0, worst = 0, steps = [];
    requestAnimationFrame(function frame(now){
      worst = Math.max(worst, now-last); steps.push(Math.round(now-last)); last = now; frames++;
      if(now-start < 250) requestAnimationFrame(frame);
      else report({event:'move', fps:Math.round(frames*1000/(now-start)), worstFrameMs:Math.round(worst), steps:steps.join(' ')});
    });
  }
  // ---- power: the TV leaves its power button to the home page, so this does what the stock page does
  var isOff = false, lastPower = 0;
  function power(){
    var again = Date.now()-lastPower < POWER_AGAIN_MS;
    lastPower = Date.now();
    if(again) return;                                     // an impatient second press must not undo the first
    if(isOff){ isOff = false; return; }                   // this press is waking the TV up
    isOff = true;
    TVKeys.tellHelper().catch(function(e){ report({event:'helper', failed:e.message}); })       // it puts our page back before the TV sleeps
      .then(function(){ return TVSystem.call('Setting', 'powerOff'); }).then(function(r){
      report({event:'power', answer:r});
      if((r && r.ret!==undefined ? r.ret : r)!==1) isOff = false;
    }, function(e){ isOff = false; toast("Couldn't turn the TV off"); report({event:'power', failed:e.message}); });
  }
  TVSystem.on('PowerEvt1.0', function(p){                 // DCOff: going to standby, DCOn: back on
    report({event:'power', tv:p});
    if(p && p.DCOn){ isOff = false; lastUsed = lastPress = Date.now(); }
    else if(p && p.DCOff) isOff = true;
  });
  document.addEventListener('keydown', function(e){
    if(e.key==='PowerOff'){ e.preventDefault(); report({event:'keydown', key:e.key}); power(); return; }
    var name = KEY_NAMES[e.key] || KEY_CODES[e.keyCode];
    requestAnimationFrame(function(){ setTimeout(function(){          // after the move has started, so it never waits for this
      showPressed(name || e.key);
      report({event:'keydown', key:e.key, code:e.code, keyCode:e.keyCode});
    }, 0); });
    if(!name) return;
    lastUsed = lastPress = Date.now();
    e.preventDefault(); if(Q.get('keys')) timeMove();
    press(name);
  });
  document.addEventListener('visibilitychange', function(){
    report({event:'visibility', state:document.visibilityState});
    if(!document.hidden && opening) doneOpening();
  });

  // ---- wallpaper: one photo in memory, two only while they cross-fade
  function saved(name){ try { return localStorage.getItem(name) || ''; } catch(e) { return ''; } }
  function save(name, value){ try { localStorage.setItem(name, value); } catch(e) { toast("Couldn't save that choice"); } }
  function photoForHour(hour){
    return WALLPAPERS.filter(function(w){ return w.from<=hour; }).pop() || WALLPAPERS[WALLPAPERS.length-1];   // after midnight: still night
  }
  var current = '';
  function wallpaper(){
    var d = nowIST(), hour = Q.get('hour') ? +Q.get('hour') : d.getUTCHours()+d.getUTCMinutes()/60;
    var id = saved('wallpaper') || photoForHour(hour).id, src = 'wallpapers/'+id+'.jpg?v=2', image = new Image();
    if(id===current) return;
    current = id;
    image.onload = function(){
      if(id!==current) return;
      var old = all('.photo');
      image.className = 'photo'; $('photos').appendChild(image);
      report({event:'photo', id:id, shownMs:Math.round(performance.now())});
      requestAnimationFrame(function(){ requestAnimationFrame(function(){ image.classList.add('on'); }); });
      setTimeout(function(){ old.forEach(function(p){ p.remove(); }); }, FADE_MS);
    };
    image.onerror = function(){ current = ''; report({event:'photo', id:id, failed:true}); };          // tried again on the next check
    image.src = src;
  }

  // ---- clock: the server's time (the TV's can be wrong), always IST
  var offset = 0, shown = '';
  function syncClock(){
    var t0 = Date.now();
    return fetch('/index.html', {method:'HEAD', cache:'no-store'}).then(function(r){
      var date = new Date(r.headers.get('Date')).getTime();
      if(date) offset = date+500-(t0+Date.now())/2;      // the Date header has 1 s resolution
    }).catch(function(){}).then(tick);                   // no server: the TV's own clock is the best we have
  }
  var DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  var MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  function nowIST(){ return new Date(Date.now()+offset+IST_OFFSET_MS); }   // read with getUTC*
  function tick(){
    var d = nowIST(), h = d.getUTCHours(), m = d.getUTCMinutes(), text = ((h%12)||12)+':'+(m<10?'0':'')+m;
    if(text===shown) return;                              // repaint once a minute, not every second
    shown = text;
    $('time').textContent = text;
    $('ampm').textContent = h<12 ? 'AM' : 'PM';
    $('date').textContent = DAYS[d.getUTCDay()]+', '+d.getUTCDate()+' '+MONTHS[d.getUTCMonth()];
  }
  // The TV shows its ad screensaver after about 5 minutes without a button. Press a harmless one before that, for up to 2 hours.
  function stayAwake(){
    lastPress = Date.now();
    TVKeys.press('play').then(function(){ report({event:'awake'}); }, function(e){ report({event:'awake', failed:e.message}); });
  }
  setInterval(function(){
    var now = Date.now();
    if(document.hidden || isOff || opening || now-lastUsed > STAY_AWAKE_MS || now-lastPress < AWAKE_EVERY_MS) return;
    stayAwake();
  }, AWAKE_CHECK_MS);
  if(!Q.get('asleep')) setTimeout(stayAwake, FIRST_AWAKE_MS);      // asleep: loaded while the TV switches off, a button press could stop that
  if(Q.get('ask')) ['getFastBootEnable','getWakeOnNetwrokEnable','getLanguage'].forEach(function(m){       // read only
    TVSystem.call('Setting', m).then(function(r){ report({event:'ask', what:m, answer:r}); }, function(e){ report({event:'ask', what:m, failed:e.message}); });
  });
  if(Q.get('selftest')){              // proof that this page can do both jobs without the Mac: YouTube opens only if the button press worked
    setTimeout(function(){ TVKeys.press('play').then(function(){ launch('youtube', 'YouTube'); }, function(e){ toast('Self-test failed: '+e.message, true); }); }, 4000);
  }
  if(Q.get('keys')){                  // what does our page notice when the TV's screensaver covers it?
    ['blur','focus','pagehide','freeze','resize'].forEach(function(n){ addEventListener(n, function(){ report({event:n}); }); });
    var frames = 0; (function count(){ frames++; requestAnimationFrame(count); })();
    setInterval(function(){ report({event:'beat', frames:frames, focus:document.hasFocus(), state:document.visibilityState}); frames = 0; }, 15000);
  }
  show(); tick();
  syncClock().then(wallpaper);
  setInterval(tick, 1000); setInterval(wallpaper, WALLPAPER_EVERY_MS); setInterval(syncClock, CLOCK_SYNC_EVERY_MS);
  document.fonts.ready.then(show);
  // The stock home mutes this app's sound for its ads and can leave it muted: nothing was heard until this was switched off.
  TVSystem.call('Audio', 'SetAdMuteState', false).then(function(r){ report({event:'sound', unmuted:r}); }, function(e){ report({event:'sound', failed:e.message}); });
  setTimeout(Sounds.prepare, 1500);      // after the photo is up
  report({event:'load', hasFocus:document.hasFocus(), visibility:document.visibilityState, size:innerWidth+'x'+innerHeight,
          readyMs:Math.round(performance.now()), ua:navigator.userAgent});
})();
