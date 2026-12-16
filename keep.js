// Asks sw.js to keep a copy of the home in the TV, so it starts before the Wi-Fi is back. Only on https (or ?sw=1 to test); ?sw=0 removes it.
(function(){
  'use strict';
  var PHOTOS_AFTER_MS = 8000;                             // the photos for later, once the home is up
  var want = Home.Q.get('sw');
  if(!('serviceWorker' in navigator)) return;
  if(want==='0'){
    if(navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage({off:true});
    navigator.serviceWorker.getRegistration().then(function(r){ return r && r.unregister(); })
      .then(function(){ return caches.keys(); })
      .then(function(names){
        return Promise.all(names.filter(function(n){ return n.indexOf('tv-home-')===0; }).map(function(n){ return caches.delete(n); }));
      }).then(function(){ Home.report({event:'keep', removed:true}); }, function(e){ Home.report({event:'keep', failed:String(e)}); });
    return;
  }
  if(location.protocol!=='https:' && want!=='1') return;
  navigator.serviceWorker.register('sw.js').then(function(){ return navigator.serviceWorker.ready; }).then(function(r){
    setTimeout(function(){ r.active.postMessage({photos:Photos.addresses()}); }, PHOTOS_AFTER_MS);
    if(navigator.storage && navigator.storage.persist) return navigator.storage.persist().then(function(safe){   // ask the browser not to clear it
      return navigator.storage.estimate().then(function(e){
        Home.report({event:'keep', safe:safe, usedMB:Math.round(e.usage/1e6), roomMB:Math.round(e.quota/1e6)});
      });
    });
  }).catch(function(e){ Home.report({event:'keep', failed:String(e)}); });
})();
