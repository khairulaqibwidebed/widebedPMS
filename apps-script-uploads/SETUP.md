# Uploads on the company Drive: setup steps

All PMS uploads except Agreements (SOPs, Issues, Expenses, Offline Payments, Utility Bills, Owner Leads, Announcements,
Owner Payments) go through `api/drive.js` on Vercel. This small Apps Script lets that function use the **company Google
account**. It is a separate project from Neo's Agreements script (see `SETUP.md`), set up the same way.

Do steps 1 to 3 signed in as the company account (support@widebed.com).

## 1. Make the folder
In the company Drive, create **Widebed PMS Files** (not the Agreements folder). Copy its ID, the part after `/folders/`.
The function makes the page folders inside it (Issues, Expenses, HR SOPs ...) when they are first needed.

## 2. Create the Apps Script
1. <https://script.google.com> > **New project**, named *Widebed PMS Uploads*.
2. Replace `Code.gs` with `apps-script-uploads/Code.gs`.
3. Project Settings > tick **Show "appsscript.json" manifest file**, then replace it with `apps-script-uploads/appsscript.json`.
4. Project Settings > **Script properties**, add two:
   - `ROOT_FOLDER_ID` = the folder ID from step 1
   - `PMS_KEY` = a long random password (30+ characters, letters and numbers). Keep it; it goes into Vercel too.
5. In the editor, choose **authorize** at the top and press **Run**. Approve the Drive permission. The log shows the folder name.

## 3. Deploy it
**Deploy > New deployment > Web app**, Execute as **Me**, Who has access **Anyone**. Deploy and copy the URL (ends in `/exec`).
After changing `Code.gs` later: Manage deployments > Edit > Version: New version, so the URL stays the same.

## 4. Connect the PMS
1. Vercel > Settings > Environment Variables (Production and Preview):
   - `DRIVE_SCRIPT_URL` = the `/exec` URL
   - `DRIVE_SCRIPT_KEY` = the same value as `PMS_KEY`
   When these are set, `GOOGLE_OAUTH_*` and `DRIVE_ROOT_FOLDER_ID` are no longer used. Delete them once uploads work.
2. Add the same two lines to `vercel-drive.env.local` for `npm run dev`, and restart it.
3. Redeploy on Vercel.

## 5. Files uploaded before the switch
They stay in the old personal Drive and the PMS still points at them by ID. From that account, share the old root
folder with support@widebed.com as **Editor** so they still open in the PMS, or move them into the new folder.

## Check
Upload a photo on an Issue: it appears in *Widebed PMS Files > Issues > <month>*. Open an older upload: it still loads.

## HR's Drive (staff complaint documents)
Documents added to staff complaints go to **HR's own Google account**, not the company Drive. Same script, separate copy:
1. Signed in as HR's account: make a folder (e.g. *PMS Staff Complaints*), then a new Apps Script project with the same
   `Code.gs` and `appsscript.json`. Script properties: `ROOT_FOLDER_ID` = that folder, `PMS_KEY` = its own long password.
   Run **authorize**, then deploy as a Web app (Me / Anyone). If uploads say "Google Drive API has not been used in project ...":
   in the editor, Services (+) > Drive API > Add (the manifest above already lists it), then run authorize again.
2. Vercel (Production and Preview) and `vercel-drive.env.local`:
   - `DRIVE_HR_SCRIPT_URL` = HR's `/exec` URL
   - `DRIVE_HR_SCRIPT_KEY` = HR's `PMS_KEY`
3. Firestore rules Draft 0.49 (complaints/{id}/docs) must be published. Director complaint files go in the same Drive, folder *Director Complaints*.
Folders are named by the complaint ref only (e.g. `SC-0013 (ab12c)`), never the sender. Only HR and the complaint's sender can
open the files in the PMS; nothing is removed.

## Accounting's Drive (14 Dec 2026)
These uploads go to a folder in the **Accounting account's own Drive**: Offline Payments (including receipts tenants upload
on the portal), Expenses, Owner Payments, Claims (receipts and payslips) and Agent Commission Payments. Utility Bills and
the cleaning folders stay on the company Drive. Until `DRIVE_FINANCE_SCRIPT_URL` is set, nothing changes.
Testing and live use the **same folder** (they share one database).
The PMS and the portal **read** these areas from both this folder and the company Drive, and upload only to this folder, so
files from before the switch stay where they are.

### Set up
1. Signed in as the Accounting account: make a folder (e.g. *PMS*) and copy its ID.
2. New Apps Script project with `Code.finance.gs` (pasted into `Code.gs`) and this manifest without the `script.send_mail`
   line. Script properties, names exactly: `ROOT_FOLDER_ID` = that folder, `PMS_KEY` = 30+ random characters. Run
   **authorize**, then deploy as a Web app (Me / Anyone).
3. Vercel, both projects (PMS and Owner Portal): `DRIVE_FINANCE_SCRIPT_URL` and `DRIVE_FINANCE_SCRIPT_KEY`, then redeploy.
   **Preview** first. For `npm run dev`, the same two lines go in `vercel-drive.env.local` (PMS) and the Owner Portal's `.env.local`.

### Go live
1. Release the code to `main` (both projects), then add the two variables to **Production** and redeploy.
2. No folders are moved.
3. Do **not** share the Accounting folder with support@: it must not see new files (old ones on the company Drive it can
   still see). Staff view files inside the PMS.

## Emails for job applications
Two different emails, from two different Google accounts. Both use the new `Code.gs` and `appsscript.json` in this folder (the manifest
gains the `script.send_mail` permission), so update both scripts, run **authorize** once in each (it asks for the new permission),
and deploy a new version: Deploy > Manage deployments > Edit > Version: **New version** (the URL stays the same). Then redeploy on Vercel.

**1. A note to HR when someone applies (from the company account, support@widebed.com, to hr@widebed.com).** Only the reference, the
position and a link into the PMS: no name, phone, IC or files, so no applicant data travels by email. Sent by the company script
(`DRIVE_SCRIPT_URL` and `DRIVE_SCRIPT_KEY`; if only HR's script is connected, HR's sends it).
- Company script > Project Settings > Script properties: add `NOTIFY_TO` = `hr@widebed.com` (more addresses separated by commas).
- The addresses live in the script, not in the PMS, so the key alone can never send mail to anyone else.
- Optional on Vercel: `APPLY_SITE_URL` = the address used in the link (default `https://widebed-pms.vercel.app`).

**2. A rejection email to the applicant (from HR's account, hr@widebed.com).** Sent when HR rejects an application and ticks
"Send the applicant a rejection email" in the Reject popup. HR changes the subject and message in the PMS: HR > Applications >
Email settings (saved in `applicationSettings/rejectEmail`, rules Draft 1.53). It is sent by HR's script (`DRIVE_HR_SCRIPT_URL` and
`DRIVE_HR_SCRIPT_KEY`), with no extra property to set.
- The server sends it only to the address on that application, only while the application is rejected, and once for each rejection.
- HR's script refuses to send more than 60 applicant emails a day.
- The reason HR picks for the rejection is never put in the email.
- The email is a simple designed message with an optional signature card (a picture HR uploads in Email settings; rules Draft 1.54).
  HR's script needs the `Code.gs` from this version (it reports itself as "mail-3" in "Check the connections"); an older one still sends plain text.

If a script is not updated or `NOTIFY_TO` is empty, the application is still saved and HR still gets the bell notification; for the
note to HR the failure only shows in the Vercel log, and for the rejection email the page says the email was not sent.
Limits: about 100 emails a day on a normal Gmail account and 1,500 on Workspace.
