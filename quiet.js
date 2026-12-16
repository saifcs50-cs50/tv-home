// Quiet mode, our own screensaver: after 5 minutes without a button only the photo and the clock stay.
// ?quiet=3 rests after 3 seconds, for testing.
window.Quiet = (function(){
  'use strict';
  var AFTER_MS = (+Home.Q.get('quiet') || 300)*1000, SHIFT_EVERY_MS = 10*60*1000, NIGHT_FROM = 21, NIGHT_TO = 5;
  var SHIFTS = [[0,0], [7,4], [12,-3], [4,-7], [-6,3]];   // a few px now and then, so the clock can't burn into the screen
  var on = false, timer, shifter, at = 0, mayRest = function(){ return true; }, resting = function(){};

  function move(){
    var s = SHIFTS[at];
    Home.$('clock').style.transform = 'translate3d('+s[0]+'px,'+s[1]+'px,0)';
  }
  function dim(){                                         // late in the evening it also dims, for a dark room
    var hour = Clock.now().getUTCHours();
    document.body.classList.toggle('night', hour>=NIGHT_FROM || hour<NIGHT_TO);
  }
  function touch(){ clearTimeout(timer); timer = setTimeout(rest, AFTER_MS); }
  function rest(){
    if(!mayRest()){ touch(); return; }
    on = true; resting();
    document.body.classList.add('quiet');
    dim();
    shifter = setInterval(function(){ at = (at+1) % SHIFTS.length; move(); dim(); }, SHIFT_EVERY_MS);
  }
  return {
    start: function(may, onRest){ mayRest = may; resting = onRest; touch(); },
    wake: function(){                                     // true: it was quiet, so this press only brought things back
      touch();
      if(!on) return false;
      on = false; clearInterval(shifter); at = 0; move();
      document.body.classList.remove('quiet', 'night');
      return true;
    }
  };
})();
