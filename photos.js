// The photo behind everything: three for each time of day, a different one each day; one chosen in the menu wins.
// Loaded in the head, so the very first frame already has the photo's colours (its tiny copy, stretched).
window.Photos = (function(){
  'use strict';
  var FADE_MS = 1500, DAY_MS = 24*60*60*1000;
  var current = '';

  function path(id){ return 'wallpapers/'+id+'.jpg?v='+PHOTO_VERSION; }
  function thumb(id){ return 'wallpapers/thumbs/'+id+'.jpg?v='+PHOTO_VERSION; }
  function auto(){                                        // by the hour and the date, no chance involved
    var d = Clock.now(), hour = Home.Q.get('hour') ? +Home.Q.get('hour') : d.getUTCHours()+d.getUTCMinutes()/60;
    var begun = WALLPAPERS.filter(function(w){ return w.from<=hour; });
    var from = (begun[begun.length-1] || WALLPAPERS[WALLPAPERS.length-1]).from;            // after midnight: still night
    var group = WALLPAPERS.filter(function(w){ return w.from===from; });
    return group[Math.floor(d.getTime()/DAY_MS) % group.length];                          // d is IST, so this turns over at midnight here
  }
  function pick(){
    var chosen = Home.saved('wallpaper');
    return WALLPAPERS.filter(function(w){ return w.id===chosen; })[0] || auto();
  }
  function paintTiny(w){ document.documentElement.style.backgroundImage = 'url(data:image/webp;base64,'+w.tiny+')'; }
  // One photo in memory, two only while they cross-fade.
  function show(){
    var w = pick(), image = new Image();
    if(w.id===current) return;
    current = w.id;
    image.onload = function(){
      if(w.id!==current) return;
      var box = Home.$('photos'), old = Home.all('.photo');
      old.slice(0,-1).forEach(function(p){ p.remove(); });      // picked again mid-fade: keep only the newest one under
      image.className = 'photo'; box.appendChild(image);
      Home.report({event:'photo', id:w.id, shownMs:Math.round(performance.now())});
      requestAnimationFrame(function(){ requestAnimationFrame(function(){ image.classList.add('on'); }); });
      setTimeout(function(){ old.forEach(function(p){ p.remove(); }); }, FADE_MS);
    };
    image.onerror = function(){                                                  // tried again on the next check
      if(w.id!==current) return;
      current = ''; Home.report({event:'photo', id:w.id, failed:true});
    };
    image.src = path(w.id);
  }
  paintTiny(pick());
  return {
    show:show, pick:pick, auto:auto, thumb:thumb,
    addresses: function(){ return WALLPAPERS.map(function(w){ return path(w.id); }).concat(WALLPAPERS.map(function(w){ return thumb(w.id); })); }
  };
})();
