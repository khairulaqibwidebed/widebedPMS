# Tutorial Guide progress: Firestore rule to paste (18 Dec 2026)

## Why
Tutorial Guide progress is already written to Firestore by the app (`tutorialProgress/{uid}`), but the live rules
have no match for it, so Firestore refuses every read and write and progress stays in one browser only. That is why a
new tab, an incognito window or another PC on the same account shows 0 done.

## What it allows
- Each person reads and writes only their own document, `tutorialProgress/{their uid}`.
- Only two fields: `items` (one entry per tutorial, at most 200) and `updatedAt`.
- Never deleted from the browser. Nobody else (not even Directors) reads it.

## 1. Add this to the header notes (top of firebase/firestore.rules, above Draft 1.65)

```
// Draft 1.66, 18 Dec 2026: tutorialProgress/{uid}: Tutorial Guide progress, each person reads and writes their own.
```

## 2. Paste this block

Put it right after the `onboardingProgress/{uid}` block (in the "HR: SOPs, Playbook, onboarding, complaints" section):

```
    // Draft 1.66: Tutorial Guide progress (lib/tutorial-progress.js). Each person their own only.
    match /tutorialProgress/{uid} {
      allow read: if signedIn() && request.auth.uid == uid;
      allow create, update: if anyStaff() && request.auth.uid == uid
        && newKeysOnly(['items', 'updatedAt']) && nd().items is map && nd().items.size() <= 200;
      allow delete: if false;
    }
```

It uses only helpers that already exist (`signedIn`, `anyStaff`, `newKeysOnly`, `nd`) and adds a few hundred bytes,
well under the 256,000-byte compiled limit.

## 3. After publishing
Open the Tutorial Guide in the browser that has your progress (the normal one showing 4 done). It sends that
progress up to Firestore once. Then any tab, incognito window or PC signed in to the same account shows the same.
