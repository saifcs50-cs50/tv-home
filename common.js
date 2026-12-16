// Small things every part of the home needs. Loaded first.
window.Home = (function(){
  'use strict';
  var Q = new URLSearchParams(location.search);
  var ON_MAC = location.port==='8765';                    // served by server.py for testing: it keeps the logs
  var TOAST_MS = 3500, toastTimer;
  function $(id){ return document.getElementById(id); }
  function saved(name){ try { return localStorage.getItem(name) || ''; } catch(e) { return ''; } }
  function save(name, value){ try { localStorage.setItem(name, value); return true; } catch(e) { return false; } }
  function report(data){
    if(!ON_MAC || !Q.get('keys')) return;
    fetch('/log', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)}).catch(function(){});
  }
  function toast(message, ms){
    $('toast').textContent = message; $('toast').className = 'show';
    clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, ms || TOAST_MS);
  }
  function hideToast(){ $('toast').className = ''; }
  return {
    Q:Q, $:$, saved:saved, save:save, report:report, toast:toast, hideToast:hideToast,
    all: function(selector){ return [].slice.call(document.querySelectorAll(selector)); }
  };
})();
