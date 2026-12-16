// Keeps a copy of the home in the TV, so it starts before the Wi-Fi is back (~6 s after a wake). Registered by keep.js.
// The page: the network first (2 s), else the saved copy, whatever the query. Files with ?v= in the address: the saved copy first.
// A new page is saved only after every file it names is saved, so the saved copy is never half of two versions.
// To pull it out of the TV again, publish sw-remove.js under the name sw.js.
'use strict';
var FILES = 'tv-home-files', PHOTOS = 'tv-home-photos', PAGE_LIMIT_MS = 2000;
var HOME = new URL('./', self.location).href, PAGE = HOME+'index.html';
var off = false;                                          // ?sw=0: stand aside

// Every file the page names: src="", href="" and <meta name="keep">.
function listed(html){
  var found = [], tag = /(?:src|href)="([^"#]+)"|<meta name="keep" content="([^"]+)"/g, m;
  while((m = tag.exec(html))) (m[1] ? [m[1]] : m[2].split(' ')).forEach(function(name){
    var address = new URL(name, PAGE).href;
    if(address.indexOf(HOME)===0) found.push(address);
  });
  return found;
}
function download(address, cache){
  return fetch(address, {cache:cache}).then(function(r){
    if(r.status!==200) throw new Error(r.status+' '+address);
    return r;
  });
}
function trim(cache, wanted){                             // old versions go
  return cache.keys().then(function(held){
    return Promise.all(held.filter(function(r){ return wanted.indexOf(r.url)<0; }).map(function(r){ return cache.delete(r); }));
  });
}
function saveFiles(cache, files, changed){
  return Promise.all(files.map(function(address){
    return cache.match(address).then(function(hit){
      if(hit && (address.indexOf('?v=')>0 || !changed)) return;
      return download(address, 'reload').then(function(r){ return cache.put(address, r); });
    });
  }));
}
// Fetches the page and, if it is new, saves its files and then the page. Resolves with the page.
function update(){
  return download(PAGE, 'no-cache').then(function(page){
    return Promise.all([page.clone().text(), caches.open(FILES)]).then(function(got){
      var html = got[0], cache = got[1], files = listed(html);
      return cache.match(PAGE).then(function(old){ return old ? old.text() : ''; }).then(function(before){
        var changed = html!==before;
        return saveFiles(cache, files, changed)
          .then(function(){ if(changed) return cache.put(PAGE, page.clone()).then(function(){ return trim(cache, files.concat(PAGE)); }); })
          .then(function(){ return page; });
      });
    });
  });
}
function openPage(event){
  var fresh = update();
  event.waitUntil(fresh.catch(function(){}));             // a slow download carries on, for the next start
  return caches.match(PAGE, {cacheName:FILES}).then(function(saved){
    if(!saved) return fresh.catch(function(){ return fetch(event.request); });
    var late = new Promise(function(resolve){ setTimeout(resolve, PAGE_LIMIT_MS, saved); });
    return Promise.race([fresh.catch(function(){ return saved; }), late]);
  }).then(function(r){ return new Response(r.body, {status:r.status, headers:r.headers}); });     // so the address keeps its ?query
}
function savedFirst(request){
  var name = request.url.indexOf(HOME+'wallpapers/')===0 ? PHOTOS : FILES;
  return caches.open(name).then(function(cache){
    return cache.match(request.url).then(function(hit){
      return hit || fetch(request).then(function(r){
        if(r.status===200) cache.put(request.url, r.clone());
        return r;
      });
    });
  });
}
function keepPhotos(addresses){                           // one at a time, the TV is weak
  var wanted = addresses.map(function(a){ return new URL(a, PAGE).href; });
  return caches.open(PHOTOS).then(function(cache){
    return wanted.reduce(function(done, address){
      return done.then(function(){ return cache.match(address); })
        .then(function(hit){ return hit || download(address, 'default').then(function(r){ return cache.put(address, r); }); })
        .catch(function(){});                             // missing one: tried again next time
    }, Promise.resolve()).then(function(){ return trim(cache, wanted); });
  });
}

self.addEventListener('install', function(event){ self.skipWaiting(); event.waitUntil(update()); });
self.addEventListener('activate', function(event){
  event.waitUntil(caches.keys().then(function(names){
    return Promise.all(names.filter(function(n){ return n.indexOf('tv-home-')===0 && n!==FILES && n!==PHOTOS; })
                            .map(function(n){ return caches.delete(n); }));
  }).then(function(){ return self.clients.claim(); }));
});
self.addEventListener('message', function(event){
  if(event.data && event.data.off) off = true;
  if(event.data && event.data.photos) event.waitUntil(keepPhotos(event.data.photos));
});
self.addEventListener('fetch', function(event){
  var request = event.request, url = new URL(request.url);
  if(off || request.method!=='GET' || request.url.indexOf(HOME)!==0) return;              // the clock's HEAD goes to the network
  if(request.mode==='navigate'){
    var address = url.origin+url.pathname;
    if((address===HOME || address===PAGE) && url.searchParams.get('sw')!=='0') event.respondWith(openPage(event));
    return;
  }
  if(url.searchParams.has('v')){ event.respondWith(savedFirst(request)); return; }
  event.respondWith(fetch(request).catch(function(e){     // no version in the name (the sound): the network, the saved copy without it
    return caches.match(request.url).then(function(hit){ if(hit) return hit; throw e; });
  }));
});
