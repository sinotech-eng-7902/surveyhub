/* v2.00 - shared interaction and progress views. */
window.SurveyExperience=(()=>{
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const text=v=>String(v??'');
  const animation=new WeakMap();
  function count(el){
    const value=el.textContent;
    const old=animation.get(el);
    if(old)cancelAnimationFrame(old.frame);
    if(!/^\d+%?$/.test(value)||reduced.matches||!el.getClientRects().length||old?.key===activeFormId+':'+value)return;
    const start=performance.now(),state={key:activeFormId+':'+value};
    animation.set(el,state);
    const draw=now=>{
      const p=Math.min(1,Math.max(0,(now-start)/1050));
      el.textContent=Math.round(parseInt(value)*(1-(1-p)**3))+(value.endsWith('%')?'%':'');
      if(p<1)state.frame=requestAnimationFrame(draw);
    };
    state.frame=requestAnimationFrame(draw);
  }
  function dashboard(f,progress){
    const box=$('progress200'); if(!box)return;
    box.hidden=!f;
    if(!f){box.replaceChildren();return}
    document.querySelectorAll('#dashboardPanel .metric>b').forEach(count);
    const groups=new Map();
    if(progress){
      const filled=new Set(progress.filled.map(m=>m.id));
      for(const member of progress.expected){
        const name=memberDepartmentName(member)||'其他';
        const g=groups.get(name)||[0,0];
        g[1]++;if(filled.has(member.id))g[0]++;
        groups.set(name,g);
      }
    }else{
      for(let i=6;i>=0;i--){
        const date=new Date();date.setDate(date.getDate()-i);
        groups.set(date.toDateString(),[0,1]);
      }
      for(const r of responses){
        const day=new Date(r.submittedAt?.toMillis?.()??r.submittedAt?.seconds*1000).toDateString();
        if(groups.has(day))groups.get(day)[0]++;
      }
      const max=Math.max(1,...Array.from(groups.values(),v=>v[0]));
      groups.forEach(g=>g[1]=max);
    }
    const rows=Array.from(groups,([key,[n,total]])=>{
      const pct=Math.round(n*100/total),d=new Date(key);
      const name=progress?key:(d.getMonth()+1)+'/'+d.getDate();
      return '<div class="dept200"><span>'+esc(name)+'</span><div><i style="width:'+pct+'%"></i></div><b>'+(progress?n+' / '+total+'　'+pct+'%':n+' 份')+'</b></div>';
    }).join('');
    box.innerHTML='<h2>'+(progress?'各部門填寫進度':'近七天填寫趨勢')+'</h2><div class="bars200">'+(rows||'目前沒有應填人員')+'</div>';
    if(progress){
      const button=document.createElement('button');
      button.className='btn primary';button.textContent='填寫追蹤';
      button.onclick=()=>showPanel('progressPanel');box.append(button);
    }
    Roster202.dashboard(f,progress,groups);
    if(f.deadline&&effectiveState(f)==='open'){
      const minutes=Math.ceil((formClock201(f.deadline)-Date.now())/60000);
      if(minutes>0)$('dashCurrentNote').textContent='距截止還有 '+(minutes>=1440?Math.floor(minutes/1440)+' 天 ':'')+Math.floor(minutes%1440/60)+' 小時 '+minutes%60+' 分鐘';
    }
  }
  function writable(){
    if(canManageForm(activeFormId)&&effectiveState(activeForm())==='open')return true;
    notify('僅限具管理權限者於問卷開放期間調整填寫內容。','warn');return false;
  }
  async function verifyWrite(id,memberId){
    if(!id||id!==activeFormId||!writable())return false;
    const saved=await doc('universalForms',id).get({source:'server'});
    if(!saved.exists||effectiveState(saved.data())!=='open'||activeFormId!==id){
      notify('已停止收件或問卷已切換，未儲存變更。','warn');return false;
    }
    if(memberId&&!memberAllowedForFormV140(saved.data(),Roster202.people(activeForm()).find(m=>m.id===memberId))){
      notify('填寫名單已變更，請重新整理。','warn');return false;
    }
    return writable();
  }
  async function syncMembers(button){
    const f=activeForm();if(!f||!canManageForm(f.id))return;
    button.disabled=true;
    try{
      const before=new Set(departmentTargetMembersForFormV140(f).map(m=>m.id));
      const snapshot=await col('members').get({source:'server'});
      if(f!==activeForm()||!canManageForm(f.id))return;
      members=snapshot.docs.map(d=>({...d.data(),id:d.id})).sort((a,b)=>memberDepartmentName(a).localeCompare(memberDepartmentName(b),'zh-Hant')||memberEmployeeNo(a).localeCompare(memberEmployeeNo(b),'zh-Hant',{numeric:true}));
      const added=departmentTargetMembersForFormV140(f).filter(m=>!before.has(m.id));
      renderFormMembersPanel();
      toast(added.length?'新增 '+added.length+' 位候選人員，勾選後請儲存。':'已更新候選人員','success');
    }catch{notify('無法更新候選人員，請稍後再試。','warn')}finally{button.disabled=false}
  }
  function setAllOption(i,enabled){
    draftQuestions[i]=normalizeQuestion(draftQuestions[i]);
    draftQuestions[i].settings.allowSelectAll=enabled;formDirty=true;
  }
  function toggleAll(button){
    const boxes=[...button.nextElementSibling.querySelectorAll('input[type=checkbox]:enabled')];
    const checked=!boxes.every(x=>x.checked);
    boxes.forEach(x=>x.checked=checked);
    boxes.at(-1)?.dispatchEvent(new Event('change',{bubbles:true}));
    boxes.at(-1)?.dispatchEvent(new Event('input',{bubbles:true}));
    button.textContent=checked?'取消全選':'全選';
  }
  function reflect(button){
    const inputs=button.nextElementSibling?.querySelectorAll('input[type=checkbox]:enabled');
    if(!inputs)return;
    const label=inputs.length&&Array.from(inputs).every(x=>x.checked)?'取消全選':'全選';
    if(button.textContent!==label)button.textContent=label;
  }
  const labels={memberSearch:'搜尋人員',missingSearchV179:'搜尋人員',formSearchV192:'搜尋問卷',formMemberSearch:'搜尋填寫對象',resultSearchInput:'搜尋填寫結果'};
  function enhance(){
    for(const [id,label] of Object.entries(labels)){
      const input=$(id);if(!input||input.closest('.search200'))continue;
      const parent=input.parentElement;
      if(parent.tagName==='LABEL')for(const n of [...parent.childNodes])if(n.nodeType===3)n.remove();
      const wrapper=document.createElement('span'),tag=document.createElement('span');
      wrapper.className='search200';tag.textContent=label;
      input.autocomplete='off';input.setAttribute('aria-label',label);input.placeholder=' ';
      input.before(wrapper);wrapper.append(input,tag);
    }
    document.querySelectorAll('.all200').forEach(reflect);
    document.querySelectorAll('#admin table th:last-child:not(.center200)').forEach(th=>{
      if(th.textContent.trim()==='操作')th.classList.add('center200');
    });
  }
  document.addEventListener('change',e=>{
    const btn=e.target.closest('.choiceList')?.previousElementSibling;
    if(btn?.matches('.all200'))reflect(btn);
  });
  let pending=false;
  // Refresh the remaining time and switch the visible controls to read-only at expiry.
  let lastState='';
  setInterval(()=>{
    const form=activeForm();
    if(!isAdmin||!form||document.hidden||admin.style.display==='none')return;
    const stamp=form.id+':'+effectiveState(form);
    if(lastState!==stamp){
      lastState=stamp;
      if($('progressPanel').classList.contains('active'))renderProgressPanelV171();
      if($('resultsPanel').classList.contains('active'))renderResults();
    }
    if($('dashboardPanel').classList.contains('active')&&form.deadline)renderDashboard();
  },60000);

  new MutationObserver(()=>{
    if(!pending){pending=true;requestAnimationFrame(()=>{pending=false;enhance()})}
  }).observe(document.body,{childList:true,subtree:true});
  const onScroll=()=>{$('top200').hidden=window.scrollY<380};
  addEventListener('scroll',onScroll,{passive:true});onScroll();enhance();
  return {dashboard,writable,verifyWrite,syncMembers,setAllOption,toggleAll};
})();
