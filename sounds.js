// Soft interface sounds, made here from scratch (no sound files): a short wooden tick for moving, a deeper double one for opening.
// Off with ?keys=1 (testing) and with the "Button sounds" row in the TV menu.
window.Sounds = (function(){
  var RATE = 44100, IDLE_MS = 2*60*1000, VOLUME = 0.8;
  var context, clips, idleTimer;
  function tick(data, at, pitch, loudness){              // a tone that drops a little and dies away in about 130 ms (50 ms at a quarter of this volume was not heard on the TV)
    var start = Math.floor(at*RATE), length = Math.floor(0.2*RATE), phase = 0;
    for(var i=0; i<length; i++){
      var t = i/RATE, fade = Math.min(1, t/0.0015)*Math.exp(-t*28);
      phase += 2*Math.PI*pitch*(1+0.35*Math.exp(-t*160))/RATE;
      data[start+i] += loudness*fade*(Math.sin(phase)+0.22*Math.sin(2.76*phase)*Math.exp(-t*60));
    }
  }
  function clip(seconds, draw){
    var buffer = context.createBuffer(1, Math.ceil(seconds*RATE), RATE); draw(buffer.getChannelData(0)); return buffer;
  }
  function prepare(){
    context = new (window.AudioContext || window.webkitAudioContext)({latencyHint:'interactive'});
    clips = {
      move: clip(0.22, function(d){ tick(d, 0, 920, 0.8); }),
      open: clip(0.32, function(d){ tick(d, 0, 620, 0.9); tick(d, 0.1, 930, 0.8); }),
      back: clip(0.32, function(d){ tick(d, 0, 780, 0.8); tick(d, 0.1, 520, 0.7); })
    };
  }
  function ready(){ if(!context) prepare(); return context.state==='running' ? Promise.resolve() : context.resume(); }
  return {
    play: function(name){
      ready().then(function(){
        var source = context.createBufferSource(), gain = context.createGain();
        gain.gain.value = VOLUME; source.buffer = clips[name];
        source.connect(gain); gain.connect(context.destination); source.start();
      }).catch(function(){ /* no sound is fine */ });
      clearTimeout(idleTimer); idleTimer = setTimeout(function(){ context.suspend(); }, IDLE_MS);   // no audio work while nobody presses
    },
    prepare: function(){ if(!context) prepare(); },                  // ahead of the first press, which would stutter otherwise
    check: function(){ return ready().then(function(){ return context.state+', '+Math.round((context.baseLatency||0)*1000)+' ms'; }); }   // silent
  };
})();
