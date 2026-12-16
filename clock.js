// The clock: the server's time (the TV's can be wrong), always IST. The last correction is saved, so the time is right at once,
// before the Wi-Fi is back. Two failed checks in a row put a "No internet" line under the date.
window.Clock = (function(){
  'use strict';
  var IST_OFFSET_MS = 330*60000, SYNC_EVERY_MS = 10*60*1000, FIRST_RETRY_MS = 8000, RETRY_MS = 15000, SYNC_LIMIT_MS = 8000, ONLINE_LIMIT_MS = 5000, JUMP_MS = 60000;
  var DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  var MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  var offset = +Home.saved('clockOffset') || 0, shown = '', failures = 0, next, syncing = false, synced = function(){};
  var started = Date.now()-performance.now();

  function now(){ return new Date(Date.now()+offset+IST_OFFSET_MS); }     // read with getUTC*
  function tick(){
    var start = Date.now()-performance.now();             // moves when the TV corrects its own clock (ours is wrong then) or after standby: ask again now
    if(Math.abs(start-started)>JUMP_MS){ started = start; sync(); }
    var d = now(), h = d.getUTCHours(), m = d.getUTCMinutes(), time = ((h%12)||12)+':'+(m<10?'0':'')+m;
    var date = DAYS[d.getUTCDay()]+', '+d.getUTCDate()+' '+MONTHS[d.getUTCMonth()];
    if(time+date===shown) return;                         // repaint once a minute, not every second
    shown = time+date;
    Home.$('time').textContent = time;
    Home.$('ampm').textContent = h<12 ? 'AM' : 'PM';
    Home.$('date').textContent = date;
  }
  function sync(){
    if(syncing) return;
    syncing = true; clearTimeout(next);
    var t0 = performance.now(), stop = new AbortController(), limit = setTimeout(function(){ stop.abort(); }, SYNC_LIMIT_MS);
    fetch('index.html', {method:'HEAD', cache:'no-store', signal:stop.signal}).then(function(r){
      var date = new Date(r.headers.get('Date')).getTime();
      if(date){ offset = date+500-(Date.now()-(performance.now()-t0)/2); Home.save('clockOffset', Math.round(offset)); }   // Date has 1 s resolution; the trip is timed by a clock the TV can't correct half way
      failures = 0;
    }, function(){ failures++; }).then(function(){
      clearTimeout(limit); syncing = false;
      Home.$('offline').hidden = failures<2;
      next = setTimeout(sync, failures===0 ? SYNC_EVERY_MS : failures===1 ? FIRST_RETRY_MS : RETRY_MS);   // after a wake the Wi-Fi takes ~6 s
      tick(); synced();
    });
  }
  function online(){                                      // asks our own site, so it knows better than the TV does
    if(navigator.onLine===false) return Promise.resolve(false);
    var stop = new AbortController(), limit = setTimeout(function(){ stop.abort(); }, ONLINE_LIMIT_MS);
    return fetch('index.html', {method:'HEAD', cache:'no-store', signal:stop.signal}).then(function(){ return true; }, function(){ return false; })
      .then(function(yes){ clearTimeout(limit); return yes; });
  }
  function start(onSync){
    synced = onSync;
    tick(); sync(); setInterval(tick, 1000);
    addEventListener('online', sync); addEventListener('offline', sync);
  }
  return {now:now, start:start, online:online};
})();
