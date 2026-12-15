// Soft interface sounds, made here from scratch (no sound files): a short wooden tick for moving, a double one for opening and going back.
// Played as small WAV clips in <audio> elements: the TV's speakers never gave the Web Audio version (Saif, 16 Dec 2026).
// Off with ?keys=1 (testing, unless &sounds=1) and with the "Button sounds" row in the TV menu.
window.Sounds = (function(){
  var RATE = 48000, VOLUME = 0.5, HEADER = 44;
  var players;                                           // one per sound: nine at once took the moves from 60 to 15 fps
  function tick(data, at, pitch, loudness){              // a tone that drops a little and dies away in about 130 ms
    var start = Math.floor(at*RATE), length = Math.floor(0.2*RATE), phase = 0;
    for(var i=0; i<length; i++){
      var t = i/RATE, fade = Math.min(1, t/0.0015)*Math.exp(-t*28);
      phase += 2*Math.PI*pitch*(1+0.35*Math.exp(-t*160))/RATE;
      data[start+i] += loudness*fade*(Math.sin(phase)+0.22*Math.sin(2.76*phase)*Math.exp(-t*60));
    }
  }
  function wav(seconds, draw){                           // 16 bit, mono
    var samples = new Float32Array(Math.ceil(seconds*RATE)), bytes = samples.length*2, view = new DataView(new ArrayBuffer(HEADER+bytes));
    function text(at, s){ for(var i=0; i<s.length; i++) view.setUint8(at+i, s.charCodeAt(i)); }
    draw(samples);
    text(0, 'RIFF'); view.setUint32(4, HEADER-8+bytes, true); text(8, 'WAVEfmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, RATE, true); view.setUint32(28, RATE*2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); text(36, 'data'); view.setUint32(40, bytes, true);
    samples.forEach(function(x, i){ view.setInt16(HEADER+i*2, Math.max(-1, Math.min(1, x*VOLUME))*32767, true); });
    return URL.createObjectURL(new Blob([view], {type:'audio/wav'}));
  }
  function prepare(){
    if(players) return;
    var clips = {
      move: wav(0.35, function(d){ tick(d, 0.02, 920, 0.8); }),
      open: wav(0.45, function(d){ tick(d, 0.02, 620, 0.9); tick(d, 0.12, 930, 0.8); }),
      back: wav(0.45, function(d){ tick(d, 0.02, 780, 0.8); tick(d, 0.12, 520, 0.7); })
    };
    players = {};
    Object.keys(clips).forEach(function(name){
      players[name] = new Audio(clips[name]); players[name].preload = 'auto';
    });
  }
  return {
    prepare: prepare,                                    // ahead of the first press, which would stutter otherwise
    play: function(name){
      prepare();
      var a = players[name];
      a.currentTime = 0;
      return a.play();
    }
  };
})();
