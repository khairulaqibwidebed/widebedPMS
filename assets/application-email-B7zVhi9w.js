var e={subject:`Your application to Widebed`,body:`Dear {name},

Thank you for applying for the {position} role at Widebed, and for the time you took to apply.

After careful consideration, we will not be taking your application further at this time.

We wish you all the best.

HR Team
Widebed`},t={subject:150,body:3e3},n=[[`{name}`,`the applicant's name`],[`{position}`,`the position they applied for`]],r=e=>String(e??``).replace(/[\r\n\t]+/g,` `).trim().slice(0,120);function i(e,t={}){return String(e??``).replace(/\{name\}/gi,()=>r(t.name)||`Applicant`).replace(/\{position\}/gi,()=>r(t.position)||`advertised`)}var a=(n,r)=>({subject:i(n?.subject||e.subject,r).replace(/[\r\n]+/g,` `).slice(0,t.subject),text:i(n?.body||e.body,r).slice(0,t.body)}),o=4e5,s=e=>/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(String(e||``).trim());export{a,o as i,t as n,s as o,n as r,e as t};