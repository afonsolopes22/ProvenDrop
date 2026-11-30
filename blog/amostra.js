/* Free sample form at the end of blog articles (blog/_amostra.html), 2026-11-30.
   Same behaviour as the home page form (index.html): the e-mail and the campaign tags go to the Edge Function
   pedir-amostra, which saves them (guardar_lead) and e-mails the sample at once; if the function is not reachable the
   e-mail is saved through guardar_lead and the sample goes by hand within 24 hours. The Meta Lead event is sent only
   after the e-mail was saved, and only once per browser (pixel.js).
   Where the lead came from: the campaign tags of the visit (utm_*, kept for the visit like on the home page); without
   them, utm_source "blog" and utm_campaign = the article slug, so leads.utm_* shows which article brought it. */
(function(){
  var C=window.PROVENDROP_CONFIG||{}, url=String(C.SUPABASE_URL||"").trim(), key=String(C.SUPABASE_ANON_KEY||"").trim();
  var eu=document.currentScript, artigo=(eu&&eu.getAttribute("data-artigo"))||location.pathname.replace(/^\/blog\/|\/$/g,"");
  var CAMPOS=["utm_source","utm_medium","utm_campaign","utm_content","utm_term"], utm={};
  try{ utm=JSON.parse(sessionStorage.getItem("pd_utm")||"{}")||{}; }catch(e){ utm={}; }
  var q=new URLSearchParams(location.search), novos={}, tem=false;
  CAMPOS.forEach(function(k){ var v=(q.get(k)||"").trim(); if(v){ novos[k]=v.slice(0,150); tem=true; } });
  if(tem){ utm=novos; try{ sessionStorage.setItem("pd_utm",JSON.stringify(utm)); }catch(e){} }
  if(!utm.utm_source){ utm={utm_source:"blog",utm_medium:"article",utm_campaign:String(artigo).slice(0,150)}; }
  var EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  document.querySelectorAll(".art-sample .leadf").forEach(function(f){
    var inp=f.querySelector(".leadf-in"), btn=f.querySelector(".leadf-btn"), msg=f.querySelector(".leadf-msg"), hp=f.querySelector(".leadf-hp");
    var diz=function(t,erro){ msg.textContent=t; msg.classList.toggle("is-err",!!erro); };
    f.addEventListener("submit",function(e){
      e.preventDefault();
      var email=inp.value.trim().toLowerCase();
      if(!EMAIL.test(email)){ diz("Enter a valid e-mail address.",true); inp.focus(); return; }
      if(hp.value){ diz("Thanks! Check your inbox."); return; }          /* bots fill the hidden field: nothing is saved */
      if(!url){ diz("This form is not available right now. Please try again later.",true); return; }
      btn.disabled=true; diz("Sending…");
      var corpo={email:email,formulario:"blog"};
      CAMPOS.forEach(function(k){ corpo[k]=utm[k]||null; });
      var soGuardar=function(){
        var p={p_email:email,p_formulario:null}; CAMPOS.forEach(function(k){ p["p_"+k]=corpo[k]; });
        return fetch(url+"/rest/v1/rpc/guardar_lead",{method:"POST",headers:{"Content-Type":"application/json",apikey:key,Authorization:"Bearer "+key},body:JSON.stringify(p)})
          .then(function(r){ return r.ok?r.json():false; }).then(function(ok){ return ok===true?{ok:true,enviado:"depois"}:{ok:false}; });
      };
      fetch(url+"/functions/v1/pedir-amostra",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(corpo)})
        .then(function(r){
          if(r.status===400) return {ok:false};
          return r.json().then(function(j){ return j&&j.ok===true?j:soGuardar(); }, soGuardar);
        }, soGuardar)
        .then(function(res){
          if(!res||res.ok!==true){ btn.disabled=false; diz("We couldn’t save your e-mail. Please check it and try again.",true); return; }
          f.classList.add("is-done"); inp.disabled=true;
          diz(res.enviado==="agora" ? "Done! Your sample collection is on its way to "+email+". If you don’t see it in a few minutes, check the spam folder."
            : res.enviado==="antes" ? "We already sent the sample collection to "+email+". Check the spam folder if you can’t find it."
            : "Thanks! We’ll e-mail your sample collection to "+email+" within 24 hours. Check the spam folder too.");
          window.pdPixel&&window.pdPixel.lead();
          window.pdTrack&&window.pdTrack("amostra_pedida",{formulario:"blog",artigo:artigo});
        })
        .catch(function(){ btn.disabled=false; diz("We couldn’t save your e-mail right now. Please try again in a minute.",true); });
    });
  });
})();
