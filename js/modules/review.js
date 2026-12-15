/* 通用問卷 v2.01 */
window.Review201=(()=>{
  const stamp=()=>firebase.firestore.FieldValue.serverTimestamp();
  const labels={title:'問卷名稱',state:'問卷狀態',deadline:'截止時間',startTime:'開放時間',identityMode:'填寫方式',targetDepartments:'填寫部門',roster:'應填人員',questions:'題目',theme:'外觀主題',role:'權限',enabled:'啟用狀態',owner:'建立者',status:'紀錄狀態',description:'說明文字',participant:'填寫者',fields:'異動題目'};
  const words={open:'開放填寫',closed:'已關閉',draft:'草稿',member:'人員名單',none:'自由填寫',manager:'問卷管理員',viewer:'檢視者',true:'啟用',false:'停用'};
  function brief(row){
    if(!row)return {};
    const out={};
    for(const key of Object.keys(labels)){
      let value=row[key];
      if(key==='questions'&&Array.isArray(value))value=value.map(q=>q.title||'無標題');
      if(key==='roster'&&row.targetMemberIds)value=row.targetMemberIds.map(id=>members.find(m=>m.id===id)?.name||'已移除人員');
      if(key==='theme')value=FORM_THEMES_V132.find(t=>t.id===value)?.label||value;
      if(value!=null)out[key]=String(Array.isArray(value)?value.join('、'):value).slice(0,320);
    }
    return out;
  }
  let failed=false;
  async function record(action,title='',before=null,after=null,id='',actor=currentUser,batch=null){
    if(!actor?.uid||!isAdmin)return;
    const collection=['登入','登出'].includes(action)?'universalLoginLogs':'universalAuditLogs';
    const payload={uid:actor.uid,email:actor.email||'',name:adminDisplayName()||actor.displayName||'',at:stamp(),action,title:String(title||'').slice(0,200),formId:id||'',before:brief(before),after:brief(after)};
    if(batch){batch.set(col(collection).doc(),payload);return}
    try{await col(collection).add(payload)}
    catch(e){
      console.warn('紀錄未寫入',e.code);
      if(!failed){failed=true;toast('無法寫入紀錄，請通知系統管理員檢查權限。','warn')}
    }
  }
  async function beginDelete(f){
    const batch=db.batch();
    await record('確認刪除',f.title,{state:f.state},{state:'closed'},f.id,currentUser,batch);
    batch.update(doc('universalForms',f.id),{deletingBy:currentUser.uid,state:'closed'});
    await batch.commit();
  }
  async function removeForm(f){
    const batch=db.batch();
    await record('刪除問卷',f.title,f,null,f.id,currentUser,batch);
    if(f.privateRoster){
      batch.delete(doc('universalRosters',f.id));
      batch.delete(doc('universalDirectories',f.id));
    }
    batch.delete(doc('universalForms',f.id));
    await batch.commit();
  }
  let session='';
  function login(){
    if(!currentUser||!isAdmin||loginPurpose==='response'||session===currentUser.uid)return;
    session=currentUser.uid;
    try{
      if(sessionStorage.getItem('questionnaire.active')===session)return;
      sessionStorage.setItem('questionnaire.active',session);
    }catch{}
    void record('登入');
  }
  async function leave(){
    if(session&&isAdmin)await record('登出');
    reset();
  }
  let serial=0,cursor=null;
  function reset(){
    session='';serial++;cursor=null;records=[];visible=[];$('search204').value=$('date204').value=$('message201').textContent='';$('export204').disabled=true;
    try{sessionStorage.removeItem('questionnaire.active')}catch{}
    $('entries201').replaceChildren();
    if($('review201').classList.contains('active')){$('review201').classList.remove('active');$('dashboardPanel').classList.add('active');$('panelTitle').textContent='儀表板'}
  }
  function display(key,v){
    if(v==null||v==='')return '未設定';
    return ['state','identityMode','role','enabled'].includes(key)&&Object.hasOwn(words,v)?words[v]:String(v).replace('T00:00',' 00:00');
  }
  function details(item){
    const rows=Object.entries(labels).filter(([k])=>item.before?.[k]!==item.after?.[k]);
    if(!rows.length)return '';
    return '<details><summary>異動明細（'+rows.length+' 項）</summary><div class="compare201"><b>欄位</b><b>異動前</b><b>異動後</b>'+
      rows.map(([k,name])=>'<b>'+name+'</b><span>'+esc(display(k,item.before?.[k]))+'</span><span>'+esc(display(k,item.after?.[k]))+'</span>').join('')+'</div></details>';
  }
  let records=[],visible=[],loading=false;
  function filterRows(){
    const term=$('search204').value.trim().toLowerCase(),login=$('kind201').value==='login';
    visible=records.filter(row=>[row.when,row.name,row.email,row.title,row.action,row.changes].join(' ').toLowerCase().includes(term));
    const headers=login?['時間','帳號／姓名','動作']:['時間','操作者','問卷／對象','功能／動作','異動內容'];
    const body=visible.map(({when,name,email,title,action,html})=>{
      const cells=[esc(when),'<b>'+esc(name||email||'—')+'</b>'+(name&&email&&name!==email?'<small>'+esc(email)+'</small>':'')];
      if(!login)cells.push(esc(title||'—'));
      cells.push('<strong class="'+(action==='登出'?'leave204':'')+'">'+esc(action||'—')+'</strong>');
      if(!login)cells.push(html||'—');
      return '<tr>'+cells.map((c,i)=>'<td data-caption="'+headers[i]+'">'+c+'</td>').join('')+'</tr>';
    }).join('');
    $('entries201').innerHTML='<table class="logs204"><thead><tr>'+headers.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table>';
    $('export204').disabled=!visible.length||loading;
    $('message201').textContent=loading?'讀取中…':!records.length?'尚無紀錄':(term?'符合 '+visible.length+' 筆，':'')+'已載入 '+records.length+' 筆';
  }
  function exportRows(){
    if(!isSystemAdmin||!visible.length||loading)return;
    const rows=visible.map(({when,name,email,action,title,changes})=>{
      const row={時間:when,姓名:name,帳號:email,動作:action};
      if($('kind201').value==='audit')Object.assign(row,{'問卷／對象':title,異動內容:changes});
      return row;
    });
    const book=XLSX.utils.book_new(),sheet=XLSX.utils.json_to_sheet(rows);
    sheet['!cols']=[23,16,32,18,32,60].map(wch=>({wch}));
    XLSX.utils.book_append_sheet(book,sheet,'系統紀錄');XLSX.writeFile(book,$('kind201').selectedOptions[0].text+'.xlsx');
  }
  async function historyPage(more=false){
    if(!isSystemAdmin)return;
    const token=++serial,type=$('kind201').value,day=$('date204').value;
    if(!more){cursor=null;records=[]}
    $('more201').hidden=true;loading=true;filterRows();
    try{
      let query=col(type==='login'?'universalLoginLogs':'universalAuditLogs');
      if(day){
        const start=new Date(day+'T00:00:00+08:00');
        query=query.where('at','>=',start).where('at','<',new Date(+start+86400000));
      }
      query=query.orderBy('at','desc');
      if(cursor)query=query.startAfter(cursor);
      const page=await query.limit(31).get();
      if(token!==serial||!isSystemAdmin)return;
      for(const d of page.docs.slice(0,30)){
        const item=d.data();
        const when=item.at?.toDate?.().toLocaleString('zh-TW',{hour12:false,timeZone:'Asia/Taipei'})||'—';
        const changes=Object.entries(labels).filter(([k])=>item.before?.[k]!==item.after?.[k]).map(([k,label])=>label+'：'+display(k,item.before?.[k])+' → '+display(k,item.after?.[k])).join('、');
        records.push({when,name:item.name||'',email:item.email||'',action:item.action||'',title:item.title||'',changes,html:details(item)});
        cursor=d;
      }
      $('more201').hidden=page.docs.length<=30;
      loading=false;filterRows();
    }catch{if(token===serial){loading=false;filterRows();$('more201').hidden=!more;$('message201').textContent='無法讀取紀錄，請重新整理或檢查連線。'}}
  }
  function dateStamp(value){
    if(!value)return null;
    const v=String(value).trim();
    const iso=/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d(:\d\d)?$/.test(v)?v.replace(' ','T')+'+08:00':v;
    const d=new Date(iso);
    if(!Number.isFinite(+d))throw Error('日期格式無法辨識，請檢查問卷時間。');
    return firebase.firestore.Timestamp.fromDate(d);
  }
  function times(data){return {startTimestamp:dateStamp(data.startTime),deadlineTimestamp:dateStamp(data.deadline)}}
  async function migrate(){
    if(!isSystemAdmin)return;
    const list=forms.filter(f=>!f.deleted&&['deadline','startTime'].some(k=>f[k]&&!f[k==='deadline'?'deadlineTimestamp':'startTimestamp']));
    if(!list.length)return notify('沒有需要補齊時間的問卷。');
    if(!await confirmDialog('將依臺灣時間補齊 '+list.length+' 份問卷的伺服器時間欄位。原日期、回覆與狀態不變。','補齊舊問卷時間'))return;
    let done=0;
    for(const f of list){
      if(!isSystemAdmin)break;
      try{
        const ref=doc('universalForms',f.id);
        const changed=await db.runTransaction(async tx=>{
          const snap=await tx.get(ref);if(!snap.exists||snap.data().deleted)return false;
          const row=snap.data(),data=times(row);
          if(!Object.keys(data).some(k=>data[k]&&!row[k]))return false;
          tx.update(ref,data);return true;
        });
        if(changed)done++;
      }catch{console.warn('無法補齊時間',f.id)}
    }
    await record('補齊時間',done+' 份問卷');
    await loadAdminData();notify('已補齊 '+done+' 份，略過或失敗 '+(list.length-done)+' 份。');
  }
  function changed(f,r,next){
    const fields=(f.questions||[]).filter(q=>JSON.stringify(r.answers?.[q.id])!==JSON.stringify(next.answers?.[q.id])).map(q=>q.title);
    return record('編輯回覆',f.title,{participant:r.memberName},{participant:next.memberName,fields},f.id);
  }
  return {record,beginDelete,removeForm,login,leave,reset,historyPage,filterRows,exportRows,times,migrate,changed};
})();
