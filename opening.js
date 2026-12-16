// Opening an app: its tile answers at once, the rest dims and a line says what is opening. Back takes that look away.
// Normal TV is a way out of our home and Saif got stuck there once, so it takes a second OK.
window.Opening = (function(){
  'use strict';
  var LIMIT_MS = 12000, AGAIN_MS = 3000, NO_INTERNET = 'no internet';
  var HOTSTAR = 'https://livingroom.hotstar.com/?platform=coolita&customPlatform=true';   // a web app: the old home never loads
  var OPEN = {
    youtube:function(){ return TVKeys.open('Cobalt'); },
    hotstar:function(still){                              // without internet it would end on an error page that Back can't leave
      return Clock.online().then(function(yes){
        if(!still()) return;
        if(!yes) throw new Error(NO_INTERNET);
        busy.leaving = true; location.href = HOTSTAR;
      });
    },
    prime:function(){ return TVKeys.open('Amazon'); },      // Prime Video is built into the TV, like YouTube; its free part took over from MX Player
    normal:function(){                                    // the TV's own home: stop our helper first, or it would put us back
      return TVKeys.close('WebKitBrowser').catch(function(){}).then(function(){ return TVKeys.close('ChromeHtmlApp'); });
    }
  };
  var busy = null, askedAt = 0, changed = function(){};

  function confirmed(app){
    if(app!=='normal') return true;
    if(Date.now()-askedAt < AGAIN_MS){ askedAt = 0; return true; }
    askedAt = Date.now();
    Home.toast('Press OK again for the normal TV', AGAIN_MS);
    return false;
  }
  function disarm(){ if(askedAt){ askedAt = 0; Home.hideToast(); } }
  function end(){
    if(!busy) return;
    clearTimeout(busy.timer); busy.tile.classList.remove('chosen'); busy = null;
    document.body.classList.remove('opening');
    changed();
  }
  function open(tile){
    var app = tile.dataset.app, name = tile.dataset.name, label = Home.$('opening'), at = tile.getBoundingClientRect();
    var mine = busy = {app:app, tile:tile};
    function failed(why){
      if(busy!==mine) return;                             // Back was pressed, or it is long over
      end(); Home.toast(why && why.message===NO_INTERNET ? 'No internet right now' : name+" didn't open. Try again");
      Home.report({event:'open-failed', app:app, why:String(why)});
    }
    Home.hideToast();
    label.querySelector('b').textContent = 'Opening '+name;
    label.style.transform = 'translate3d('+Math.round(at.left+at.width/2)+'px,0,0) translateX(-50%)';
    tile.classList.add('chosen'); document.body.classList.add('opening');
    mine.timer = setTimeout(function(){ failed('nothing happened'); }, LIMIT_MS);
    OPEN[app](function(){ return busy===mine; }).catch(failed);
  }
  return {
    confirmed:confirmed, disarm:disarm, open:open, end:end,
    cancel: function(){ if(busy && busy.leaving) window.stop(); end(); },   // JioHotstar on its way: the only one that can still be called back
    busy: function(){ return !!busy; },
    onChange: function(f){ changed = f; }
  };
})();
