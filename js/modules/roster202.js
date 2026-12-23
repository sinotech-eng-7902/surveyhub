/* Private survey rosters. Neither profiles nor addresses go in the public form. */
window.Roster202=(()=>{
  const ref=id=>doc('universalRosters',id);
  const special=f=>f?.privateRoster===true;
  let state=null, draft=null;
  const valid=f=>state && state.uid===currentUser?.uid && state.id===f?.id && isAdmin && canViewForm(f.id);
  function people(f){return special(f)?(valid(f)?state.rows:[]):members}
  async function fetchList(f){
    if(!special(f))return;
    const uid=currentUser?.uid;
    if(!uid||!canViewForm(f.id))return;
    if(activeFormId===f.id){state=null;draft=null}
    const snap=await ref(f.id).get({source:'server'});
    if(uid!==currentUser?.uid||activeFormId!==f.id)return;
    const data=snap.data()||{};
    if((!snap.exists&&f.privateCount)||(data.rev||0)!==(f.privateRev||0))throw Error('專屬名單未載入，請重新整理');
    state={id:f.id,uid,rev:data.rev||0,rows:Object.values(data.entries||{})};
    draft=null;
  }
  const tidy=v=>String(v??'').normalize('NFKC').trim();
  const no=v=>tidy(v).toUpperCase();
  const name=v=>tidy(v).replace(/\s+/g,' ');
  function orderedDepartments(rows,preferred){
    const remaining=new Set(rows.map(memberDepartmentName).filter(Boolean));
    const retained=Array.isArray(preferred)?preferred.filter(department=>remaining.delete(department)):[];
    return [...retained,...remaining];
  }
  async function idFor(fid,num,person){
    const bytes=new TextEncoder().encode(JSON.stringify([fid,num,person]));
    return 'p'+Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
  }
  function comboMarkup(){
    return '<label>員編／姓名<select id="identityMember" required disabled><option value="">請先選擇部門</option></select></label>';
  }
  const employeeNumberOrder=new Intl.Collator('zh-Hant',{numeric:true});
  function compareByEmployeeNumber(a,b){
    const first=memberEmployeeNo(a),second=memberEmployeeNo(b);
    return Number(!first)-Number(!second)||employeeNumberOrder.compare(first,second)||
      first.localeCompare(second,'zh-Hant')||String(a.name||'').localeCompare(String(b.name||''),'zh-Hant');
  }
  async function choices(dep){
    const f=activeForm(),select=$('identityMember');
    if(!select)return;
    const run=select.run=(select.run||0)+1;
    select.innerHTML='<option value="">'+(dep?'名單載入中…':'請先選擇部門')+'</option>';
    select.disabled=true;
    if(!dep)return;
    let rows;
    if(special(f)){
      try{
        const data=(await doc('universalDirectories',f.id).get({source:'server'})).data();
        if(!data||data.rev!==f.privateRev)throw Error();
        rows=data.rows;
      }catch{if(select.run===run)select.innerHTML='<option value="">無法載入，請重新整理</option>';return}
    }else rows=targetMembersForForm(f);
    if(select.run!==run||activeFormId!==f.id)return;
    rows=rows.filter(v=>v.active!==false&&memberDepartmentName(v)===dep).sort(compareByEmployeeNumber);
    const label=v=>[memberEmployeeNo(v),v.name].filter(Boolean).join('　');
    select.innerHTML='<option value="">'+(rows.length?'請選擇人員':'查無符合人員')+'</option>';
    rows.forEach(v=>{const item=new Option(label(v),v.id);item.profile={name:v.name,employeeNo:memberEmployeeNo(v)};select.add(item)});
    select.disabled=!rows.length;
  }
  function selected(){
    const el=$('identityMember');
    if(!el?.value)return null;
    const row=el.selectedOptions[0];
    return {id:row.value,department:$('identityDepartment').value,...row.profile};
  }
  function identity(f){
    if(f.directory202)return '<section class="questionCard identityCard"><label class="title">填寫者資料 <span class="required">*</span></label><div class="identityGrid"><label>部門<select required id="identityDepartment" onchange="updateIdentityMembers(this.value)"><option value="">請選擇部門</option>'+(f.targetDepartments||[]).map(d=>'<option>'+esc(d)+'</option>').join('')+'</select></label>'+comboMarkup()+'</div></section>';
    return '<section class="questionCard identityCard"><label class="title">填寫者資料 <span class="required">*</span></label><div class="identityGrid"><label>部門<select required id="identityDepartment"><option value="">請選擇部門</option>'+ (f.targetDepartments||[]).map(d=>'<option>'+esc(d)+'</option>').join('')+'</select></label><label>員編<input type="text" required id="no202" autocomplete="off" maxlength="48" placeholder="保留開頭的 0"></label><label>姓名<input type="text" required id="person202" autocomplete="off" maxlength="64"></label></div></section>';
  }
  async function identify(f){
    if(f.directory202)return selected();
    const employeeNo=no($('no202')?.value),person=name($('person202')?.value);
    if(!employeeNo||!person)return null;
    return {employeeNo,name:person,department:$('identityDepartment').value,id:await idFor(f.id,employeeNo,person)};
  }
  function editor(){
    const sel=$('identityMode'),box=$('targetDepartmentBox');
    const existing=editMode==='edit'?forms.find(v=>v.id===editingId):null;
    const locked=special(existing);
    if(locked)sel.value='private';
    sel.disabled=locked;
    sel.querySelector('[value="private"]').disabled=!!existing&&!locked;
    const on=sel.value==='private';
    box.parentElement.hidden=on;
    $('hint202').hidden=!on;
    $('hint202').textContent=locked?'專屬名單僅用於本問卷。請在「填寫對象」維護名單。':'建立後先存為草稿，再匯入 Excel 確認名單。名單不會加入人員管理。';
    if($('editorStateActionV181'))$('editorStateActionV181').hidden=on&&!existing;
    if(on)sel.closest('.identitySettings').classList.remove('disabled');
  }
  function parse(matrix){
    const head=(matrix.shift()||[]).map(k=>tidy(k).toLowerCase().replace(/\s/g,''));
    const keys=[['部門','部門名稱'],['員編','員工編號','員工編碼','員工代號'],['姓名','員工姓名'],['email','e-mail','公司信箱','電子郵件','電子信箱']];
    const idx=keys.map(group=>head.findIndex(k=>group.includes(k)));
    if(idx.slice(0,3).includes(-1))throw Error('第一列需要「部門、員編、姓名」三個欄名。');
    return matrix.map(r=>idx.map(i=>r[i]??'')).map(([department,employeeNo,person,email],i)=>({
      department:tidy(department),employeeNo:no(employeeNo),name:name(person),companyEmail:tidy(email),line:i+2
    })).filter(v=>v.department||v.employeeNo||v.name||v.companyEmail);
  }
  function issues(rows){
    const seen=new Set(), errors=[];
    rows.forEach((v,i)=>{
      const tag='第 '+(v.line||i+1)+' 列';
      if(!v.department||!v.employeeNo||!v.name)errors.push(tag+'｜部門、員編或姓名空白');
      else if(v.department.length>80||v.name.length>64||!/^[-A-Z0-9_.]{1,48}$/.test(v.employeeNo))errors.push(tag+'｜請檢查員編格式或欄位長度');
      else if(seen.has(v.employeeNo))errors.push(tag+'｜重複員編 '+v.employeeNo);
      if(v.companyEmail&&!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(v.companyEmail))errors.push(tag+'｜Email 格式錯誤');
      seen.add(v.employeeNo);
    });
    return errors;
  }
  const button=(label,op,cls='')=>'<button type="button" class="btn '+cls+'" data-op="'+op+'">'+label+'</button>';
  function renderDepartmentOrder(){
    const filter=$('dep202'),selection=filter.value,order=draft.departmentOrder;
    filter.innerHTML='<option value="">全部部門</option>'+order.map(dep=>'<option>'+esc(dep)+'</option>').join('');
    if(order.includes(selection))filter.value=selection;
    $('departmentOrderEmpty211').hidden=order.length>0;
    $('departmentOrderList211').innerHTML=order.map((department,index)=>{
      const move=(label,offset,disabled)=>'<button type="button" class="btn" data-op="moveDepartment" data-index="'+index+
        '" data-offset="'+offset+'" aria-label="'+attr(label+' '+department)+'"'+(disabled?' disabled':'')+'>'+label+'</button>';
      return '<li><div class="departmentOrderRow211"><span>'+esc(department)+'</span><div>'+move('上移',-1,index===0)+move('下移',1,index===order.length-1)+'</div></div></li>';
    }).join('');
  }
  function moveDepartment(control){
    const order=draft.departmentOrder,from=Number(control.dataset.index),offset=Number(control.dataset.offset),to=from+offset;
    if(!Number.isInteger(from)||![-1,1].includes(offset)||from<0||from>=order.length||to<0||to>=order.length)return;
    [order[from],order[to]]=[order[to],order[from]];
    draft.dirty=true;
    renderDepartmentOrder();
    $('departmentOrderStatus211').textContent=order[to]+'已移到第 '+(to+1)+' 項。';
    const row=$('departmentOrderList211').children[to];
    const sameDirection=row.querySelector('[data-offset="'+offset+'"]:not(:disabled)');
    (sameDirection||row.querySelector('button:not(:disabled)'))?.focus();
    preview();
  }
  function preview(){
    const area=$('list202');if(!draft||!area)return;
    const {rows}=draft,errors=issues(rows),dep=$('dep202').value,term=tidy($('search202').value).toLowerCase();
    const filtered=rows.map((v,i)=>({...v,i}))
      .filter(v=>(!dep||dep===v.department)&&[v.name,v.employeeNo,v.department,v.companyEmail].join(' ').toLowerCase().includes(term))
      .sort(compareByEmployeeNumber);
    const pages=Math.max(1,Math.ceil(filtered.length/20));
    draft.page=Math.min(pages,Math.max(1,draft.page));
    $('stats202').innerHTML=[['應填人數',rows.length],['參與部門',draft.departmentOrder.length],['待修正',errors.length]].map(([t,n])=>'<div><span>'+t+'</span><b>'+n+'</b></div>').join('');
    $('error202').textContent=errors.slice(0,4).join('　')+(errors.length>4?'　另有 '+(errors.length-4)+' 項':'');
    $('apply202').disabled=!!errors.length||!rows.length||!draft.dirty;
    area.innerHTML=table(['部門','員編','姓名','Email','操作'],filtered.slice((draft.page-1)*20,draft.page*20).map(v=>'<tr>'+[v.department,v.employeeNo,v.name,v.companyEmail||'—'].map(t=>'<td>'+esc(t)+'</td>').join('')+'<td><div class="buttonRow">'+button('編輯','edit'+v.i)+button('移除','remove'+v.i)+'</div></td></tr>'),rows.length?'查無符合的人員':'請匯入 Excel 或新增人員')+'<div class="bar202"><span>共 '+filtered.length+' 人　'+draft.page+' / '+pages+' 頁</span>'+(draft.page>1?button('上一頁','back'):'')+(draft.page<pages?button('下一頁','next'):'')+'</div>';
  }
  function arrange(f){
    const area=$('formMembersBody');
    if(!valid(f)){area.textContent='專屬名單尚未載入，請重新整理。';return}
    if(draft?.id!==f.id)draft={id:f.id,page:1,directory:!!f.directory202,rows:state.rows.slice(),departmentOrder:f.targetDepartments};
    draft.departmentOrder=orderedDepartments(draft.rows,draft.departmentOrder);
    area.innerHTML='<div id="workspace202"><div class="bar202"><strong>問卷專屬名單</strong>'+button('下載範本','template')+button('新增人員','add')+button('匯入 Excel','import','primary')+'<input type="file" id="file202" accept=".xlsx,.xls" hidden></div><p>僅用於這份問卷。重新匯入會取代預覽內容，按儲存後才生效。已填者的部門、員編和姓名會保留。</p><label class="consent202"><input id="directory202" type="checkbox" '+(draft.directory?'checked':'')+'> 開放依部門下拉選擇員編與姓名</label><p>開啟後，持有連結者可查閱本次名單的部門、員編及姓名。Email 不公開。關閉時由同仁自行輸入。</p><div id="stats202" class="stats202"></div><div role="alert" id="error202"></div><details id="departmentOrder211" class="departmentOrder211"><summary>部門順序</summary><p>使用上移、下移調整前台部門選單，按「儲存專屬名單」後生效。</p><p id="departmentOrderEmpty211">匯入名單或新增人員後即可排序。</p><ol id="departmentOrderList211" aria-label="部門顯示順序"></ol><div id="departmentOrderStatus211" class="departmentOrderStatus211" role="status"></div></details><div class="bar202"><div class="search200"><input type="search" id="search202" aria-label="搜尋部門、員編或姓名" placeholder=" " autocomplete="off"><span>搜尋部門、員編或姓名</span></div><select id="dep202" aria-label="篩選部門"><option value="">全部部門</option>'+'</select></div><div id="list202"></div><div class="bar202">'+button('還原名單','reset')+'<button id="apply202" class="btn primary" data-op="save">儲存專屬名單</button></div></div>';
    const orderPanel=$('departmentOrder211'),orderSession=draft;
    orderPanel.open=!!draft.orderOpen;
    orderPanel.ontoggle=()=>{if(orderSession===draft)orderSession.orderOpen=orderPanel.open};
    renderDepartmentOrder();
    $('directory202').onchange=ev=>{draft.directory=ev.target.checked;draft.dirty=true;preview()};
    $('search202').oninput=$('dep202').onchange=()=>{draft.page=1;preview()};
    $('file202').onchange=async ev=>{
      const file=ev.target.files[0];if(!file)return;
      ev.target.value='';
      const session=draft;
      try{
        if(!window.XLSX)throw Error('Excel 元件未載入，請重新整理。');
        const wb=XLSX.read(await file.arrayBuffer(),{type:'array',sheetRows:0});
        const rows=parse(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:false,defval:''}));
        if(!rows.length)throw Error('沒有可匯入的人員。');
        if(session!==draft||activeFormId!==f.id)return;
        if(draft.rows.length&&!await confirmDialog('將以新檔案取代目前預覽，儲存前不影響已存名單。','重新匯入'))return;
        if(session!==draft||activeFormId!==f.id)return;
        draft.rows=rows;draft.page=1;draft.dirty=true;arrange(f);
      }catch(err){notify(err.message,'error')}
    };
    $('workspace202').onclick=async ev=>{
      const control=ev.target.closest('[data-op]'),op=control?.dataset.op;
      if(!op||activeFormId!==f.id||!draft||draft.busy)return;
      if(op==='import')return $('file202').click();
      if(op==='template')return XLSX.writeFile(memberWorkbook([{'部門':'行政部','員編':'0012','姓名':'範例人員','Email':''}]),'專屬名單範本.xlsx');
      if(op==='back'||op==='next'){draft.page+=op==='next'?1:-1;return preview()}
      if(op==='moveDepartment')return moveDepartment(control);
      if(op==='save')return save(f);
      if(op==='reset'){if(await confirmDialog('捨棄尚未儲存的名單變更？','還原名單')&&activeFormId===f.id){draft=null;arrange(f)}return}
      const i=op==='add'?draft.rows.length:Number(op.match(/\d+/)[0]),v=draft.rows[i]||{};
      if(op.startsWith('remove')){
        if(await confirmDialog('要從預覽移除 '+v.name+' 嗎？','移除人員')&&draft?.id===f.id){draft.rows.splice(i,1);draft.dirty=true;arrange(f)}
        return;
      }
      const dialog=document.createElement('dialog');
      dialog.className='person202';
      dialog.innerHTML='<form><h2>'+(op==='add'?'新增人員':'編輯人員')+'</h2>'+['部門','員編','姓名','Email（選填）'].map((t,k)=>'<label>'+t+'<input autocomplete="off" '+(k<3?'required':'type="email"')+'></label>').join('')+'<div class="bar202"><button class="btn" type="button">取消</button><button class="btn primary">套用</button></div></form>';
      document.body.append(dialog);
      const fields=[...dialog.querySelectorAll('input')];
      [v.department,v.employeeNo,v.name,v.companyEmail].forEach((val,k)=>fields[k].value=val||'');
      dialog.onclose=()=>dialog.remove();dialog.querySelector('button').onclick=()=>dialog.close();
      dialog.querySelector('form').onsubmit=event=>{
        event.preventDefault();if(draft?.id!==f.id||activeFormId!==f.id)return dialog.close();
        const [department,employeeNo,person,companyEmail]=fields.map(el=>tidy(el.value));
        draft.rows[i]={department,employeeNo:no(employeeNo),name:name(person),companyEmail};draft.dirty=true;dialog.close();arrange(f);
      };
      dialog.showModal();
    };
    preview();
  }
  async function save(f){
    if(!valid(f)||!canManageForm(f.id)||draft?.id!==f.id||draft.busy||!draft.rows.length||issues(draft.rows).length)return;
    const old=state,session=draft;
    session.busy=true;
    try{
      if(!await confirmDialog('確認儲存 '+session.rows.length+' 人？'+(session.directory?'開放期間，持有連結者可查看本問卷所有部門、員編與姓名。':'僅限後台檢視名單。'),'儲存專屬名單'))return;
      if(session!==draft||!valid(f))return;
      setPageLoading(true,'正在核對專屬名單');
      const rows=await Promise.all(session.rows.map(async({department,name,employeeNo,companyEmail})=>({
        id:await idFor(f.id,employeeNo,name),department,name,employeeNo,companyEmail:companyEmail||''
      })));
      const entries=Object.fromEntries(rows.map(v=>[v.id,v]));
      const changed=old.rows.filter(v=>entries[v.id]?.department!==v.department);
      const data={entries,rev:old.rev+1};
      if(new TextEncoder().encode(JSON.stringify(data)).length>850000)throw Error('名單過大，請分成多份問卷。');
      const patch={directory202:!!session.directory,privateCount:rows.length,privateRev:data.rev,targetDepartments:orderedDepartments(rows,session.departmentOrder)};
      await db.runTransaction(async tx=>{
        const formRef=doc('universalForms',f.id),snapshot=await tx.get(formRef),list=await tx.get(ref(f.id));
        if(!special(snapshot.data())||snapshot.data().deletingBy||(list.data()?.rev||0)!==old.rev||draft!==session||activeFormId!==f.id)throw Error('問卷或名單已變更，請重新整理後再操作。');
        for(let i=0;i<changed.length;i+=20){
          const locks=await Promise.all(changed.slice(i,i+20).map(v=>tx.get(doc('universalResponseLocks',f.id+'__'+v.id))));
          const j=locks.findIndex(s=>s.exists);
          if(j!==-1)throw Error(changed[i+j].name+' 已填寫，請保留原部門、員編及姓名。');
        }
        const dir=doc('universalDirectories',f.id);
        if(session.directory)tx.set(dir,{rev:data.rev,rows:rows.map(({department,id,name,employeeNo})=>({department,id,name,employeeNo}))});
        else if(f.directory202)tx.delete(dir);
        tx.set(ref(f.id),data);tx.update(formRef,patch);
      });
      await Review201.record('儲存專屬名單',f.title,{roster:old.rows.length+' 人',targetDepartments:f.targetDepartments},{roster:rows.length+' 人',targetDepartments:patch.targetDepartments},f.id);
      if(activeFormId!==f.id||state!==old)return;
      Object.assign(f,patch);state={...old,rev:data.rev,rows};draft=null;
      renderAdmin();arrange(f);toast('已儲存 '+rows.length+' 人，未更動系統名單','success');
    }catch(err){notify(err.message,'error')}finally{session.busy=false;setPageLoading(false)}
  }
  function dashboard(f,progress,groups){
    const box=$('progress200');
    if(!progress||!box)return;
    if(f.privateRoster&&!valid(f)){box.textContent='專屬名單尚未載入，請重新整理。';return}
    const track=async dep=>{
      await showPanel('progressPanel');
      if(activeFormId!==f.id)return;
      $('missingDepartmentFilter').value=dep;$('tracking200').value='missing';
      if($('missingSearchV179'))$('missingSearchV179').value='';
      renderMissingMembers(f);
    };
    const names=[...groups.keys()];
    box.querySelectorAll('.dept200').forEach((el,i)=>{
      el.role='button';el.tabIndex=0;el.title='查看'+names[i]+'填寫進度';
      el.onclick=()=>track(names[i]);el.onkeydown=ev=>{if(['Enter',' '].includes(ev.key)){ev.preventDefault();el.click()}};
    });
  }
  function optionStats(f,progress){
    const box=$('resultAnalysis');
    if(!progress||!box||f.privateRoster&&!valid(f))return;
    const questions=normalizeQuestions(f.questions||[]).filter(q=>Array.isArray(q.options)&&q.options.length&&['radio','select','single','dropdown','choice','checkbox','multiple','multi'].includes(q.type));
    if(!questions.length)return;
    const card=document.createElement('div');card.className='summary202';
    card.innerHTML='<div class="bar202"><h3>選項統計</h3><select aria-label="選擇統計題目">'+questions.map((q,i)=>'<option value="'+i+'">'+esc(q.title)+'</option>').join('')+'</select></div><div class="picks202"></div>';
    const pick=card.querySelector('select');
    const update=()=>{
      const q=questions[Number(pick.value)],area=card.lastElementChild;
      area.replaceChildren();
      for(const option of q.options){
        const label=typeof option==='string'?option:option.label||option.text;
        if(!label)continue;
        const list=responses.filter(r=>[r.answers?.[q.id]].flat().includes(label));
        const btn=document.createElement('button');btn.className='pick202';btn.innerHTML='<span>'+esc(label)+'</span><b>'+list.length+' 人</b><i style="width:'+100*list.length/Math.max(1,progress.expected.length)+'%"></i>';
        btn.onclick=()=>{
          const dialog=document.createElement('dialog');dialog.className='person202 answers202';
          dialog.innerHTML='<div class="bar202"><h2>'+esc(label)+' · '+list.length+' 人</h2><button class="btn">關閉</button></div>'+table(['部門','員編','姓名'],list.map(r=>'<tr>'+[r.departmentName,r.employeeNo,r.memberName].map(v=>'<td>'+esc(v||'—')+'</td>').join('')+'</tr>'),'尚無人員');
          document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.querySelector('button').onclick=()=>dialog.close();dialog.showModal();
        };
        area.append(btn);
      }
    };
    pick.onchange=update;box.append(card);update();
  }
  return {comboMarkup,choices,people,fetchList,editor,arrange,identity,identify,dashboard,optionStats,parse,issues,idFor,orderedDepartments,compareByEmployeeNumber,clear(){state=draft=null}};
})();
