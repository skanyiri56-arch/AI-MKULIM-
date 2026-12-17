const lessons = [
  {icon:"🌽",tag:{en:"Crop farming",sw:"Kilimo cha mazao"},title:{en:"Growing healthy maize",sw:"Kulima mahindi yenye afya"},body:{en:"Choose suitable certified seed, prepare a well-drained field, plant at the recommended spacing for your variety, and keep the field free from weeds while seedlings establish.",sw:"Chagua mbegu bora zilizoidhinishwa, andaa shamba lisilotuamisha maji, panda kwa nafasi inayofaa aina ya mbegu, na palilia wakati miche inapoanza kukua."}},
  {icon:"💧",tag:{en:"Water and soil",sw:"Maji na udongo"},title:{en:"Protecting soil moisture",sw:"Kuhifadhi unyevu wa udongo"},body:{en:"Use organic mulch such as clean dry grass around plants, leaving a little space around stems. Check soil moisture before watering and avoid waterlogging.",sw:"Tumia matandazo ya nyasi kavu safi kuzunguka mimea, lakini acha nafasi karibu na shina. Kagua unyevu wa udongo kabla ya kumwagilia na epuka maji kutuama."}},
  {icon:"🪱",tag:{en:"Soil health",sw:"Afya ya udongo"},title:{en:"Making compost",sw:"Kutengeneza mboji"},body:{en:"Mix plant residues with dry leaves and animal manure in a managed compost heap. Keep it slightly moist, turn it from time to time, and use it when it is dark and crumbly.",sw:"Changanya mabaki ya mimea na majani makavu pamoja na samadi kwenye rundo la mboji. Liweke na unyevu kiasi, geuza mara kwa mara, kisha tumia mboji ikiwa imeiva na kuwa laini."}}
];
let language = "en";
const lessonList = document.getElementById("lessonList");
function renderLessons(filter=""){
  const q=filter.toLocaleLowerCase();
  const shown=lessons.filter(x=>(x.title[language]+" "+x.body[language]+" "+x.tag[language]).toLocaleLowerCase().includes(q));
  lessonList.innerHTML=shown.length?shown.map(x=>`<article class="lesson-card"><div class="lesson-icon">${x.icon}</div><span class="lesson-tag">${x.tag[language]}</span><h3>${x.title[language]}</h3><p>${x.body[language]}</p></article>`).join(""):`<p>${language==="en"?"No lessons match your search yet.":"Hakuna somo linalolingana na utafutaji wako."}</p>`;
}
function applyLanguage(){
  document.documentElement.lang=language;
  document.querySelectorAll("[data-en]").forEach(el=>el.textContent=el.dataset[language]);
  document.querySelectorAll("[data-placeholder-en]").forEach(el=>el.placeholder=el.dataset["placeholder"+(language==="en"?"En":"Sw")]);
  document.getElementById("languageToggle").textContent=language==="en"?"Kiswahili":"English";
  renderLessons(document.getElementById("lessonSearch").value);
  document.getElementById("answer").textContent="";
}
document.getElementById("languageToggle").addEventListener("click",()=>{language=language==="en"?"sw":"en";applyLanguage();});
document.getElementById("lessonSearch").addEventListener("input",e=>renderLessons(e.target.value));
document.getElementById("questionForm").addEventListener("submit",async e=>{
  e.preventDefault();
  const question=document.getElementById("farmerQuestion").value.toLowerCase();
  const answerNode=document.getElementById("answer");
  answerNode.textContent=language==="en"?"Checking the AI farming assistant…":"Inatafuta jibu la AI…";
  try {
    const response=await fetch("/api/ask",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({question:document.getElementById("farmerQuestion").value,language})});
    if(response.ok){const data=await response.json();answerNode.textContent=data.answer;return;}
  } catch(error) { /* Local learning tips remain available if the server is not running. */ }
  let answer;
  if(/maize|mahindi/.test(question)) answer=language==="en"?"Learning tip: start with quality seed suited to your area, prepare a well-drained field, follow the seed supplier's spacing guidance, and monitor weeds and crop health. For local pest or disease problems, ask a county agricultural extension officer to identify the cause.":"Ushauri: anza na mbegu bora zinazofaa eneo lako, andaa shamba lisilotuamisha maji, fuata nafasi ya upandaji iliyoelekezwa, na kagua magugu na afya ya mimea. Kwa wadudu au magonjwa, pata msaada wa afisa ugani wa kilimo wa kaunti.";
  else if(/water|irrigat|maji|kumwag/.test(question)) answer=language==="en"?"Learning tip: check moisture in the soil near the root zone before watering. Water slowly and avoid leaving the field waterlogged. Mulch can help reduce moisture loss.":"Ushauri: kagua unyevu wa udongo karibu na mizizi kabla ya kumwagilia. Mwagilia taratibu na epuka maji kutuama. Matandazo yanaweza kusaidia kuhifadhi unyevu.";
  else if(/soil|compost|udongo|mboji/.test(question)) answer=language==="en"?"Learning tip: improve soil with mature compost, protect the soil surface with mulch, and avoid disturbing the soil more than necessary.":"Ushauri: boresha udongo kwa mboji iliyoiva, funika uso wa udongo kwa matandazo, na epuka kuusumbua udongo bila sababu.";
  else answer=language==="en"?"Thanks for your question. This starter helper currently has guidance on maize, watering and soil health. The live AI farming assistant is not connected yet; for advice about a local crop problem, contact your county agricultural extension officer.":"Asante kwa swali lako. Msaidizi huyu wa mwanzo ana ushauri kuhusu mahindi, umwagiliaji na afya ya udongo. AI ya moja kwa moja bado haijaunganishwa; kwa tatizo la zao katika eneo lako, wasiliana na afisa ugani wa kilimo wa kaunti.";
  answerNode.textContent=answer;
});
const voiceText=document.getElementById("voiceText");
const voiceStatus=document.getElementById("voiceStatus");
document.getElementById("speakButton").addEventListener("click",()=>{
  if(!("speechSynthesis" in window)){voiceStatus.textContent=language==="en"?"Voice playback is not supported by this browser.":"Kivinjari hiki hakiwezi kusoma maandishi kwa sauti.";return;}
  window.speechSynthesis.cancel();
  const utterance=new SpeechSynthesisUtterance(voiceText.value);
  utterance.lang=language==="en"?"en-KE":"sw-KE";
  utterance.rate=0.92;
  utterance.onstart=()=>voiceStatus.textContent=language==="en"?"Playing using a voice available on this phone.":"Inasoma kwa kutumia sauti iliyopo kwenye simu hii.";
  utterance.onerror=()=>voiceStatus.textContent=language==="en"?"This phone may not have the selected language voice installed.":"Huenda simu hii haina sauti ya lugha iliyochaguliwa.";
  window.speechSynthesis.speak(utterance);
});
document.getElementById("stopVoiceButton").addEventListener("click",()=>{if("speechSynthesis" in window)window.speechSynthesis.cancel();voiceStatus.textContent=language==="en"?"Voice stopped.":"Sauti imesimamishwa.";});
renderLessons();

// Register the offline app shell so Android users can install AI Mkulima.
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/service-worker.js").catch(error => {
      console.warn("AI Mkulima offline support could not be registered:", error);
    });
  });
}
