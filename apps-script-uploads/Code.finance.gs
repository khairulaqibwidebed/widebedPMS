// Widebed PMS Finance Uploads (14 Dec 2026). The Accounting account's copy of Code.gs, without the email actions:
// the PMS and the Owner Portal only ask this one for a Drive token.
// Script properties: ROOT_FOLDER_ID = the folder or shared drive that holds "Widebed PMS Files" (live) and "PMS Test"
// (testing); PMS_KEY = 30+ random characters, the same value as DRIVE_FINANCE_SCRIPT_KEY in Vercel.

function doPost(e) {
  var out;
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var props = PropertiesService.getScriptProperties();
    var key = props.getProperty('PMS_KEY');
    if (!key || key.length < 20 || body.key !== key) throw new Error('Not allowed.');
    if (body.action !== 'token') throw new Error('Unknown action.');
    var root = props.getProperty('ROOT_FOLDER_ID') || '';
    if (!root) throw new Error('ROOT_FOLDER_ID is not set in the script properties.');
    out = { ok: true, token: ScriptApp.getOAuthToken(), rootFolderId: root, expiresIn: 2700 };
  } catch (err) {
    out = { ok: false, error: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

// Run once from the editor so Google asks for the Drive permission. It also checks ROOT_FOLDER_ID.
function authorize() {
  var root = PropertiesService.getScriptProperties().getProperty('ROOT_FOLDER_ID');
  Logger.log(root ? 'Uploads folder: ' + DriveApp.getFolderById(root).getName() : 'ROOT_FOLDER_ID is not set yet.');
}
