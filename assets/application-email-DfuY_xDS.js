import{it as e}from"./reactivity.esm-bundler-B_cR9mYF.js";import{A as t,u as n}from"./runtime-core.esm-bundler-CC3YraRa.js";import{hn as r}from"./index-H-c8aaWM.js";var i={props:{html:{type:String,default:``}},data(){return{height:320}},computed:{doc(){return`<!doctype html><meta charset="utf-8"><style>body{margin:0;overflow-wrap:anywhere}img{max-width:100%}</style>${this.html}`}},mounted(){this.ro=new ResizeObserver(()=>this.fit()),this.ro.observe(this.$refs.f)},beforeUnmount(){this.ro?.disconnect()},methods:{fit(){let e=this.$refs.f?.contentDocument?.body;e?.scrollHeight&&(this.height=e.scrollHeight)}}},a=[`srcdoc`];function o(r,i,o,s,c,l){return t(),n(`iframe`,{ref:`f`,class:`mp`,title:`Email preview`,sandbox:`allow-same-origin`,srcdoc:l.doc,style:e({height:c.height+`px`}),onLoad:i[0]||=(...e)=>l.fit&&l.fit(...e)},null,44,a)}var s=r(i,[[`render`,o],[`__scopeId`,`data-v-e29e2e7a`]]),c={subject:`Your application to Widebed`,body:`Dear {name},

Thank you for applying for the {position} role at Widebed, and for the time you took to apply.

After careful consideration, we will not be taking your application further at this time.

We wish you all the best.

Yours sincerely,
Widebed HR Team`},l={subject:150,body:3e3},u=[[`{name}`,`the applicant's name`],[`{position}`,`the position they applied for`]],d=e=>String(e??``).replace(/[\r\n\t]+/g,` `).trim().slice(0,120);function f(e,t={}){return String(e??``).replace(/\{name\}/gi,()=>d(t.name)||`Applicant`).replace(/\{position\}/gi,()=>d(t.position)||`advertised`)}var p=(e,t)=>({subject:f(e?.subject||c.subject,t).replace(/[\r\n]+/g,` `).slice(0,l.subject),text:f(e?.body||c.body,t).slice(0,l.body)}),m=4e5;function h(e){let t=/^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(String(e||``));return t&&String(e).length<=4e5?{type:t[1],data:t[2]}:null}var g=e=>e.replace(/&/g,`&amp;`).replace(/</g,`&lt;`).replace(/>/g,`&gt;`).replace(/"/g,`&quot;`),_=2e4,v=[[`{message}`,`HR's message (required)`],[`{name}`,`the applicant's name`],[`{position}`,`the position`],[`{appliedOn}`,`the date they applied`],[`{signatureCard}`,`the signature card picture`]],y=`<div style="background:#f1f4f9;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#1c2430">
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
</div>`;function b(e){let t=String(e||``);return/\{message\}/i.test(t)?t.length>2e4?`The design is too long (${_} characters at most).`:``:`The design needs {message}, where the message goes.`}var x=e=>e&&!b(e)?e:y,S=e=>{let t=e?.toDate?e.toDate():e;return t instanceof Date&&!Number.isNaN(t.getTime())?t.toLocaleDateString(`en-GB`,{day:`numeric`,month:`long`,year:`numeric`,timeZone:`Asia/Kuala_Lumpur`}):`-`};function C(e,{design:t,who:n={},withCard:r=!1}={}){let i={message:String(e).split(/\n{2,}/).map(e=>`<p style="margin:0 0 16px">${g(e).replace(/\n/g,`<br>`)}</p>`).join(``),name:g(d(n.name)||`Applicant`),position:g(d(n.position)||`-`),appliedon:S(n.receivedAt),signaturecard:r?`<img src="cid:card" alt="Widebed HR contact card" width="480" style="display:block;width:100%;max-width:480px;height:auto;margin-top:24px;border:0">`:``};return x(t).replace(/\{(message|name|position|appliedOn|signatureCard)\}/gi,(e,t)=>i[t.toLowerCase()])}var w=e=>/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(String(e||``).trim());export{u as a,b as c,h as d,w as f,l as i,C as l,_ as n,m as o,s as p,v as r,y as s,c as t,p as u};