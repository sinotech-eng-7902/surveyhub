/* v1.92 list performance: search, filter and client pagination for large datasets. */
(function(){
  'use strict';
  var formPage=1,formPageSize=10,memberPage=1,memberPageSize=25;
  function pager(target,page,total,size,callback){if(!target)return;var pages=Math.max(1,Math.ceil(total/size));page=Math.min(Math.max(1,page),pages);target.innerHTML='<span>第 '+page+'／'+pages+' 頁，共 '+total+' 筆</span><div class="buttonRow"><button class="btn" type="button" '+(page<=1?'disabled':'')+' onclick="'+callback+'('+(page-1)+')">上一頁</button><button class="btn" type="button" '+(page>=pages?'disabled':'')+' onclick="'+callback+'('+(page+1)+')">下一頁</button></div>';return page}
  window.setFormPageV192=function(value){
    formPage=Math.max(1,Number(value)||1);
    renderFormsTable();
    window.scrollTo({top:0,behavior:'instant'});
  };
  window.setFormSection=function(key){
    activeFormSection=key;
    formPage=1;
    renderFormsTable();
  };
  window.renderFormsTable=function(){
    const sections=formsBySection();
    const current=sections.find(s=>s.key===activeFormSection)||sections[0];
    activeFormSection=current.key;
    const items=current.items,footer=$('formPaginationV192');
    const pages=Math.max(1,Math.ceil(items.length/formPageSize));
    formPage=Math.min(formPage,pages);
    const start=(formPage-1)*formPageSize;
    const tabs=sections.map(s=>`<button type="button" class="${s===current?'active':''}" aria-pressed="${s===current}" onclick="setFormSection('${attr(s.key)}')">${esc(s.title)} <span>${s.items.length}</span></button>`);
    formsTable.innerHTML='<div class="surveyTabs">'+tabs.join('')+'</div>'+
      table(['問卷','狀態','我的角色','建立者','填寫期限','填寫','操作'],items.slice(start,start+formPageSize).map(formRowHtml),'尚無問卷');
    footer.hidden=pages===1;
    if(footer.hidden)footer.replaceChildren();
    else pager(footer,formPage,items.length,formPageSize,'setFormPageV192');
  };
  window.setMemberPageV192=function(value){memberPage=Number(value)||1;renderMemberPanel()};
  var baseMember=window.renderMemberPanel;
  window.renderMemberPanel=function(){baseMember();var target=$('membersTable'),body=target?.querySelector('tbody');if(!body)return;var rows=[].slice.call(body.children).filter(tr=>!tr.querySelector('.emptyCell')),total=rows.length,pages=Math.max(1,Math.ceil(total/memberPageSize));memberPage=Math.min(memberPage,pages);rows.forEach(function(row,index){row.hidden=index<(memberPage-1)*memberPageSize||index>=memberPage*memberPageSize});var pagerNode=$('memberPaginationV192');if(!pagerNode){target.insertAdjacentHTML('afterend','<div id="memberPaginationV192" class="paginationV192"></div>');pagerNode=$('memberPaginationV192')}memberPage=pager(pagerNode,memberPage,total,memberPageSize,'setMemberPageV192')||1};
  document.addEventListener('input',function(event){if(event.target?.id==='memberSearch'){memberPage=1}},true);
})();
