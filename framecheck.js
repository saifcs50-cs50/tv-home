// Frame check, for measuring moves on the TV. ?fc=1 sends one line per press to the Mac's log;
// ?fc=show also puts the last result in the top left corner. Without ?fc this file does nothing.
// For each press it follows the frames for 400 ms and records, per frame: the gap since the frame before, and how long this
// page's thread was busy with it (from the frame's start until style, layout, paint and the hand-over to the compositor were
// done). A 33 ms gap after a short busy time means the page's thread was idle and waiting: the compositor or GPU was behind.
// Also: tasks over 50 ms, when each transition ended, when the sound started, and the key's own time to the next frame.
// launcher.js loads it, only with ?fc.
(function(){
  'use strict';
  var mode = Home.Q.get('fc');
  if(!mode || !window.MessageChannel) return;
  var WINDOW_MS = 400, SLOW_MS = 25;
  var move = null, count = 0, box = null, longTasks = [], keyEntries = {};
  var channel = new MessageChannel(), waiting = [];
  channel.port1.onmessage = function(){ var done = waiting.shift(); if(done) done(performance.now()); };

  function r(x){ return Math.round(x*10)/10; }
  function label(el, pseudo){
    if(!el || !el.tagName) return '?';
    var cls = typeof el.className==='string' && el.className ? '.'+el.className.split(' ')[0] : '';
    return (el.id ? '#'+el.id : el.tagName.toLowerCase()+cls)+(pseudo || '');
  }

  function frame(ts){
    var m = move;
    if(!m || m.done) return;
    var row = {at:ts-m.start, gap:ts-m.last, busy:-1};
    m.last = ts; m.frames.push(row);
    waiting.push(function(t){ row.busy = t-ts; });       // runs once this frame's work on the page's thread is over
    channel.port2.postMessage(0);
    if(ts-m.start < WINDOW_MS) requestAnimationFrame(frame);
    else setTimeout(function(){ finish(m); }, 60);
  }

  function finish(m){
    if(m.done) return;
    m.done = true;
    if(move===m) move = null;
    var frames = m.frames.slice(1), worst = {gap:0, at:0, busy:0}, slow = [];   // the first gap is from the key, not a frame
    frames.forEach(function(f){
      if(f.gap>worst.gap) worst = f;
      if(f.gap>SLOW_MS) slow.push(Math.round(f.at)+'ms gap '+r(f.gap)+' busy '+r(f.busy));
    });
    var end = m.start+WINDOW_MS, key = keyEntries[Math.round(m.keyAt)];
    var result = {
      event:'framecheck', n:m.n, key:m.key, cut:m.cut || undefined,
      frames:frames.length, worstGapMs:r(worst.gap), worstAtMs:Math.round(worst.at), worstBusyMs:r(worst.busy),
      slow:slow.join(', ') || 'none',
      ends:m.ends.join(', ') || 'none',
      sound:m.soundAt===undefined ? 'none' : Math.round(m.soundAt)+'ms',
      longTasks:longTasks.filter(function(t){ return t.startTime<end && t.startTime+t.duration>m.start; })
                         .map(function(t){ return Math.round(t.startTime-m.start)+'ms for '+Math.round(t.duration)+'ms'; }).join(', ') || 'none',
      keyToFrameMs:key ? key.duration : undefined,
      flags:location.search
    };
    longTasks = longTasks.filter(function(t){ return t.startTime>=end; });
    Home.report(result);
    if(mode==='show') setTimeout(function(){ show(result); }, 100);   // drawn after the move, so it doesn't cost the move
  }

  function show(result){
    if(!box){
      box = document.createElement('pre');
      box.style.cssText = 'position:absolute;left:8px;top:8px;width:760px;height:110px;margin:0;padding:6px 10px;z-index:9;'+
        'font:15px/1.3 monospace;white-space:pre-wrap;background:rgba(0,0,0,.7);color:#fff;pointer-events:none;will-change:transform;contain:strict';
      document.body.appendChild(box);
    }
    box.textContent = '#'+result.n+' '+result.key+'  frames '+result.frames+'  worst gap '+result.worstGapMs+' ms at '+result.worstAtMs+
      ' ms (busy '+result.worstBusyMs+')\nslow: '+result.slow+'\nends: '+result.ends+'\nsound '+result.sound+'  long tasks: '+result.longTasks+
      '  key to frame: '+(result.keyToFrameMs===undefined ? '?' : result.keyToFrameMs+' ms');
  }

  // before launcher.js sees the key (capture on window runs first)
  addEventListener('keydown', function(e){
    if(move){ move.cut = true; finish(move); }          // pressed again before 400 ms: the old one ends here
    var now = performance.now();
    move = {n:++count, key:e.key || String(e.keyCode), keyAt:e.timeStamp, start:now, last:now, frames:[], ends:[]};
    requestAnimationFrame(frame);
  }, true);

  document.addEventListener('transitionend', function(e){
    if(move) move.ends.push(Math.round(performance.now()-move.start)+' '+label(e.target, e.pseudoElement)+' '+e.propertyName);
  }, true);

  if(window.Sounds && Sounds.play){                     // when the note actually started
    var play = Sounds.play;
    Sounds.play = function(){
      var m = move, p = play.apply(Sounds, arguments);
      if(m) p.then(function(){ m.soundAt = performance.now()-m.start; }, function(){});
      return p;
    };
  }

  try {
    new PerformanceObserver(function(list){ longTasks = longTasks.concat(list.getEntries()); }).observe({type:'longtask'});
  } catch(e) { /* not offered */ }
  try {                                                 // Event Timing: the key's time to the next frame on screen, in 8 ms steps
    new PerformanceObserver(function(list){
      list.getEntries().forEach(function(t){ if(t.name==='keydown') keyEntries[Math.round(t.startTime)] = t; });
    }).observe({type:'event', durationThreshold:16});
  } catch(e) { /* not offered */ }
})();
