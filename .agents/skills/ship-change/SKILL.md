---
name: ship-change
description: Finishes a change to the Dream Fit app and gets it safely onto the phone. Use when a feature or fix is ready to test, commit, open as a pull request, merge or publish, or when the phone still shows an old version.
---

# Ship a change

1. `git fetch origin main` and make sure the branch contains `origin/main`. If another change merged first, merge `main` in and take a `VERSION` higher than both.
2. If any file the app loads changed: bump `VERSION` in `sw.js` (`dream-vN` to the next number). New app files are in `SHELL` once.
3. Run `npm test`. All tests must pass. Never skip or weaken a test to get there.
4. Serve the folder and open it at phone width. Check the changed screens, a fresh start, and importing a backup made of invented data. Look for console errors.
5. Read the full diff for personal data. This repo is public.
6. Update `README.md` if behaviour changed.
7. Commit, push the branch and open a pull request into `main`. Say what was not tested on a real phone.
8. **Stop and ask the user before merging.** Merging publishes to the phone.
9. After the merge, wait for the Pages deployment, then check that https://glenjulio3-arch.github.io/dream/sw.js shows the new `VERSION`.
10. Tell the user: open the app and tap **Reload** on the update banner, or More > Check for updates. Never suggest clearing site data.
