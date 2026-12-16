// Interface sound: one soft note (made by tools/make-sound.py) for moving, opening and going back.
// Our own browser's player can't keep up on this TV (17 Dec 2026): it can't rewind or pause, a second one silences both, loading again costs ~80 ms.
// So the note plays in the TV's second browser, where the helper page lives (helper.py): the page is asked over that browser's debug port.
// Without the helper our own player does it: one player, loaded again in a calm moment, so a fast run of presses has only one note.
// Off with ?keys=1 (testing, unless &sounds=1) and with the "Button sounds" row in the TV menu.
window.Sounds = (function(){
  var NOTE = 'sounds/note.wav?v=2', HELPER = 'ws://127.0.0.1:9224/devtools/page/1';
  var ANSWER_MS = 2500, AGAIN_MS = 60000;
  var asked = false, bytes, player = null;

  // ---- in the helper page. Runs there, not here: it makes the note ready, and lets go of the speakers a minute after the last press.
  function noteBox(base64){
    if(window.noteBox) window.noteBox.close();           // from before our page was loaded again
    var Context = window.AudioContext || window.webkitAudioContext, raw = atob(base64), data = new Uint8Array(raw.length), context, note, timer;
    for(var i=0; i<raw.length; i++) data[i] = raw.charCodeAt(i);
    window.noteBox = {
      open: function(){
        clearTimeout(timer); timer = setTimeout(window.noteBox.close, 60000);
        if(context) return context.state;
        context = new Context();
        if(!note) context.decodeAudioData(data.buffer.slice(0), function(b){ note = b; }, function(){});
        if(context.resume) context.resume();
        return 'new';
      },
      play: function(){
        window.noteBox.open();
        if(!note) return 'loading';
        var source = context.createBufferSource(); source.buffer = note; source.connect(context.destination); source.start(0);
        return context.state;
      },
      close: function(){ clearTimeout(timer); if(context){ context.close(); context = null; } return 'closed'; }
    };
    return window.noteBox.open();
  }
  function helperLink(code, gone){
    var link = new WebSocket(HELPER), id = 0, alive = false, late = setTimeout(function(){ link.close(); }, ANSWER_MS);
    function ask(expression){ link.send(JSON.stringify({id:++id, method:'Runtime.evaluate', params:{expression:expression, returnByValue:true}})); }
    link.onopen = function(){ ask(code); };
    link.onmessage = function(e){
      var m = JSON.parse(e.data), answer = m.result && m.result.result && m.result.result.value;
      Home.report({event:'sound', helper:answer || e.data.slice(0, 200)});
      if(alive || !answer) return;
      alive = true; clearTimeout(late);
    };
    link.onclose = function(){ clearTimeout(late); alive = false; gone(); };
    return {
      wake: function(){ if(alive) ask('noteBox.open()'); },
      play: function(){ if(alive) ask('noteBox.play()'); return alive; },
      release: function(){ if(alive) ask('noteBox.close()'); }
    };
  }

  // ---- our own player, when there is no helper
  function ownPlayer(){
    var STUCK_MS = 2000, CALM_MS = 350, audio = new Audio(), ready = false, lastPress = 0, timer;
    function reload(){
      var calmIn = lastPress+CALM_MS-Date.now();
      clearTimeout(timer); ready = false;
      if(calmIn>0) timer = setTimeout(reload, calmIn); else audio.load();
    }
    audio.preload = 'auto';
    audio.addEventListener('canplaythrough', function(){ ready = true; });
    audio.addEventListener('ended', reload);
    audio.src = URL.createObjectURL(new Blob([bytes], {type:'audio/wav'}));
    return {
      play: function(){
        lastPress = Date.now();
        if(!ready) return false;
        ready = false; timer = setTimeout(reload, STUCK_MS);                    // if its end never comes
        audio.play().catch(function(e){ Home.report({event:'sound', failed:String(e)}); });
        return true;
      },
      wake: function(){}, release: function(){},
      drop: function(){ clearTimeout(timer); audio.removeEventListener('ended', reload); audio.removeAttribute('src'); audio.load(); }
    };
  }

  function base64(){ return btoa(String.fromCharCode.apply(null, new Uint8Array(bytes))); }
  function connect(){
    var own;
    player = helperLink('('+noteBox+')("'+base64()+'")', function(){            // no helper, or it was restarted: our own player until it is back
      if(player && player.drop) return;
      own = ownPlayer(); player = own;
      setTimeout(function(){ own.drop(); connect(); }, AGAIN_MS);
    });
  }
  function prepare(){                                    // ahead of a press: at the start, and when quiet mode ends
    if(asked){ if(player) player.wake(); return; }
    asked = true;
    fetch(NOTE).then(function(r){
      if(!r.ok) throw new Error(r.status+' '+NOTE);
      return r.arrayBuffer();
    }).then(function(b){ bytes = b; connect(); })
      .catch(function(e){ asked = false; Home.report({event:'sound', failed:String(e)}); });      // the next press tries again
  }
  return {
    prepare: prepare,
    play: function(){ if(!asked) prepare(); return !!player && player.play(); },           // true when the note plays, false when it was skipped
    release: function(){ if(player) player.release(); }        // an app or input opens: it gets the speakers to itself
  };
})();
