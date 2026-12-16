// HDMI and AV without the old home: the TV draws the input's picture under the page, so our page switches the input and turns see-through.
// Calls and numbers as in the maker's own code: Source.setSource(5) is HDMI 1, (8) is "a page is showing".
// While an input shows, <html> has the class "input": launcher.css then hides everything of ours but the line with the input's name.
// Back, Home, any failure, the TV waking up and a reload all end on our home.
window.TVInputs = (function(){
  'use strict';
  var PAGE = 8, WANTED = /^(HDMI|AV)/i, SETTLE_MS = 400, NAME_MS = 2000, AGAIN_MS = 2000, TRIES = 3;
  var SAVED = 'inputShowing';                            // set while an input may be on screen, so a reload knows to switch back
  var state = 'home', turn = 0, nameTimer;               // state: home, switching or showing. turn: a newer show or leave wins

  function list(){                                       // [{value:5, name:'HDMI 1'}, ...]
    return TVSystem.call('Source', 'getSourceList').then(function(r){
      return (r && r.list || []).filter(function(s){ return s && WANTED.test(s.name); }).map(function(s){
        return {value:s.value, name:s.name.replace(/^(HDMI|AV)(\d)$/i, '$1 $2')};
      });
    });
  }
  function line(name){                                   // the input's name, for 2 s
    var el = Home.$('source');
    el.textContent = name; el.className = 'show';
    clearTimeout(nameTimer); nameTimer = setTimeout(function(){ el.className = ''; }, NAME_MS);
  }
  function wait(ms){ return new Promise(function(done){ setTimeout(done, ms); }); }
  function show(input){
    var mine = ++turn;
    state = 'switching';
    Home.save(SAVED, '1');                               // before the TV switches: a reload from here on goes back to our page
    line(input.name);                                    // on our page while the TV switches
    Home.report({event:'input', showing:input});
    return TVSystem.call('Source', 'setSource', input.value).then(function(){
      if(mine!==turn) return;                            // Back came first
      state = 'showing';
      document.documentElement.classList.add('input');
      line(input.name);                                  // again, now over the input's picture
    }, function(e){
      if(mine!==turn) return;
      Home.report({event:'input', failed:e.message});
      leave();
      Home.toast(input.name+" didn't open. Try again");
    });
  }
  function backToPage(tries, mine){
    return TVSystem.call('Source', 'setSource', PAGE).then(function(){
      if(mine===turn) Home.save(SAVED, '');
    }, function(e){
      Home.report({event:'input', back:false, failed:e.message});
      if(tries>1 && mine===turn) return wait(AGAIN_MS).then(function(){ return backToPage(tries-1, mine); });
    });
  }
  function leave(){                                      // our page first, so there is never a black moment
    if(state==='home') return Promise.resolve();
    var mine = ++turn;
    state = 'home';
    document.documentElement.classList.remove('input');
    clearTimeout(nameTimer); Home.$('source').className = '';
    return wait(SETTLE_MS).then(function(){ return mine===turn ? backToPage(TRIES, mine) : null; });
  }
  if(Home.saved(SAVED)) backToPage(TRIES, turn);         // reloaded while an input was showing: the TV may still show it
  return {list:list, show:show, leave:leave, isOpen:function(){ return state!=='home'; }};
})();
