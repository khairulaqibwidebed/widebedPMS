# Proposal: QC Site Inspection: PDF preview, save to Drive, history, photo pages

Status: **applied 14 Dec 2026** (approved), with Property PIC and the employee on duty picked from the staff list
(typed names still kept). Records also save `pic` and `picUid`. Upload happens before the ref is taken, so a failed upload
never uses up a QC number (`src/lib/qc-inspections.js`). Not committed; `firestore.rules` not deployed. Builds on the QC Site Inspection page already added on 14 Dec 2026
(`src/pages/HR/QcInspection.vue`, `src/lib/qc-inspection-pdf.js`, tick `qcInspection`).

## What changes for the user

1. **Preview PDF** button: shows the PDF as it is now in the app's viewer (`FileViewer`), even half filled in.
   When the form is complete, the viewer also has **Submit & save to Drive**.
2. **Submit & save to Drive**: makes the PDF, uploads it to Google Drive, adds it to History, and downloads a copy.
   The page shows "Saved to Drive as … · View PDF · Open in Drive".
3. **History tab**: every QC PDF made, newest first: Ref (QC-0001), inspection date, property, visit, score and rating,
   number of photos, **who generated it**, and when. Search by property, ref or name. **Click a row → the PDF opens in the viewer**
   (Download and Open in Drive there).
4. **Photo evidence**: add several photos at once (or drop them). Each photo has its own description / remarks box,
   can be moved up or down and removed. Up to 20 photos. In the PDF they print **after the form pages (page 3/4 onward)
   as a 2-column table: photo on the left, description / remarks on the right**, continuing onto more pages as needed.
   Photos are shrunk in the browser (longest side 1,400 px, JPEG) so the PDF stays small enough to preview from Drive.

Who sees what: unchanged. The page (and its History) is for Directors, HR, and anyone ticked for QC Site Inspection.
Everyone who can open the page sees the whole history.

## Where the files go in Drive

Company Drive, same as other PMS uploads: **Widebed PMS Files › QC Site Inspections › <Month Year> › QC-0003 Teega (<id>) ›
QC Inspection - Teega - 2026-12-14.pdf**. (One folder per inspection, made by the existing `recordFolder`.)

## Files

| File | Change |
|---|---|
| `api/drive.js` | Add `'qc-inspections': 'QC Site Inspections'` to `KINDS` (company Drive). |
| `firestore.rules` | New `qcInspections/{id}` collection and `counters/qcInspections`; add `qcInspection.view` to HR in `presetFor()`. |
| `src/lib/qc-inspection-pdf.js` | Photo evidence pages (`f.photos = [{ bytes, type, remark }]`). |
| `src/lib/qc-inspections.js` | **New**: next ref (counter transaction), save record, load history. |
| `src/pages/HR/QcInspection.vue` | Tabs (New inspection / History), Photo evidence card, Preview PDF, save to Drive, history table, `FileViewer`. |

### `api/drive.js`

```js
const KINDS = { ...,
  'property-photos': 'Property Photos', applications: 'Job Applications', 'check-in': 'Check-in Guides',
  'qc-inspections': 'QC Site Inspections' };   // 14 Dec 2026: QC site inspection PDFs (Staff Center > QC Site Inspection)
```

No `WRITERS` entry: like most areas, any signed-in staff may upload here (people of any role can be ticked for the page).
Opening a file still needs its id, which only the History list (Firestore rules below) gives out.

### `firestore.rules`

```
// Draft x.xx, 14 Dec 2026: Staff Center > QC Site Inspection keeps a record of every PDF made (qcInspections/{id}).
// Read and create: anyone with the qcInspection tick (Directors always). Never changed; Directors may delete.
match /qcInspections/{id} {
  allow read: if can('qcInspection.view');
  allow create: if can('qcInspection.view')
    && request.resource.data.keys().hasOnly(['ref', 'property', 'date', 'visit', 'pct', 'total', 'max', 'rating', 'photos',
         'fileId', 'fileName', 'fileLink', 'folderLink', 'byUid', 'byName', 'createdAt'])
    && request.resource.data.byUid == request.auth.uid
    && request.resource.data.createdAt == request.time
    && request.resource.data.fileId is string && request.resource.data.ref is string;
  allow delete: if isDirector();
}
```

In `match /counters/{name}`, add `qcInspections` to read / create / update: `|| (name == 'qcInspections' && can('qcInspection.view'))`.

In `presetFor()`: `r == 'hr' ? ['playbook.edit', 'sops.edit', 'qcInspection.view', 'split.v2']`
(KEEP IN STEP with `PRESETS.hr` in `lib/access.js`, which already has it).

### Submit, step by step (`QcInspection.vue`)

1. Check the form (same checks as now).
2. `ref = await nextQcRef()`: counters/qcInspections transaction → `QC-0001`, `QC-0002`, …
3. `bytes = await buildQcPdf(...)` (with photos) → `File([bytes], 'QC Inspection - <property> - <date>.pdf')`.
4. `uploadFile('qc-inspections', docId, file, onProgress, '<ref> <property>')` (existing `lib/drive.js`).
5. `setDoc(qcInspections/<docId>, { ref, property, date, visit, pct, total, max, rating, photos, fileId, fileName, fileLink, folderLink, byUid, byName, createdAt: serverTimestamp() })`.
6. Download a copy, show the "Saved" notice, clear the form, add the row to History.

If the Drive upload fails nothing is recorded and the error is shown (the person can still Download from Preview).
On localhost the Drive function doesn't run (as for every other upload), so saving can only be tried on the live or preview site.

### History click

`this.$refs.viewer.open({ id: r.fileId, name: r.fileName, url: r.fileLink, kind: 'qc-inspections', download: true })`
(the same viewer Announcements and Issues use). PDFs over 4 MB can't be previewed in the viewer; the photo shrinking keeps
a 20-photo PDF at about 1–2 MB.

## Checks after applying

- `npm run build`; `npx vitest run`.
- Live/preview site: submit one inspection with photos → the PDF is in Drive under QC Site Inspections, it shows in History
  with your name, clicking it opens the PDF.
- Operations without the tick: no page, and Firestore refuses `qcInspections` reads.
- Deploy the new `firestore.rules` (the History needs them).
