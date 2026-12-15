/* v2.03 – administration controls; keep filters local to each view. */
window.Admin203=(()=>{
 const clean=t=>String(t||'').trim().toLowerCase();
 function memberMatches(m){
   const dep=$('department203')?.value,mode=$('status203')?.value;
   return (!dep||memberDepartmentName(m)===dep)&&(!mode||(mode==='active'?m.active!==false:m.active===false));
 }
 function departments(){
   const el=$('department203');if(!el)return;
   const val=el.value;
   const names=[...new Set(members.map(memberDepartmentName).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-Hant'));
   if(el.dataset.list===JSON.stringify(names))return;
   el.dataset.list=JSON.stringify(names);
   el.replaceChildren(new Option('全部部門',''),...names.map(n=>new Option(n,n)));
   if(names.includes(val))el.value=val;
 }
 function search(box,label,handler){
   const host=document.createElement('div');host.className='search200 find203';
   const input=document.createElement('input'),tag=document.createElement('span');
   tag.textContent=label;input.type='search';input.placeholder=' ';input.autocomplete='off';
   input.setAttribute('aria-label',label);input.oninput=handler;host.append(input,tag);
   box.before(host);return input;
 }
 function grants(){
   const box=$('formManagersTable');
   if(!box)return;
   const select=$('managerEmail');
   if(!box.dataset.ready){
     box.dataset.ready='true';
     const area=select.closest('.permissionForm');
     const filter=search(area,'搜尋可分享成員',()=>{
       const q=clean(filter.value);
       Array.from(select.options).forEach(opt=>opt.hidden=!!(opt.value&&!clean(opt.text+' '+opt.value).includes(q)));
       if(select.selectedOptions[0]?.hidden)select.value='';
     });
     filter.id='grantSearch203';
     const helper=document.createElement('div');helper.className='grant203';
     helper.innerHTML='<h3>已分享成員</h3><select id="grantRole203" aria-label="篩選已分享權限"><option value="">全部權限</option><option value="manager">問卷管理者</option><option value="viewer">結果檢視者</option><option value="off">已停用</option></select>';
     box.before(helper);$('grantRole203').onchange=renderFormManagers;
   }
   if(box.dataset.form!==activeFormId){
     box.dataset.form=activeFormId;$('grantRole203').value='';$('grantSearch203').value='';
   }
   $('grantSearch203').oninput();
 }
 function granted(m){
   const role=$('grantRole203')?.value;
   return !role||(role==='off'?m.enabled===false:m.role===role);
 }
 function mail(){
   const box=$('notificationRecipientsV194');if(!box)return;
   if(!box.dataset.enhanced){
     box.dataset.enhanced='1';
     const filter=search(box,'搜尋收件人或部門',()=>{
       const term=clean(filter.value);let count=0;
       for(const label of box.querySelectorAll('label')){
         label.hidden=!clean(label.textContent+' '+label.title).includes(term);
         if(!label.hidden)count++;
       }
       $('recipientInfo203').textContent=term?'符合 '+count+' 人，搜尋不會改變勾選。':'';
     });
     filter.id='recipientSearch203';
     box.before(Object.assign(document.createElement('small'),{id:'recipientInfo203'}));
     const dialog=box.closest('.notificationCenterV194');
     const tabs=document.createElement('div');tabs.className='previewTabs203';
     for(const [value,label] of [['edit','編輯信件'],['preview','信件預覽']]){
       const b=document.createElement('button');b.type='button';b.textContent=label;
       b.onclick=()=>{dialog.dataset.view=value;for(const btn of tabs.children)btn.setAttribute('aria-pressed',String(b===btn));dialog.scrollTop=0;dialog.querySelector('.notificationComposerV194').scrollTop=0};
       b.setAttribute('aria-pressed',String(value==='edit'));tabs.append(b);
     }
     dialog.querySelector('.modalHeader').after(tabs);
     dialog.querySelector('.modalHeader p')?.replaceChildren('選擇收件者並編輯內容，確認預覽後下載郵件草稿。');
   }
   $('recipientSearch203').oninput();
 }
 function rowLabels(){
   for(const grid of document.querySelectorAll('#admin .panel.active .dataTable table:not([data-captioned])')){
     const labels=Array.from(grid.querySelectorAll('thead th'),th=>th.textContent.trim());
     if(!labels.length)continue;
     grid.dataset.captioned='1';
     for(const row of grid.querySelectorAll('tbody tr')){
       if(row.cells.length!==labels.length)continue;
       Array.from(row.cells).forEach((cell,i)=>cell.dataset.caption=labels[i]);
     }
   }
 }
 function syncUiState(){
   const root=$('admin');if(!root)return;
   const active=root.querySelector('.panel.active');
   const id=active?.id||'';
   if(root.dataset.activePanel!==id)root.dataset.activePanel=id;
   const mode=id==='editorPanel'&&(typeof editMode!=='undefined'&&editMode==='new'?'new':'edit');
   if(mode){if(root.dataset.editorMode!==mode)root.dataset.editorMode=mode}
   else if(root.dataset.editorMode)delete root.dataset.editorMode;
   if(id==='editorPanel'&&!root.querySelector('.topNav .nav.active')){
     const formsNav=[...root.querySelectorAll('.topNav .nav')].find(n=>(n.getAttribute('onclick')||'').includes("'formsPanel'"));
     if(formsNav)formsNav.classList.add('active');
   }
   const memberActions=$('membersPanel')?.querySelector('.sectionHead>.buttonRow');
   if(memberActions&&!memberActions.dataset.compactReady){
     memberActions.dataset.compactReady='1';
     const secondary=[...memberActions.querySelectorAll(':scope>button.btn:not(.primary)')];
     if(secondary.length){
       const menu=document.createElement('details');menu.className='mobileActionsMenu206';
       menu.innerHTML='<summary class="btn">匯入／匯出</summary><div class="mobileActionsDrop206"></div>';
       const drop=menu.lastElementChild;
       secondary.forEach(btn=>{btn.addEventListener('click',()=>{menu.open=false});drop.append(btn)});
       memberActions.prepend(menu);
     }
   }
 }
 document.addEventListener('click',e=>{
   document.querySelectorAll('details.mobileActionsMenu206[open]').forEach(d=>{if(!d.contains(e.target))d.open=false});
 });
 let pending=false;
 const observer=new MutationObserver(()=>{
   if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;rowLabels();syncUiState()});
 });
 observer.observe($('admin'),{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
 syncUiState();

 return {departments,memberMatches,grants,granted,mail,rowLabels,syncUiState};
})();
