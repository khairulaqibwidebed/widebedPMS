// Widebed PMS Uploads (11 Nov 2026). Runs under the company Google account (support@widebed.com), deployed like
// Neo's Agreements script but kept as its own project so the two never mix.
//
// The PMS server (Vercel, api/drive.js) calls this to get a short-lived Google Drive access token for this account,
// plus the uploads folder ID. The server then does the uploads, lists and downloads itself, exactly as before.
// Only the server knows PMS_KEY, and the server only acts for signed-in PMS staff.
//
// Script properties (Project Settings > Script properties):
//   ROOT_FOLDER_ID = the "Widebed PMS Files" folder in the company Drive (not the Agreements folder)
//   PMS_KEY        = a long random password; the same value goes in Vercel as DRIVE_SCRIPT_KEY
//   NOTIFY_TO      = (HR's copy only, optional) the addresses that get the "new job application" email, separated by commas.
//                    The addresses live here, not in the PMS, so the key alone can never send mail to anyone else.

function doPost(e) {
  var out;
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var props = PropertiesService.getScriptProperties();
    var key = props.getProperty('PMS_KEY');
    if (!key || key.length < 20 || body.key !== key) {
      console.log('Key refused. Stored key: ' + (key ? key.length + ' characters' : 'none') + '. Key sent: ' + String(body.key || '').length + ' characters. Same apart from spaces: ' + (!!key && String(body.key || '').trim() === key.trim()));
      throw new Error('Not allowed.');
    }
    if (body.action === 'mail') {
      // One email to the NOTIFY_TO addresses: a subject and some plain text, nothing else. Sent from this Google account.
      var to = props.getProperty('NOTIFY_TO') || '';
      if (!to) throw new Error('NOTIFY_TO is not set in the script properties.');
      var subject = String(body.subject || '').replace(/[\r\n]+/g, ' ').slice(0, 150);
      var text = String(body.text || '').slice(0, 2000);
      if (!subject || !text) throw new Error('Nothing to send.');
      MailApp.sendEmail({ to: to, subject: subject, body: text, name: 'Widebed PMS' });
      out = { ok: true };
    } else if (body.action === 'staffMail') {
      // A maintenance ticket: To the people on it, CC the property's other Maintenance staff (api/issue-mail.js picks them)
      var list = function (v) { return (Array.isArray(v) ? v : []).map(function (a) { return String(a).trim(); }).filter(function (a) { return /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(a); }).slice(0, 30); };
      var sTo = list(body.to), sCc = list(body.cc);
      var sSubj = String(body.subject || '').replace(/[\r\n]+/g, ' ').slice(0, 150);
      var sText = String(body.text || '').slice(0, 5000);
      if (!sTo.length || !sSubj || !sText) throw new Error('Nothing to send.');
      // A daily cap, so a leaked key cannot be used to send a flood of mail from this account
      var sDay = Utilities.formatDate(new Date(), 'Asia/Kuala_Lumpur', 'yyyyMMdd');
      var sRec = JSON.parse(props.getProperty('STAFF_MAIL') || '{}');
      var sUsed = sRec.day === sDay ? Number(sRec.n) || 0 : 0;
      if (sUsed >= 150) throw new Error('The limit of 150 ticket emails a day is used up.');
      var out2 = { to: sTo.join(','), subject: sSubj, body: sText, name: 'Widebed PMS' };
      if (sCc.length) out2.cc = sCc.join(',');
      MailApp.sendEmail(out2);
      props.setProperty('STAFF_MAIL', JSON.stringify({ day: sDay, n: sUsed + 1 }));
      out = { ok: true };
    } else if (body.action === 'ping') {
      // Used by HR > Applications > Email settings > "Check the connections". Only answers when the key is right; shows no secret.
      var info = { ok: true, version: 'mail-3', project: ScriptApp.getScriptId().slice(0, 6) + '...', notifyTo: !!props.getProperty('NOTIFY_TO'), driveFolder: !!props.getProperty('ROOT_FOLDER_ID') };
      try { info.account = Session.getEffectiveUser().getEmail(); } catch (accErr) { info.account = ''; }
      try { info.mailLeft = MailApp.getRemainingDailyQuota(); } catch (mailErr) { info.mailError = String((mailErr && mailErr.message) || mailErr).slice(0, 160); }
      out = info;
    } else if (body.action === 'applicantMail') {
      // One email to ONE applicant, from this account (HR's). The PMS only asks for it when HR rejects an application and ticks the box.
      var addr = String(body.to || '').trim();
      if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(addr)) throw new Error('That is not one email address.');
      var subj = String(body.subject || '').replace(/[\r\n]+/g, ' ').slice(0, 150);
      var msg = String(body.text || '').slice(0, 3000);
      if (!subj || !msg) throw new Error('Nothing to send.');
      // A daily cap, so a leaked key cannot be used to send a flood of mail from this account
      var day = Utilities.formatDate(new Date(), 'Asia/Kuala_Lumpur', 'yyyyMMdd');
      var rec = JSON.parse(props.getProperty('APPLICANT_MAIL') || '{}');
      var used = rec.day === day ? Number(rec.n) || 0 : 0;
      if (used >= 60) throw new Error('The limit of 60 applicant emails a day is used up.');
      // The designed version, with the signature card attached inside the email (so it shows without being downloaded)
      var mail = { to: addr, subject: subj, body: msg, name: 'Widebed HR' };
      var html = String(body.html || '').slice(0, 30000);
      if (html) mail.htmlBody = html;
      var img = body.image;
      if (html && img && /^image\/(jpeg|png)$/.test(img.type) && String(img.data || '').length <= 400000) {
        mail.inlineImages = { card: Utilities.newBlob(Utilities.base64Decode(img.data), img.type, 'signature') };
      }
      MailApp.sendEmail(mail);
      props.setProperty('APPLICANT_MAIL', JSON.stringify({ day: day, n: used + 1 }));
      out = { ok: true };
    } else if (body.action === 'portalMail') {
      // One email to ONE owner: the Owner Portal's "set your password" email (its api/register.js, 23 Dec 2026)
      var pTo = String(body.to || '').trim();
      if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(pTo)) throw new Error('That is not one email address.');
      var pSubj = String(body.subject || '').replace(/[\r\n]+/g, ' ').slice(0, 150);
      var pText = String(body.text || '').slice(0, 2000);
      if (!pSubj || !pText) throw new Error('Nothing to send.');
      var pDay = Utilities.formatDate(new Date(), 'Asia/Kuala_Lumpur', 'yyyyMMdd');
      var pRec = JSON.parse(props.getProperty('PORTAL_MAIL') || '{}');
      var pUsed = pRec.day === pDay ? Number(pRec.n) || 0 : 0;
      if (pUsed >= 200) throw new Error('The limit of 200 portal emails a day is used up.');
      var pMail = { to: pTo, subject: pSubj, body: pText, name: 'Widebed', replyTo: 'inquiry@widebed.com' };
      var pHtml = String(body.html || '').slice(0, 20000);
      if (pHtml) pMail.htmlBody = pHtml;
      var pImg = body.image;
      if (pHtml && pImg && pImg.type === 'image/png' && String(pImg.data || '').length <= 100000) {
        pMail.inlineImages = { logo: Utilities.newBlob(Utilities.base64Decode(pImg.data), pImg.type, 'logo') };
      }
      MailApp.sendEmail(pMail);
      props.setProperty('PORTAL_MAIL', JSON.stringify({ day: pDay, n: pUsed + 1 }));
      out = { ok: true };
    } else if (body.action === 'token') {
      var root = props.getProperty('ROOT_FOLDER_ID') || '';
      if (!root) throw new Error('ROOT_FOLDER_ID is not set in the script properties.');
      out = { ok: true, token: ScriptApp.getOAuthToken(), rootFolderId: root, expiresIn: 2700 };
    } else {
      throw new Error('Unknown action.');
    }
  } catch (err) {
    out = { ok: false, error: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

// Run this once from the editor (choose "authorize" at the top, press Run) so Google asks for the Drive permission.
// It also checks ROOT_FOLDER_ID points at a real folder.
function authorize() {
  var root = PropertiesService.getScriptProperties().getProperty('ROOT_FOLDER_ID');
  Logger.log(root ? 'Uploads folder: ' + DriveApp.getFolderById(root).getName() : 'ROOT_FOLDER_ID is not set yet.');
  // Reading the mail quota makes Google ask for the permission to send email too (used by the HR copy for new applications)
  Logger.log('Emails left today: ' + MailApp.getRemainingDailyQuota());
}
