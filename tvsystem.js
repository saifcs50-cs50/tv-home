// The TV's own system service, the one the stock home page uses: base64 JSON over a local websocket.
// call('Setting', 'powerOff') asks for something; on('PowerEvt1.0', f) hears about something.
window.TVSystem = (function(){
  var ADDRESS = 'ws://127.0.0.1:8000/?app=Home', ANSWER_MS = 8000, RETRY_MS = 3000, KEEP_ALIVE_MS = 5*60*1000;
  var socket, nextId = 0, waiting = {}, listeners = {}, ready = connect();
  function connect(){
    return new Promise(function(resolve){
      socket = new WebSocket(ADDRESS);
      socket.onopen = function(){ resolve(); };
      socket.onmessage = function(e){
        var m;
        try { m = JSON.parse(atob(e.data)); } catch(x) { return; }                        // not for us
        [].concat(m).forEach(function(one){
          var w = waiting[one.id];
          if(one.event){ (listeners[one.event] || []).forEach(function(f){ f(one.params); }); return; }
          if(!w) return;
          delete waiting[one.id];
          if(one.error!==undefined) w.no(new Error(JSON.stringify(one.error))); else w.yes(one.result);
        });
      };
      socket.onclose = function(){ setTimeout(function(){ ready = connect(); ready.then(resolve); }, RETRY_MS); };
    });
  }
  setInterval(function(){ if(socket.readyState===WebSocket.OPEN) socket.send('hi, are you there?'); }, KEEP_ALIVE_MS);   // as the stock page does
  return {
    call: function(service, method, params){
      return new Promise(function(yes, no){
        setTimeout(function(){ no(new Error(service+'.'+method+': no answer')); }, ANSWER_MS);
        ready.then(function(){
          var id = nextId++;
          waiting[id] = {yes:yes, no:no};
          socket.send(btoa(JSON.stringify({skyrpc:'1.0', id:id, service:service, method:method, params:params})));
        });
      });
    },
    on: function(event, f){ (listeners[event] = listeners[event] || []).push(f); }
  };
})();
