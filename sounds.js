// Interface sound: one soft note (made by tools/make-sound.py) for moving, opening and going back.
// An <audio> player and not Web Audio, which the TV's speakers never gave; only one, three per sound took the moves from 60 to 15 fps.
// Off with ?keys=1 (testing, unless &sounds=1) and with the "Button sounds" row in the TV menu.
window.Sounds = (function(){
  var REWIND_MS = 300, player;
  function prepare(){                                    // ahead of the first press, which would stutter otherwise
    if(player) return;
    player = new Audio('sounds/note.wav?v=1'); player.preload = 'auto';
    player.addEventListener('ended', function(){           // back to its start now, so the next press doesn't have to
      setTimeout(function(){ if(player.paused) player.currentTime = 0; }, REWIND_MS);
    });
  }
  return {
    prepare: prepare,
    play: function(){
      prepare();
      if(player.currentTime!==0) player.currentTime = 0;
      return player.play();
    }
  };
})();
