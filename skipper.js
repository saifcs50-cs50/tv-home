// Mutes YouTube's ads on the TV and presses Skip the moment it can. Also jumps over sponsor parts inside videos (SponsorBlock, sponsor.ajay.app).
// It links to the YouTube app the way a phone does ("Link with TV code"), so nothing in the app is changed. Ads that can't be skipped are muted only.
// Plain JavaScript: runs in a page that may talk to youtube.com, and in Node (run.mjs).
(function(root){
  'use strict';
  var API = 'https://www.youtube.com/api/lounge', NAME = 'TV Home';
  var RETRY_MS = [2000, 5000, 15000, 60000], SILENT_MS = 90000, STEADY_MS = 60000, SKIP_LEAD_S = 0.2, MIN_PART_S = 1;
  var AD_OVER = {'0':1, '1082':1}, PLAYING = '1';

  function form(data){ return Object.keys(data).map(function(k){ return k+'='+encodeURIComponent(data[k]); }).join('&'); }
  function post(url, data){
    return fetch(url, {method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'}, body:form(data)});
  }
  function json(answer){ if(!answer.ok) throw new Error('YouTube said '+answer.status); return answer.json(); }

  // ---- linking, once: the code from YouTube on the TV (Settings, Link with TV code) becomes a lasting screen id
  function link(code){
    return post(API+'/pairing/get_screen', {pairing_code:code.replace(/\D/g, '')}).then(json).then(function(d){ return d.screen.screenId; });
  }
  function token(screenId){
    return post(API+'/pairing/get_lounge_token_batch', {screen_ids:screenId}).then(json).then(function(d){ return d.screens[0].loungeToken; });
  }

  // ---- the stream: "<length>\n<json>" pieces. Length counts characters.
  function pieces(onEvent){
    var text = '';
    return function(more){
      text += more;
      for(;;){
        var line = text.indexOf('\n'), size = +text.slice(0, line);
        if(line < 0 || text.length < line+1+size) return;
        var list = JSON.parse(text.slice(line+1, line+1+size));
        text = text.slice(line+1+size);
        list.forEach(function(one){ onEvent(one[0], one[1][0], one[1][1]); });
      }
    };
  }

  // options: screenId, deviceId, log(words), sponsors (false = leave sponsor parts alone)
  function start(options){
    var log = options.log || function(){}, stopped = false, tries = 0, linkedAt = 0, session = null, muted = false, ours = false, volume = '100', timer = null, video = null;

    function common(){ return {device:'REMOTE_CONTROL', app:'youtube-desktop', name:NAME, id:options.deviceId, loungeIdToken:session.token, VER:'8', v:'2', CVER:'1'}; }
    function command(name, data){
      var here = session, body = {count:'1', ofs:String(here.sent), req0__sc:name}, query = common();
      Object.keys(data || {}).forEach(function(k){ body['req0_'+k] = data[k]; });
      query.SID = here.sid; query.gsessionid = here.gsession; query.RID = String(++here.rid); query.AID = String(here.last);
      here.sent++;
      return post(API+'/bc/bind?'+form(query), body).then(function(r){ if(!r.ok) throw new Error(name+': '+r.status); return true; }).catch(function(e){ log('failed '+e.message); return false; });
    }
    function mute(on){
      if(on ? muted : !ours) return;                     // ours: we muted it. What the viewer muted stays muted
      ours = muted = on;
      command('setVolume', {volume:volume, muted:String(on)}).then(function(ok){ if(!ok && ours===on) ours = muted = !on; });   // failed: the next chance tries again
    }

    // ---- ads
    function ad(data){
      if(data.adState!==undefined && AD_OVER[data.adState] && data.currentTime!=='0'){ if(ours) log('ad over'); mute(false); return; }
      if(data.isSkipEnabled==='true'){ log('skipped an ad'); command('skipAd'); mute(false); return; }
      if(!muted) log('ad: muted');
      mute(true);
    }

    // ---- sponsor parts. Only the first 4 characters of the video id's hash are sent, so the service never learns the video.
    function partsOf(id){
      return fetch('https://sponsor.ajay.app/api/skipSegments/'+sha256(id).slice(0, 4)+'?category=sponsor&actionType=skip').then(function(r){ return r.status===404 ? [] : json(r); }).then(function(list){
        var mine = list.filter(function(one){ return one.videoID===id; })[0];
        return mine ? mine.segments.map(function(s){ return s.segment; }).sort(function(a, b){ return a[0]-b[0]; }) : [];
      }).catch(function(e){ log('no sponsor list: '+e.message); return []; });
    }
    function plan(){                                     // one timer, to the next sponsor part
      clearTimeout(timer);
      if(!video || !video.parts || video.state!==PLAYING) return;
      var now = video.at+(Date.now()-video.seen)/1000*video.speed;
      var next = video.parts.filter(function(p){ return p[1]-now > MIN_PART_S; })[0];
      if(!next) return;
      timer = setTimeout(function(){ log('jumped over a sponsor part'); command('seekTo', {newTime:String(Math.ceil(next[1]))}); }, Math.max(0, (next[0]-now-SKIP_LEAD_S)/video.speed*1000));
    }
    function playing(data){
      if(data.videoId!==undefined && (!video || video.id!==data.videoId)){
        video = data.videoId ? {id:data.videoId, parts:null, speed:1} : null;
        var mine = video;
        if(mine && options.sponsors!==false) partsOf(mine.id).then(function(parts){ mine.parts = parts; if(mine===video) plan(); });
      }
      if(!video) return;
      if(data.currentTime!==undefined){ video.at = +data.currentTime; video.seen = Date.now(); }
      if(data.state!==undefined) video.state = data.state;
      if(data.state===PLAYING) mute(false);
      plan();
    }

    var HEAR = {
      nowPlaying:playing, onStateChange:playing, onAdStateChange:ad, adPlaying:ad,
      onVolumeChanged:function(d){ volume = d.volume; muted = d.muted==='true'; },
      onPlaybackSpeedChanged:function(d){ 
        if(!video) return;
        if(video.state===PLAYING) video.at += (Date.now()-video.seen)/1000*video.speed;      // how far it got at the old speed
        video.seen = Date.now(); video.speed = +d.playbackSpeed || 1; plan();
      },
      loungeScreenDisconnected:function(){ throw new Error('YouTube closed on the TV'); }
    };

    // ---- one connection, from start to loss
    function connect(){
      return token(options.screenId).then(function(t){
        session = {token:t, sid:'', gsession:'', rid:1, sent:0, last:0};
        var query = common(); query.RID = '1';
        return post(API+'/bc/bind?'+form(query), {count:'0'});
      }).then(function(r){ if(!r.ok) throw new Error('no link: '+r.status); return r.text(); }).then(function(text){
        pieces(event)(text);
        log('linked'); linkedAt = Date.now();
        command('getNowPlaying');
        return listen();
      });
    }
    function event(number, name, data){
      session.last = number;
      if(name==='c') session.sid = data;
      else if(name==='S') session.gsession = data;
      else if(HEAR[name]) HEAR[name](data || {});
      if(options.trace) options.trace(name, data);
    }
    function listen(){
      return new Promise(function(_, lost){
        (function next(){
          var query = common();
          query.SID = session.sid; query.gsessionid = session.gsession; query.RID = 'rpc'; query.CI = '0'; query.AID = String(session.last); query.TYPE = 'xmlhttp';
          stream(API+'/bc/bind?'+form(query), pieces(event)).then(function(){ if(!stopped) next(); }).catch(lost);
        })();
      });
    }
    (function again(){
      if(stopped) return;
      connect().catch(function(e){
        clearTimeout(timer); video = null;               // muted stays as it is: if an ad was muted, the next playing() gives the sound back
        if(stopped) return;
        if(linkedAt && Date.now()-linkedAt > STEADY_MS) tries = 0;      // a link that is lost at once again and again must slow down
        linkedAt = 0;
        log(e.message);
        setTimeout(again, RETRY_MS[Math.min(tries++, RETRY_MS.length-1)]);
      });
    })();
    return {
      stop:function(){ stopped = true; clearTimeout(timer); if(current) current(); },
      play:function(videoId, fromSecond){ return command('setPlaylist', {videoId:videoId, currentTime:String(fromSecond || 0), currentIndex:'0'}); }
    };
  }

  // Hands over the answer piece by piece while it comes in. Ends when YouTube ends it, fails when nothing came for a while.
  function stream(url, take){
    if(!root.XMLHttpRequest) return streamInNode(url, take);
    return new Promise(function(yes, no){
      var x = new XMLHttpRequest(), read = 0, silence;
      function end(done, value){ clearTimeout(silence); x.onprogress = x.onload = x.onerror = null; current = null; x.abort(); done(value); }
      function wait(){ clearTimeout(silence); silence = setTimeout(function(){ end(no, new Error('YouTube went silent')); }, SILENT_MS); }
      function more(){
        wait();
        if(x.status!==200) return;
        var part = x.responseText.slice(read);
        read += part.length;
        try { take(part); } catch(e) { end(no, e); }
      }
      x.onprogress = more;
      x.onload = function(){ if(x.status!==200) return end(no, new Error('link lost: '+x.status)); more(); if(x.onload) end(yes); };
      x.onerror = function(){ end(no, new Error('link lost')); };
      current = function(){ end(yes); };
      x.open('GET', url); x.send(); wait();
    });
  }
  var current = null;                                    // ends the open stream at once
  function streamInNode(url, take){
    return fetch(url, {signal:AbortSignal.timeout(10*60*1000)}).then(function(r){
      if(!r.ok) throw new Error('link lost: '+r.status);
      var reader = r.body.getReader(), decoder = new TextDecoder();
      return (function more(){
        return reader.read().then(function(part){ if(part.done) return; take(decoder.decode(part.value, {stream:true})); return more(); });
      })();
    });
  }

  // The browser only offers its own SHA-256 to https pages, and the helper isn't one.
  function sha256(text){
    var bytes = unescape(encodeURIComponent(text)).split('').map(function(c){ return c.charCodeAt(0); }), bits = bytes.length*8, hash = [], k = [], words = [], i, j, n = 2;
    function rot(x, by){ return x>>>by | x<<(32-by); }
    function part(x){ return (x-Math.floor(x))*4294967296 | 0; }
    for(; k.length<64; n++){
      for(i=2; i*i<=n && n%i; i++);
      if(i*i>n){ if(k.length<8) hash.push(part(Math.sqrt(n))); k.push(part(Math.cbrt(n))); }
    }
    bytes.push(128); while(bytes.length%64!==56) bytes.push(0);
    for(i=0; i<bytes.length; i+=4) words.push(bytes[i]<<24 | bytes[i+1]<<16 | bytes[i+2]<<8 | bytes[i+3]);
    words.push(0, bits);
    for(j=0; j<words.length; j+=16){
      var w = words.slice(j, j+16), h = hash.slice();
      for(i=0; i<64; i++){
        if(i>15){ var a = w[i-15], b = w[i-2]; w[i] = w[i-16]+(rot(a,7)^rot(a,18)^a>>>3)+w[i-7]+(rot(b,17)^rot(b,19)^b>>>10) | 0; }
        var t1 = h[7]+(rot(h[4],6)^rot(h[4],11)^rot(h[4],25))+(h[4]&h[5]^~h[4]&h[6])+k[i]+w[i] | 0;
        var t2 = (rot(h[0],2)^rot(h[0],13)^rot(h[0],22))+(h[0]&h[1]^h[0]&h[2]^h[1]&h[2]) | 0;
        h = [t1+t2 | 0, h[0], h[1], h[2], h[3]+t1 | 0, h[4], h[5], h[6]];
      }
      hash = hash.map(function(x, n){ return x+h[n] | 0; });
    }
    return hash.map(function(x){ return ('0000000'+(x>>>0).toString(16)).slice(-8); }).join('');
  }
  root.AdSkipper = {link:link, start:start, pieces:pieces, sha256:sha256};
})(typeof window!=='undefined' ? window : globalThis);
