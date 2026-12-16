// Interface sound: one soft note (made by tools/make-sound.py) for moving, opening and going back.
// Measured and heard on the TV, 17 Dec 2026: Web Audio never reaches its speakers, going back to the start of a clip silences it or hangs the page,
// so does pausing it, and a second loaded player silences both. So: one player, loaded again after each note. That load costs ~80 ms, so it waits
// for a calm moment: in a fast run of presses only the first has a note, and every move stays smooth. Off with ?keys=1 (testing, unless &sounds=1) and with the "Button sounds" row in the TV menu.
window.Sounds = (function(){
  var NOTE = 'sounds/note.wav?v=2', STUCK_MS = 2000, CALM_MS = 350;
  var player, ready = false, asked = false, timer, lastPress = 0;
  function reload(){
    var calmIn = lastPress+CALM_MS-Date.now();
    clearTimeout(timer); ready = false;
    if(calmIn>0) timer = setTimeout(reload, calmIn); else player.load();
  }
  function makePlayer(bytes){
    player = new Audio(); player.preload = 'auto';
    player.addEventListener('canplaythrough', function(){ ready = true; });
    player.addEventListener('ended', reload);
    player.addEventListener('playing', function(){ Home.report({event:'sound', playing:true}); });
    player.src = URL.createObjectURL(new Blob([bytes], {type:'audio/wav'}));
  }
  function prepare(){                                    // ahead of the first press
    if(asked) return;
    asked = true;
    fetch(NOTE).then(function(r){
      if(!r.ok) throw new Error(r.status+' '+NOTE);
      return r.arrayBuffer();
    }).then(makePlayer).catch(function(e){ asked = false; Home.report({event:'sound', failed:String(e)}); });      // the next press tries again
  }
  return {
    prepare: prepare,
    play: function(){                                    // resolves with true when the note plays, false when it was skipped
      lastPress = Date.now();
      prepare();
      if(!ready) return Promise.resolve(false);
      ready = false;
      timer = setTimeout(reload, STUCK_MS);               // if its end never comes
      return player.play().then(function(){ return true; });
    }
  };
})();
