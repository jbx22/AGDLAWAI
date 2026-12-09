"use strict";
const read=document.getElementById("read"),copy=document.getElementById("copy"),clear=document.getElementById("clear"),excerpt=document.getElementById("excerpt"),confirmBox=document.getElementById("confirm"),status=document.getElementById("status");
function refresh(){copy.disabled=!confirmBox.checked||!excerpt.value.trim();}
function resetConsent(){confirmBox.checked=false;refresh();}
excerpt.addEventListener("input",resetConsent);confirmBox.addEventListener("change",refresh);
clear.addEventListener("click",()=>{excerpt.value="";resetConsent();status.textContent="تم المسح";});
copy.addEventListener("click",async()=>{if(copy.disabled)return;try{await navigator.clipboard.writeText(excerpt.value);status.textContent="تم النسخ؛ الصق النص في الموقع إذا رغبت.";}catch{excerpt.focus();excerpt.select();status.textContent="حدد النص وانسخه يدوياً.";}});
if(typeof Office!=="undefined")Office.onReady(info=>{if(info.host!==Office.HostType.Word){status.textContent="افتح الإضافة داخل Microsoft Word.";return;}read.disabled=false;read.addEventListener("click",()=>{Office.context.document.getSelectedDataAsync(Office.CoercionType.Text,result=>{resetConsent();if(result.status!==Office.AsyncResultStatus.Succeeded){status.textContent="تعذر قراءة التحديد";return;}const text=String(result.value??"");if(text.length>16000){excerpt.value="";status.textContent="حدد مقتطفاً أقصر من 16000 حرف.";return;}excerpt.value=text;status.textContent=text.trim()?"راجع النص قبل نسخه.":"لم يتم تحديد نص.";});});});
else status.textContent="تعذر تحميل Office.js. افتح الإضافة في Word.";
