// The menus under the three round buttons. A row: {text, note, image, run}, or {text, note, opens} for a list inside a menu.
// Long lists move under a window of six rows (by transform), with the highlighted row kept in view.
// "TV inputs" in the TV menu is such a list: HDMI and AV from TVInputs.list(), read each time the TV menu opens.
window.Panels = (function(){
  'use strict';
  var ROW_PX = 52, IN_VIEW = 6, CLOSE_MS = 130;
  var closing, rows = [], does = {};                               // does: actions that belong to the home itself
  var current = '', PARENT = {inputs:'tv'}, TITLE = {inputs:'TV inputs'};               // the list on screen, and where Back goes from a list inside a menu
  var inputs = null, looking = false;                     // inputs: null until the TV first answers, [] if it couldn't

  function choose(id){
    if(!Home.save('wallpaper', id)) Home.toast("Couldn't save that choice");
    Photos.show();
  }
  function wallpaperRows(){
    var chosen = Home.saved('wallpaper');
    function row(id, name, note, image){
      return {text:name, note:chosen===id ? 'On' : note, image:Photos.thumb(image), id:id, run:function(){ choose(id); }};
    }
    return [row('', 'Follow the day', '', Photos.auto().id)].concat(WALLPAPERS.map(function(w){ return row(w.id, w.name, w.time, w.id); }));
  }
  function wifiRows(){
    var net = null;
    try { net = JSON.parse(window.qjyBrowser.deviceInfo).netInfo; } catch(e) { /* not on the TV */ }
    if(!net) return [{text:'Wi-Fi', note:'No details'}];
    if(!net.connected) return [{text:'Wi-Fi', note:'Not connected'}];
    return [{text:net.name || 'Connected', note:net.type==='wireless' ? 'Signal '+net.strength+'%' : 'Cable'}, {text:'TV address', note:net.ip}];
  }
  function lookForInputs(){
    if(looking) return;
    looking = true;
    TVInputs.list().then(function(found){ inputs = found; }, function(e){
      inputs = []; Home.report({event:'inputs', failed:e && e.message});
    }).then(function(){
      looking = false;
      if(current==='inputs' && !Home.$('panel').hidden){ fill('inputs'); does.refilled(); }
    });
  }
  function inputRows(){
    if(!inputs) return [{text:'Looking for inputs', note:'…'}];
    if(!inputs.length) return [{text:'No inputs found'}];
    return inputs.map(function(i){ return {text:i.name, run:function(){ does.showInput(i); }}; });
  }
  function tvRows(){
    var sounds = Home.saved('sounds')!=='off';
    lookForInputs();
    return [{text:'TV inputs', note:'HDMI, AV', opens:'inputs'},
            {text:'Go to normal TV', note:'Settings, channels', run:function(){ does.normalTV(); }},
            {text:'Button sounds', note:sounds ? 'On' : 'Off', run:function(){ Home.save('sounds', sounds ? 'off' : ''); }},
            {text:'Reload this screen', run:function(){ location.reload(); }}];
  }
  var MENUS = {wallpaper:wallpaperRows, wifi:wifiRows, tv:tvRows, inputs:inputRows};

  function make(tag, cls, text){
    var el = document.createElement(tag);
    el.className = cls; if(text) el.textContent = text;
    return el;
  }
  function fill(name){
    current = name; rows = MENUS[name]();
    var view = make('div', 'view'), list = make('div', 'list');
    view.style.height = Math.min(IN_VIEW, rows.length)*ROW_PX+'px';
    rows.forEach(function(r){
      var el = make('div', 'row');
      if(r.image){ var img = make('img', ''); img.src = r.image; img.alt = ''; el.appendChild(img); }
      el.appendChild(make('span', '', r.text));
      el.appendChild(make('small', r.note==='On' ? 'chosen' : '', r.note));
      list.appendChild(el);
    });
    list.appendChild(make('i', 'hl'));                    // last, so the rows keep their numbers
    view.appendChild(list);
    if(rows.length>IN_VIEW) view.appendChild(make('i', 'bar'));
    if(TITLE[name]) Home.$('panel').replaceChildren(make('div', 'title', TITLE[name]), view);   // a list inside a menu says where you are
    else Home.$('panel').replaceChildren(view);
  }
  function show(at){
    var list = Home.$('panel').querySelector('.list'), bar = Home.$('panel').querySelector('.bar');
    if(!list) return;
    [].forEach.call(list.children, function(el, i){ el.classList.toggle('on', i===at); });
    list.querySelector('.hl').style.transform = 'translate3d(0,'+at*ROW_PX+'px,0)';
    var first = Math.max(0, Math.min(rows.length-IN_VIEW, at-2));
    list.style.transform = 'translate3d(0,'+(-first*ROW_PX)+'px,0)';
    if(bar){
      bar.style.height = IN_VIEW*IN_VIEW*ROW_PX/rows.length+'px';
      bar.style.transform = 'translate3d(0,'+first*IN_VIEW*ROW_PX/rows.length+'px,0)';
    }
  }
  return {
    set: function(actions){ does = actions; },
    fill: fill, show: show,
    open: function(name){
      var panel = Home.$('panel');
      clearTimeout(closing); panel.classList.remove('closing');
      panel.dataset.from = name; fill(name); panel.hidden = false;
    },
    close: function(){
      var panel = Home.$('panel');
      if(panel.hidden) return;
      panel.classList.add('closing'); clearTimeout(closing);
      closing = setTimeout(function(){ panel.hidden = true; panel.classList.remove('closing'); }, CLOSE_MS);
    },
    refill: function(){ fill(current); },               // the notes may have changed
    current: function(){ return current; },
    count: function(){ return rows.length; },
    up: function(){                                       // Back in a list inside a menu: to the menu, on the row that opened it. -1: no such list
      var from = current, at = -1;
      if(!PARENT[from]) return -1;
      fill(PARENT[from]);
      rows.forEach(function(r, i){ if(r.opens===from) at = i; });
      return Math.max(0, at);
    },
    startRow: function(){                                 // the wallpaper menu opens on what is chosen
      var chosen = Home.saved('wallpaper'), at = 0;
      rows.forEach(function(r, i){ if(r.id===chosen) at = i; });
      return at;
    },
    run: function(at){
      var r = rows[at];
      if(r && r.opens){ fill(r.opens); if(r.opens==='inputs') lookForInputs(); }
      else if(r && r.run) r.run();
    }
  };
})();
