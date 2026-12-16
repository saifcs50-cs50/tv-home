// The home itself: what is highlighted, the buttons, power and staying awake. The other parts are in their own files.
// URL flags: ?keys=1 show and log every key, ?hour=17.5 preview a time of day, ?quiet=3 rest after 3 s, ?do=off switch the TV off,
// ?fc=1 time every move (framecheck.js), ?sw=1 keep a copy on http too, ?sw=0 remove it.
(function(){
  'use strict';
  var Q = Home.Q, $ = Home.$, all = Home.all, report = Home.report, toast = Home.toast;
  var PRESSED_MS = 600, REPORT_MS = 400, LAST_NOTE_MS = 600, DIP_MS = 120, POWER_AGAIN_MS = 3000, CONNECT_MS = 5000, WALLPAPER_EVERY_MS = 60*1000;
  var AWAKE_EVERY_MS = 3*60*1000, AWAKE_CHECK_MS = 15000, SLEPT_MS = 2*60*1000, FIRST_AWAKE_MS = 2500, STAY_AWAKE_MS = 2*60*60*1000;
  var apps = all('.app'), buttons = all('.round');
  var place = {area:'dock', dock:0, top:0, row:0};          // area: dock, top or panel
  var glow = $('glow'), dockX = apps.map(function(a){ return a.offsetLeft-apps[0].offsetLeft; });   // measured once: no layout work per press
  var lastUsed = Date.now(), lastPress = lastUsed;        // by a person; by anyone, our own awake press included
  var switchOff = Q.get('do')==='off';                    // the phone app's way of switching the TV off
  if(switchOff){                                          // out of the address first, so a reload never does it again
    var rest = new URLSearchParams(location.search); rest.delete('do');
    history.replaceState(null, '', location.pathname+(String(rest) ? '?'+rest : ''));
  }

  // ---- what is highlighted
  function mark(list, i){ list.forEach(function(el,k){ el.classList.toggle('on', k===i); }); }
  function show(){
    glow.classList.toggle('away', place.area!=='dock');
    glow.style.transform = 'translate3d('+dockX[place.dock]+'px,0,0)';
    mark(apps, place.area==='dock' ? place.dock : -1);
    mark(buttons, place.area==='top' ? place.top : -1);
    if(place.area==='panel') Panels.show(place.row);
  }
  function within(i, count){ return Math.max(0, Math.min(count-1, i)); }

  // ---- round buttons and their menus
  function openPanel(button){
    place.area = 'panel';
    button.classList.add('open'); Panels.open(button.dataset.panel);
    place.row = Panels.startRow(); show();
  }
  function closePanel(){
    buttons.forEach(function(b){ b.classList.remove('open'); });
    Panels.close(); place.area = 'top'; show();
  }

  // ---- apps
  function launch(tile){
    if(!Opening.confirmed(tile.dataset.app)) return;
    if(place.area==='panel') closePanel();
    place.area = 'dock'; place.dock = apps.indexOf(tile);
    Opening.open(tile); show();
    setTimeout(Sounds.release, LAST_NOTE_MS);
  }
  // ---- TV inputs (inputs.js): the menu closes, and the TV menu button stays highlighted for when our page comes back
  function showInput(input){
    if(place.area==='panel') closePanel();
    TVInputs.show(input);
    setTimeout(Sounds.release, LAST_NOTE_MS);
  }
  Panels.set({
    normalTV:function(){ launch(apps.filter(function(a){ return a.dataset.app==='normal'; })[0]); },
    showInput:showInput,
    refilled:function(){ if(place.area==='panel'){ place.row = within(place.row, Panels.count()); show(); } }     // the inputs came in
  });
  Opening.onChange(show);

  // ---- input: real key events, from the TV remote or the phone remote (which presses the TV's own buttons)
  var KEY_NAMES = {ArrowLeft:'left', ArrowRight:'right', ArrowUp:'up', ArrowDown:'down', Enter:'enter', Escape:'back', Backspace:'back', GoBack:'back', BrowserBack:'back',
                   Home:'home', GoHome:'home', BrowserHome:'home'};
  var KEY_CODES = {37:'left', 39:'right', 38:'up', 40:'down', 13:'enter', 8:'back', 27:'back', 461:'back', 10009:'back', 36:'home', 172:'home'};
  var ACTIONS = {
    dock: {
      left:function(){ place.dock = within(place.dock-1, apps.length); },
      right:function(){ place.dock = within(place.dock+1, apps.length); },
      up:function(){ place.area = 'top'; },
      enter:function(){ launch(apps[place.dock]); }
    },
    top: {
      left:function(){ place.top = within(place.top-1, buttons.length); },
      right:function(){ place.top = within(place.top+1, buttons.length); },
      down:function(){ place.area = 'dock'; },
      back:function(){ place.area = 'dock'; },
      enter:function(){ openPanel(buttons[place.top]); }
    },
    panel: {
      up:function(){ if(place.row===0) closePanel(); else place.row--; },
      down:function(){ place.row = within(place.row+1, Panels.count()); },
      left:function(){ panelBack(); },
      back:function(){ panelBack(); },
      enter:function(){
        var menu = Panels.current(), at = place.row;
        Panels.run(at);
        if(place.area!=='panel') return;
        if(Panels.current()!==menu){ place.row = Panels.startRow(); return; }   // a list inside the menu opened
        Panels.refill(); place.row = within(at, Panels.count());                  // the notes may have changed
      }
    }
  };
  function panelBack(){                                   // from TV inputs to the TV menu; from a menu to its button
    var at = Panels.up();
    if(at<0) closePanel(); else place.row = at;
  }
  function soundsOn(){ return (!Q.get('keys') || !!Q.get('sounds')) && Home.saved('sounds')!=='off'; }       // ?keys=1 is testing: silent
  function sound(name){
    requestAnimationFrame(function(){ setTimeout(function(){           // the move gets the first frame to itself
      report({event:'sound', played:Sounds.play() && name});               // no sound is fine
    }, 0); });
  }
  function press(name){
    if(TVInputs.isOpen()){                                // an input shows: only Back and Home do anything, and both bring our page back
      if(name!=='back' && name!=='home') return;
      TVInputs.leave();
      if(soundsOn()) sound('back');
      return;
    }
    if(name!=='enter') Opening.disarm();
    if(Opening.busy()){                                   // only Back does anything while an app is opening
      if(name!=='back') return;
      Opening.cancel();
      if(soundsOn()) sound('back');
      return;
    }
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
  var SVG = 'http://www.w3.org/2000/svg', pressedTimer, nowIcon;
  var icons = Object.keys(ICONS).reduce(function(made, name){          // all made once, ahead of time: a press only shows one
    var svg = document.createElementNS(SVG, 'svg'), path = document.createElementNS(SVG, 'path');
    svg.setAttribute('viewBox', '0 0 24 24'); path.setAttribute('d', ICONS[name]);
    svg.appendChild(path); $('pressed').appendChild(svg); made[name] = svg;
    return made;
  }, {});
  function showPressed(name){
    var icon = icons[name];
    if(!icon) return;
    if(icon!==nowIcon){
      if(nowIcon) nowIcon.classList.remove('now');
      icon.classList.add('now'); nowIcon = icon;
    }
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
  function awake(){ isOff = false; lastUsed = lastPress = Date.now(); Quiet.wake(); }
  function power(){
    var again = Date.now()-lastPower < POWER_AGAIN_MS;
    lastPower = Date.now();
    if(again) return;                                     // an impatient second press must not undo the first
    if(isOff){ awake(); return; }                         // this press is waking the TV up
    isOff = true;
    TVKeys.tellHelper().catch(function(e){ report({event:'helper', failed:e.message}); })       // it puts our page back before the TV sleeps
      .then(function(){ return TVSystem.call('Setting', 'powerOff'); }).then(function(r){
      report({event:'power', answer:r});
      if((r && r.ret!==undefined ? r.ret : r)!==1) isOff = false;
    }, function(e){ isOff = false; toast("Couldn't turn the TV off"); report({event:'power', failed:e.message}); });
  }
  TVSystem.on('PowerEvt1.0', function(p){                 // DCOff: going to standby, DCOn: back on
    report({event:'power', tv:p});
    if(p && p.DCOn){ awake(); TVInputs.leave(); }           // wake up on our home
    else if(p && p.DCOff) isOff = true;
  });
  var dipTimer;
  function dip(){                                         // OK: what is highlighted gives way a little
    document.body.classList.add('pressing');
    clearTimeout(dipTimer); dipTimer = setTimeout(function(){ document.body.classList.remove('pressing'); }, DIP_MS);
  }
  var woke = false;                                       // was the last press only a wake-up?
  document.addEventListener('keydown', function(e){
    if(e.key==='PowerOff'){ e.preventDefault(); report({event:'keydown', key:e.key}); power(); return; }
    var name = KEY_NAMES[e.key] || KEY_CODES[e.keyCode];
    if(name==='home' && !TVInputs.isOpen()) name = undefined;          // on our home, Home is left to the TV as before
    requestAnimationFrame(function(){ setTimeout(function(){          // after the move has started, so it never waits for this
      showPressed(name || e.key);
    }, 0); });
    setTimeout(function(){ report({event:'keydown', key:e.key, code:e.code, keyCode:e.keyCode}); }, REPORT_MS);   // after the move
    if(name==='enter' && !e.repeat) dip();
    if(!name) return;                                     // volume, and our own awake press, leave quiet mode alone
    lastUsed = lastPress = Date.now(); isOff = false;     // a button reached us, so the TV is on, whatever we missed
    e.preventDefault(); if(Q.get('keys')) timeMove();
    if(e.repeat && (woke || name==='enter')) return;      // a held OK is one OK; the hold that woke it does nothing more
    woke = Quiet.wake();
    if(woke) Sounds.prepare(); else press(name);
  });
  function back(){ Opening.end(); Quiet.wake(); TVInputs.leave(); }         // the home is in front again
  document.addEventListener('visibilitychange', function(){
    report({event:'visibility', state:document.visibilityState});
    if(document.hidden) Sounds.release(); else back();
  });
  addEventListener('pageshow', function(e){ if(e.persisted) back(); });          // Back out of JioHotstar
  Quiet.start(function(){ return !Opening.busy() && !TVInputs.isOpen(); }, function(){     // no quiet mode over an input
    if(place.area!=='dock'){ closePanel(); place.area = 'dock'; }
    Opening.disarm(); Home.hideToast(); show();
  });

  // The TV shows its ad screensaver after about 5 minutes without a button. Press a harmless one before that, for up to 2 hours.
  function stayAwake(){
    lastPress = Date.now();
    TVKeys.press('play').then(function(){ report({event:'awake'}); }, function(e){ report({event:'awake', failed:e.message}); });
  }
  var lastCheck = Date.now();
  setInterval(function(){
    var now = Date.now(), slept = now-lastCheck > SLEPT_MS;
    lastCheck = now;                                      // we stood still for minutes: the TV was in standby, and its "on" message can get lost
    if(slept && !document.hidden){ awake(); report({event:'slept'}); }
    if(document.hidden || isOff || Opening.busy() || TVInputs.isOpen() || now-lastUsed > STAY_AWAKE_MS || now-lastPress < AWAKE_EVERY_MS) return;   // no Play pressed into an HDMI device
    stayAwake();
  }, AWAKE_CHECK_MS);
  // asleep: loaded while the TV switches off, a button press could stop that. The same for a page that is about to switch it off.
  if(!Q.get('asleep') && !switchOff) setTimeout(stayAwake, FIRST_AWAKE_MS);
  if(Q.get('ask')) ['getFastBootEnable','getWakeOnNetwrokEnable','getLanguage'].forEach(function(m){       // read only
    TVSystem.call('Setting', m).then(function(r){ report({event:'ask', what:m, answer:r}); }, function(e){ report({event:'ask', what:m, failed:e.message}); });
  });
  if(Q.get('selftest')){              // proof that this page can do both jobs without the Mac: YouTube opens only if the button press worked
    setTimeout(function(){ TVKeys.press('play').then(function(){ launch(apps[0]); }, function(e){ toast('Self-test failed: '+e.message, 60000); }); }, 4000);
  }
  if(Q.get('fc')){                    // the frame checker, only when asked for
    var checker = document.createElement('script'); checker.src = 'framecheck.js'; document.body.appendChild(checker);
  }
  if(Q.get('keys')){                  // what does our page notice when the TV's screensaver covers it?
    ['blur','focus','pagehide','freeze','resize'].forEach(function(n){ addEventListener(n, function(){ report({event:n}); }); });
    var frames = 0; (function count(){ frames++; requestAnimationFrame(count); })();
    setInterval(function(){ report({event:'beat', frames:frames, focus:document.hasFocus(), state:document.visibilityState}); frames = 0; }, 15000);
  }
  show();
  Clock.start(Photos.show); Photos.show();                // both at once, with the saved correction; the sync fixes them if it must
  setInterval(Photos.show, WALLPAPER_EVERY_MS);
  document.fonts.ready.then(show);
  // The stock home mutes this app's sound for its ads and can leave it muted: nothing was heard until this was switched off.
  var unmuted = TVSystem.call('Audio', 'SetAdMuteState', false);
  unmuted.then(function(r){ report({event:'sound', unmuted:r}); }, function(e){ report({event:'sound', failed:e.message}); });
  if(switchOff){                      // any answer from the TV means we are connected; then do what the power button does, once
    var gaveUp = false, tooLong = setTimeout(function(){ gaveUp = true; toast("Couldn't reach the TV to switch it off", 8000); }, CONNECT_MS);
    var connected = function(){ if(gaveUp) return; clearTimeout(tooLong); power(); };
    unmuted.then(connected, connected);
  }
  if(soundsOn()) setTimeout(Sounds.prepare, 1500);      // after the photo is up
  report({event:'load', hasFocus:document.hasFocus(), visibility:document.visibilityState, size:innerWidth+'x'+innerHeight,
          readyMs:Math.round(performance.now()), ua:navigator.userAgent});
})();
