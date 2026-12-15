// Controls the TV from inside the TV, without the Mac. press(): its remote-control service ("Coolink", same messages as coolink.py).
// open() and close(): its app service.
window.TVKeys = (function(){
  var HOST = '127.0.0.1', PORT = 65432, DEVICE = 'Smart_C709', TIMEOUT_MS = 4000;
  var SERVICE = 'coolink:serviceId:remote-ctrl-service-id', CODES = {play:126};
  var encoder = new TextEncoder();
  function varint(n){ var out = []; while(n > 127){ out.push(n & 127 | 128); n >>= 7; } out.push(n); return out; }
  function block(tag, bytes){ return varint(tag << 3 | 2).concat(varint(bytes.length), bytes); }
  function text(s){ return Array.from(encoder.encode(s)); }
  function message(code){
    return new Uint8Array(block(2, block(1, text(SERVICE)).concat(
      block(2, text('inject_keycode')), block(3, text(JSON.stringify({keyCode:code}))), varint(4 << 3), varint(1))));
  }
  function press(key){                                   // resolves once the TV has said yes
    return new Promise(function(resolve, reject){
      var socket = new WebSocket('ws://'+HOST+':'+PORT+'/device/'+DEVICE+'/ws'), introduced = false;
      var timer = setTimeout(function(){ finish(reject, new Error('no answer')); }, TIMEOUT_MS);
      function finish(done, value){ clearTimeout(timer); socket.onclose = socket.onerror = null; socket.close(); done(value); }
      socket.binaryType = 'arraybuffer';
      socket.onmessage = function(e){
        if(!introduced){ introduced = true; socket.send(message(CODES[key])); return; }      // the TV introduces itself first
        var answer = typeof e.data==='string' ? e.data : new TextDecoder().decode(e.data);
        if(/"code"\s*:\s*0\b/.test(answer)) finish(resolve); else finish(reject, new Error('refused'));
      };
      socket.onerror = socket.onclose = function(){ finish(reject, new Error('no connection')); };
    });
  }
  function ask(method, params){
    return fetch('http://'+HOST+'/jsonrpc', {method:'POST', headers:{'Content-Type':'application/json'},
                 body:JSON.stringify({jsonrpc:'2.0', id:1, method:method, params:params})})
      .then(function(r){ return r.json(); }).then(function(d){ if(d.error) throw new Error(d.error.message); });
  }
  function plugin(method, name){ return ask('Controller.1.'+method, {callsign:name}); }
  return {
    press: press,
    open: function(name){ return plugin('activate', name); },
    close: function(name){ return plugin('deactivate', name); },
    tellHelper: function(){ return ask('WebKitBrowser.1.visibility', 'visible'); }      // helper.py: "going to sleep"; its page is 1x1, nothing shows
  };
})();
