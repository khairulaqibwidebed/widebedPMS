import{a as e,c as t,i as n,m as r}from"./applications-BNMQ5SqJ.js";import{c as i,d as a,l as o,n as s,p as c,r as l,s as u,u as d}from"./application-email-DfuY_xDS.js";import{a as f}from"./finance-data-DBaq64Rb.js";import{Dn as p,hn as m,i as h,vn as g}from"./index-H-c8aaWM.js";import{t as _}from"./session-DVf22Q6K.js";import{A as v,H as y,M as b,P as x,l as S,m as C,p as w,r as T,s as E,u as D}from"./runtime-core.esm-bundler-CC3YraRa.js";import{ot as O,rt as k}from"./reactivity.esm-bundler-B_cR9mYF.js";var A=_(),j={name:`Ahmad bin Abdullah`,position:`Site Supervisor`,receivedAt:new Date},M={components:{MailPreview:c},data(){return{loading:!0,ready:!1,err:``,busy:``,saved:!1,html:``,snap:``,settings:null,standard:u,tags:l,max:s}},computed:{dirty(){return this.html!==this.snap},problem(){return i(this.html)},preview(){let e=a(this.settings?.signature)?this.settings.signature:``,t=this.problem?this.html+`{message}`:this.html;return o(d(this.settings,j).text,{design:t,who:j,withCard:!!e}).replace(`cid:card`,e)}},async mounted(){this.stay=e=>{this.dirty&&(e.preventDefault(),e.returnValue=``)},window.addEventListener(`beforeunload`,this.stay);try{let[t,r]=await Promise.all([n(),e()]);this.settings=r,this.html=this.snap=t||`<div style="background:#f1f4f9;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#1c2430">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e3e8f0;border-top:6px solid #e8714f;border-collapse:separate;border-radius:10px;overflow:hidden">
  <tr><td style="padding:22px 30px;border-bottom:1px solid #e8ecf2">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td style="padding-right:13px"><img src="https://widebed-pms.vercel.app/logo-mark.png" alt="" width="48" height="48" style="display:block;border:0"></td>
      <td><div style="color:#c65536;font-size:20px;font-weight:bold;letter-spacing:6px;line-height:1.2">WIDEBED</div>
        <div style="color:#66707e;font-size:11px;letter-spacing:1px">HAPPY HOME AWAY FROM HOME</div></td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:22px 30px;background:#fdf4f0;border-bottom:1px solid #f3d9d0">
    <span style="display:inline-block;background:#b23f1d;color:#ffffff;border-radius:99px;font-size:11px;font-weight:bold;letter-spacing:1px;padding:4px 12px">APPLICATION UPDATE</span>
    <div style="font-size:22px;font-weight:bold;margin-top:12px">Your Job Application</div>
    <div style="font-size:14px;color:#56606f;margin-top:4px">{position}</div>
  </td></tr>
  <tr><td style="padding:28px 30px;font-size:14px;line-height:1.6">
    {message}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border-top:1px solid #e5e9f0;margin-top:22px;font-size:14px">
      <tr><td width="120" style="padding:10px 0;border-bottom:1px solid #e5e9f0;color:#6b7484">Position</td><td style="padding:10px 0;border-bottom:1px solid #e5e9f0">{position}</td></tr>
      <tr><td style="padding:10px 0;border-bottom:1px solid #e5e9f0;color:#6b7484">Applied on</td><td style="padding:10px 0;border-bottom:1px solid #e5e9f0">{appliedOn}</td></tr>
    </table>
    {signatureCard}
  </td></tr>
  <tr><td align="center" style="background:#f9fafc;border-top:1px solid #e5e9f0;padding:18px;font-size:12px;color:#66707e">Widebed &middot; hr@widebed.com</td></tr>
</table>
</div>`,this.ready=!0}catch(e){this.err=f(e,`load the email design`)}this.loading=!1},beforeUnmount(){window.removeEventListener(`beforeunload`,this.stay)},async beforeRouteLeave(){if(this.dirty&&!await h({title:`Leave without saving?`,message:`Your changes to the design are not saved.`,confirmText:`Leave`,danger:!0}))return!1},methods:{insert(e){let t=this.$refs.box,n=t.selectionStart??this.html.length,r=t.selectionEnd??n;this.html=this.html.slice(0,n)+e+this.html.slice(r),this.$nextTick(()=>{t.focus(),t.setSelectionRange(n+e.length,n+e.length)})},async useStandard(){await h({title:`Use the standard design?`,message:`The box goes back to the standard design. Nothing is saved until you press Save.`,confirmText:`Use it`})&&(this.html=u)},async save(){this.err=``,this.busy=`save`;let e=this.html;try{await t(A,e===`<div style="background:#f1f4f9;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#1c2430">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e3e8f0;border-top:6px solid #e8714f;border-collapse:separate;border-radius:10px;overflow:hidden">
  <tr><td style="padding:22px 30px;border-bottom:1px solid #e8ecf2">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td style="padding-right:13px"><img src="https://widebed-pms.vercel.app/logo-mark.png" alt="" width="48" height="48" style="display:block;border:0"></td>
      <td><div style="color:#c65536;font-size:20px;font-weight:bold;letter-spacing:6px;line-height:1.2">WIDEBED</div>
        <div style="color:#66707e;font-size:11px;letter-spacing:1px">HAPPY HOME AWAY FROM HOME</div></td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:22px 30px;background:#fdf4f0;border-bottom:1px solid #f3d9d0">
    <span style="display:inline-block;background:#b23f1d;color:#ffffff;border-radius:99px;font-size:11px;font-weight:bold;letter-spacing:1px;padding:4px 12px">APPLICATION UPDATE</span>
    <div style="font-size:22px;font-weight:bold;margin-top:12px">Your Job Application</div>
    <div style="font-size:14px;color:#56606f;margin-top:4px">{position}</div>
  </td></tr>
  <tr><td style="padding:28px 30px;font-size:14px;line-height:1.6">
    {message}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border-top:1px solid #e5e9f0;margin-top:22px;font-size:14px">
      <tr><td width="120" style="padding:10px 0;border-bottom:1px solid #e5e9f0;color:#6b7484">Position</td><td style="padding:10px 0;border-bottom:1px solid #e5e9f0">{position}</td></tr>
      <tr><td style="padding:10px 0;border-bottom:1px solid #e5e9f0;color:#6b7484">Applied on</td><td style="padding:10px 0;border-bottom:1px solid #e5e9f0">{appliedOn}</td></tr>
    </table>
    {signatureCard}
  </td></tr>
  <tr><td align="center" style="background:#f9fafc;border-top:1px solid #e5e9f0;padding:18px;font-size:12px;color:#66707e">Widebed &middot; hr@widebed.com</td></tr>
</table>
</div>`?``:e),this.snap=e,this.saved=!0,g.ok(`Email design saved`)}catch(e){this.err=f(e,`save the email design`)}this.busy=``},async test(){this.err=``,this.busy=`test`;try{g.ok(`Test sent to ${(await r(this.html)).to}`)}catch(e){this.err=e.message||`The test was not sent.`}this.busy=``}}},N={class:`content soft-page`},P={class:`page-head`},F={key:0,class:`notice error`,role:`alert`},I={key:1,class:`loading-bar`,role:`status`,"aria-label":`Loading`},L={key:2,class:`card`},R={class:`ad-grid`},z={class:`ad-chips`},B=[`title`,`onClick`],V={class:`ad-view`},H={class:`ad-acts`},U=[`disabled`],W={key:0,class:`help`},G=[`disabled`],K=[`disabled`];function q(e,t,n,r,i,a){let o=x(`MailPreview`);return v(),D(`main`,N,[E(`div`,P,[t[5]||=E(`div`,null,[E(`h1`,null,`Email design`),E(`div`,{class:`sub`},`The layout of the rejection email. HR writes the message; this page sets what is around it.`)],-1),t[6]||=w(),E(`div`,null,[E(`button`,{class:`btn`,type:`button`,onClick:t[0]||=t=>e.$router.push(`/HR/applications/email`)},`← Email messages`)])]),t[20]||=w(),i.err?(v(),D(`div`,F,O(i.err),1)):S(``,!0),t[21]||=w(),i.loading?(v(),D(`div`,I)):i.ready?(v(),D(`section`,L,[E(`div`,R,[E(`div`,null,[t[7]||=E(`label`,{class:`ad-cap`,for:`ad-html`},`HTML`,-1),t[8]||=w(),y(E(`textarea`,{id:`ad-html`,ref:`box`,class:`ad-code`,"onUpdate:modelValue":t[1]||=e=>i.html=e,spellcheck:`false`,wrap:`off`},null,512),[[p,i.html]]),t[9]||=w(),E(`div`,z,[(v(!0),D(T,null,b(i.tags,e=>(v(),D(`button`,{type:`button`,class:`ad-chip`,key:e[0],title:e[1],onClick:t=>a.insert(e[0])},O(e[0]),9,B))),128))]),t[10]||=w(),E(`span`,{class:k([`help`,{bad:a.problem}])},O(a.problem||`${i.html.length} of ${i.max} characters.`),3)]),t[13]||=w(),E(`div`,null,[t[11]||=E(`div`,{class:`ad-cap`},`Preview (sample applicant)`,-1),t[12]||=w(),E(`div`,V,[C(o,{html:a.preview},null,8,[`html`])])])]),t[19]||=w(),E(`div`,H,[E(`button`,{class:`btn`,type:`button`,disabled:i.busy||i.html===i.standard,onClick:t[2]||=(...e)=>a.useStandard&&a.useStandard(...e)},`Use the standard design`,8,U),t[14]||=w(),t[15]||=E(`span`,{class:`ad-grow`},null,-1),t[16]||=w(),i.saved&&!a.dirty?(v(),D(`span`,W,`Saved`)):S(``,!0),t[17]||=w(),E(`button`,{class:`btn`,type:`button`,disabled:!!i.busy||!!a.problem,onClick:t[3]||=(...e)=>a.test&&a.test(...e)},O(i.busy===`test`?`Sending…`:`Send a test to me`),9,G),t[18]||=w(),E(`button`,{class:`btn btn-primary`,type:`button`,disabled:!a.dirty||!!i.busy||!!a.problem,onClick:t[4]||=(...e)=>a.save&&a.save(...e)},O(i.busy===`save`?`Saving…`:`Save`),9,K)])])):S(``,!0)])}var J=m(M,[[`render`,q],[`__scopeId`,`data-v-662a5885`]]);export{J as default};