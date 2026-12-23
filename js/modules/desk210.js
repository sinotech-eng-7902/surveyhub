window.Desk210=(()=>{
 const defaults={bell:true,days:30,home:'off',published:[],right:false,source:false,tools:false};
 let config={...defaults},mode='',owner='',pending=null,loaded=false,version=0,readError='';
 function reset(){
   owner=mode='';version++;loaded=false;pending=null;config={...defaults};readError='';
   const label=$('role210');if(label){for(const attr of ['id','role','tabindex','title'])label.removeAttribute(attr);label.onclick=label.onkeydown=null}$('roleBox210')?.remove();
   $('settings210').replaceChildren();$('protect210').replaceChildren();
   window.AdminTier1V206?.clear();
 }
 function eligible(id,role=mode){
   const f=forms.find(t=>t.id===id&&!t.deleted),assignment=assignmentFor(id);
   if(!f)return false;
   return role==='viewer'?assignment?.role==='viewer':isCreatedByCurrentUser(f)||assignment?.role==='manager';
 }
 async function load(){
   if(loaded)return true;
   if(pending)return pending;
   const token=version;
   readError='';
   pending=(async()=>{
    try{
      const snap=await doc('universalSettings','display').get();
      if(version!==token)return false;
      const data=snap.exists?snap.data():{};config={...defaults,...Object.fromEntries(Object.keys(defaults).filter(k=>k in data).map(k=>[k,data[k]]))};
      loaded=true;return true;
    }catch(error){
      if(version===token)readError=String(error?.code||'').split('/').pop();
      return false;
    }
   })();
   const ok=await pending;if(token===version)pending=null;return ok;
 }
 function sync(){
   const f=activeForm(),manage=!!f&&canManageForm(f.id);
   $('edit210').hidden=!manage;
   $('resultsGroup210').hidden=!f;
   $('mail210').hidden=!manage||!formUsesMemberDatabaseV141(f);
   $('settingsNav210').hidden=$('protectNav210').hidden=!isSystemAdmin;
   $('admin').dataset.viewer=String(mode==='viewer');
   if(!currentUser||!isAdmin)return;
   if(isSystemAdmin)owner=currentUser.uid;
   const allowed=owner&&owner===currentUser.uid;
   if(!f&&mode==='viewer')$('dashboardCurrent').textContent='目前沒有指派給您的檢視問卷。';
   if(!f&&mode!=='viewer')$('dashboardCurrent')?.querySelector('button')?.remove();
   const role=isSystemAdmin?'系統管理員':mode==='viewer'?'問卷檢視者':mode==='manager'||manage?'問卷管理員':f?'問卷檢視者':'後台帳號';
   const account=findMemberByGoogleEmail(currentUser.email);
   if(account&&memberDisplayName(account)){
     const dep=memberDepartmentName(account),name=memberDisplayName(account);
     $('adminUserName').textContent=dep&&!name.includes(dep)?dep+' '+name:name;
   }else if($('adminUserName').textContent==='公司通用問卷調查系統')$('adminUserName').textContent=currentUser.displayName||currentUser.email||'後台帳號';
   $('adminUser').textContent=role;
   const labels=$('adminUser').closest('.topUserLabels');
   if(labels&&allowed&&!$('role210')){
     labels.id='role210';labels.setAttribute('role','button');labels.tabIndex=0;
     labels.title='切換檢視身分';labels.onclick=choose;
     labels.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();choose()}};
   }
   if(!loaded)load().then(ok=>{if(ok)window.AdminTier1V206?.refreshAll()});
 }
 function choose(){
   if(!owner||owner!==currentUser?.uid)return;
   $('roleBox210')?.remove();
   const box=document.createElement('dialog');box.id='roleBox210';
   box.innerHTML='<header><h2>切換檢視身分</h2><button class="btn" aria-label="關閉">×</button></header><p>依目前帳號的問卷權限切換，操作會實際儲存。</p>';
   box.querySelector('button').onclick=()=>box.close();
   for(const [key,title,desc] of [['','系統管理員','管理全部問卷及系統設定'],['manager','問卷管理員','建立問卷，管理自己建立或受指派的問卷'],['viewer','問卷檢視者','僅查看受指派的問卷與結果']]){
     const items=forms.filter(f=>!f.deleted&&(!key||eligible(f.id,key)));
     const btn=document.createElement('button');btn.className='choice210';btn.dataset.role=key;
     btn.setAttribute('aria-pressed',String(mode===key));
     btn.innerHTML='<b>'+title+'</b><span>'+items.length+' 份</span><small>'+desc+'</small>';
     btn.onclick=async()=>{
       box.close();if(key===mode)return;
       if($('editorPanel').classList.contains('active')&&formDirty&&!await confirmDiscardFormChangesV145())return;
       if(!owner||owner!==currentUser?.uid)return;
       formDirty=false;stopResponseListenerV179();responseLoadRequestV178++;formSelectionRequestV178++;
       window.AdminTier1V206.clear();Review201.reset();
       isSystemAdmin=!key;mode=key;activeFormSection=key==='viewer'?'shared':'mine';
       activeFormId=items.find(f=>f.id===activeFormId)?.id||items[0]?.id||'';
       responses=[];formManagers=[];resetProgressViewV178();
       $('settings210').replaceChildren();$('protect210').replaceChildren();
       if(key==='manager'&&items.length&&!items.some(isCreatedByCurrentUser))activeFormSection='shared';
       history.replaceState(null,'','#manage'+(activeFormId?'/'+encodeURIComponent(activeFormId):''));
       await showPanel('dashboardPanel');renderAdmin();renderResults();
       if(activeFormId){await loadResponses();startResponseListenerV179(activeFormId);renderAdmin()}
     };
     box.append(btn);
   }
   document.body.append(box);box.onclose=()=>box.remove();box.showModal();
 }
 async function settings(id){
   if(!isSystemAdmin)return;
   const area=$(id),protect=id==='protect210';area.textContent='讀取中…';
   loaded=false;const ok=await load();if(!isSystemAdmin)return;
   if(!ok){
     const message=readError==='permission-denied'
       ? 'Firestore 拒絕讀取設定。請確認已在 Firebase 發布「通用問卷功能設定」規則。'
       : readError==='unauthenticated'
       ? '登入狀態已失效，請重新登入後再試。'
       : '無法讀取設定，請確認網路連線後重試。';
     area.innerHTML='<div class="card config210"><p role="alert">'+message+'</p><footer><button type="button" class="btn">重試</button></footer></div>';
     area.querySelector('button').onclick=()=>settings(id);
     return;
   }
   const toggle=(key,title,desc)=>'<label class="setting210"><span><b>'+title+'</b><small>'+desc+'</small></span><input type="checkbox" name="'+key+'" '+(config[key]?'checked':'')+'></label>';
   const select=(key,title,opts)=>'<label class="setting210">'+title+'<select name="'+key+'">'+opts.map(([k,t])=>'<option '+(config[key]===k?'selected':'')+' value="'+k+'">'+t+'</option>').join('')+'</select></label>';
   const candidates=forms.filter(f=>!f.deleted);
   area.innerHTML='<form class="card config210">'+(protect?
    '<h2>前台操作限制</h2><p>僅作用於填寫頁面，無法防止截圖或保證資料保密。預設全部關閉。</p>'+toggle('right','停用右鍵選單','保留輸入欄位的複製貼上')+toggle('source','停用檢視原始碼快捷鍵','Ctrl 或 ⌘ + U')+toggle('tools','停用開發人員工具快捷鍵','F12、Ctrl + Shift + I / J / C'):
    '<h2>填寫通知</h2>'+toggle('bell','鈴鐺通知','建立者與問卷管理員只收到可管理的問卷通知')+select('days','通知顯示期間',[7,14,30].map(n=>[n,'最近 '+n+' 天']))+
    '<h2>登入首頁公告</h2><p>僅公開勾選且開放填寫中的問卷名稱、期限與連結。請勿勾選不宜公開的問卷。</p>'+select('home','顯示方式',[['off','暫停公告'],['cards','卡片式'],['list','清單式']])+
    '<div class="public210">'+(candidates.map((f,i)=>'<label><input type="checkbox" name="pub" value="'+i+'" '+(config.published.includes(f.id)?'checked':'')+'>'+esc(f.title)+' · '+esc(stateLabel(effectiveState(f)))+'</label>').join('')||'尚無問卷')+'</div>')+
    '<footer><button class="btn primary">儲存設定</button></footer></form>';
   const form=area.querySelector('form');
   form.onsubmit=async ev=>{
     ev.preventDefault();if(!isSystemAdmin)return;
     const data=new FormData(form),btn=form.querySelector('button');
     const patch=protect?{right:data.has('right'),source:data.has('source'),tools:data.has('tools')}:{bell:data.has('bell'),days:+data.get('days'),home:data.get('home'),published:data.getAll('pub').map(i=>candidates[i].id)};
     if(patch.published?.length>100)return notify('公告最多可選 100 份問卷');
     btn.disabled=true;
     try{
       const ref=doc('universalSettings','display');
       const saved=await db.runTransaction(async tx=>{
         const snap=await tx.get(ref),next={...defaults,...(snap.exists?snap.data():{}),...patch};tx.set(ref,next);return next;
       });
       config=saved;AdminTier1V206.refreshAll();toast('設定已儲存','success');
       await Review201.record(protect?'前台防護':'功能設定',protect?'更新前台操作限制':'公告 '+saved.published.length+' 份、鈴鐺'+(saved.bell?'開啟':'關閉'));
     }catch{notify('未能儲存，請確認系統管理權限及連線。','error')}finally{btn.disabled=false}
   };
 }
 async function home(){
   if(!await load()||config.home==='off'||formRouteId())return;
   const visual=document.querySelector('.homeLoginVisualV176');
   const list=forms.filter(f=>!f.deleted&&config.published.includes(f.id)&&effectiveState(f)==='open');
   if(!visual||!list.length)return;
   const section=document.createElement('section');section.className='ann210 '+config.home;
   section.innerHTML='<h2>開放填寫中的問卷</h2>'+list.map(f=>'<a href="#form/'+encodeURIComponent(f.id)+'"><b>'+esc(f.title)+'</b><small>'+(f.deadline?'截止 '+esc(formatDeadline(f.deadline)):'未設定期限')+'</small><span>前往填寫 →</span></a>').join('');
   visual.replaceWith(section);
 }
 function guard(ev){
   if(!formRouteId()||$('admin').style.display==='block'||ev.target.closest?.('input,textarea,[contenteditable=true]'))return;
   const key=ev.key?.toLowerCase(),ctrl=ev.ctrlKey||ev.metaKey;
   if((config.right&&ev.type==='contextmenu')||(config.source&&ctrl&&key==='u')||(config.tools&&(key==='f12'||ctrl&&(ev.shiftKey||ev.altKey)&&['i','j','c'].includes(key))))ev.preventDefault();
 }
 for(const name of ['contextmenu','keydown'])document.addEventListener(name,guard);
 async function exportMenu(){
   await showPanel('resultsPanel');
   if(!$('resultsPanel').classList.contains('active'))return;
   const menu=$('resultExportMenuV169');menu.open=true;menu.querySelector('summary').focus();
 }
 return {reset,sync,home,settings,eligible,exportMenu,mode:()=>mode,load,config:()=>config};
})();
