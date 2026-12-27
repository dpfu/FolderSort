# Releasing Folder Sort

## Version policy

The application version comes from `package.json` and appears in Help on the project screen and in the workspace. Keep both root version entries in `package-lock.json` in sync. A local candidate carries the target version and an **Unreleased** changelog heading until publication is approved. Check the [live manifest](https://dpfu.github.io/FolderSort/site-manifest.json) for the exact published revision. The old 0.1.0 package number covered several builds.

- Use a patch such as `0.2.1` for corrective releases. Use a minor such as `0.3.0` for a new workflow or a deliberate output format change. Explain changes to existing workflows and outputs in the release notes.
- Use a suffix such as `0.3.0-beta.1` for an explicitly distributed trial. Test it on an isolated origin with disposable data. Keep the production origin stable.
- Reserve `1.0.0` for the [validated research milestone](ROADMAP.md). For each public release, record a dated changelog entry, a `vX.Y.Z` tag and a GitHub Release pointing to the verified commit.

### Compatibility order

1. **Browser projects come first.** Preserve the origin, IndexedDB contents, local IDs, originals, folder tree, assignments, staging and positions. Preserve saved views and preferences where possible. Never use a storage reset as an upgrade. For a schema change, design and test a migration, interruption recovery and a compatible fallback before publishing.
2. **Saved files are portable copies.** Keep older imports working where practical. Validate before committing a restore. Unsupported or corrupt files must leave current projects intact. Reopening a file creates fresh local IDs.
3. **Research outputs can evolve.** Document changed fields and their meaning in the README and changelog. Keep a single assignments CSV. Compare IDs only within the same local project.

Number each format independently. In 0.4.3 IndexedDB `sortboard-image-library-minimal` remains at 2, the project manifest at 2 and its optional workspace at 1. The Pages manifest has its own schema and content hash.

## Prepare and verify locally

Review the diff from the published commit, including the Pages workflow and manifest generator. Update the changelog with each push. Set the target version, check both Help views and run the following from the candidate checkout with Node 22.12 or newer, Python 3 and an unused local port.

```sh
npm ci
npx playwright install chromium firefox webkit
npm test
npm run build
export PLAYWRIGHT_PORT=44961 PLAYWRIGHT_SERVER=preview
npx playwright test e2e/stash-workflow.spec.ts --project=chromium --grep 'touch can take the top image'
npm run test:e2e
npx playwright test e2e/arrange.spec.ts
npx playwright test e2e/path-recovery.spec.ts e2e/transfer-integrity.spec.ts e2e/preview-health.spec.ts e2e/save-project.spec.ts
```

Read the live manifest and confirm the full revision against the intended baseline. Replace the example below when Pages changes. Build with the production base path **after** the root-path browser tests.

```sh
baseline=1adb89ea3e47a50b8acc744952af55cef8f94b09
npm run build -- --base /FolderSort/
npm run test:upgrade -- "$baseline"
```

The upgrade test downloads the published manifest and checks the revision, file sizes and SHA-256 digests. To reuse a local copy with the same directory layout, run `npm run test:upgrade -- "$baseline" dist /path/to/mirror`. Stop on any mismatch. Each engine runs the published files and then the candidate at the same isolated HTTPS address in a disposable profile. No real browser projects are read.

The old app imports two synthetic projects and moves a folder tile. The test switches the served build and reloads in place. It compares records, original bytes, the active project, folder relationships, assignments, image and folder positions and a browser preference, saves the active project, reloads and switches projects. Derived preview data is excluded. Extend the fixtures and assertions before changing the schema or doing an intentional repair. Also test repair cases separately, including collisions, corrupt input and missing originals.

### Interface review

For workspace changes, use the [interface principles](docs/WORKFLOW.md#interface-principles) alongside the storage checks. Compare the same synthetic board before preview, after confirmation, after Undo and after reload. Check which items are visible as well as which positions were saved. Record any deliberate camera change separately from a change to the arrangement.

The [0.5.0 release plan](docs/RELEASE_0.5.0.md#build-and-verification-order) adds checks for manual and assisted naming, rollback, visual continuity and existing browser projects. Distinguish mocked inference from real model results and touch emulation from physical device checks.

### Candidate and regression checks

For 0.4.3, repeat the [two 0.4.2 reproductions](docs/RELEASE_0.5.0.md#before-05--keep-the-board-predictable) at 1024, 1280 and 1440 px. Check related placement beside a clear reference and below obstructed images or folders. Drag back onto occupied space, confirm the warning, change a checkbox in Review and verify that stale consent cannot commit. Confirm that Move below retains the chosen subset.

Pan away before Undo. Check exact restored coordinates and unchanged zoom, then return to the previous view. Reveal a mixed selection without adding an Undo entry. Undo a removal from another board and confirm that the board changes only when requested. Verify Download project copy and Export separately. Rehearse upgrades from the published build, including the 0.4.2 changes if that candidate was skipped.

Retain the 0.4.2 checks. Use disposable profiles and synthetic originals. Run the new workflows in all three engines.

```sh
npx playwright test e2e/in-place-add.spec.ts e2e/sorting-paths.spec.ts e2e/board-starter.spec.ts e2e/board-suggestions.spec.ts
```

- Skip the first photo in each of six batches of three. Check the same starting column each time, twelve placements, then ten after Undo and reload. Repeat with a manually moved preview and with related suggestions.
- At 1280 by 800 and 100% zoom, change the random sample count from 3 to 12 to 24 and back to 3. Expect the original scale, coordinates and retained choices. Repeat with manual zoom and pan and check that the camera respects both.
- Drag **Move sample** across the left edge threshold in both directions. Check that the handle stays under the pointer while there is room. Check touch cancellation and keyboard movement.
- Place six batches of three. Check eighteen distinct positions and stable zoom after the first two batches. Undo and reload should retain the first fifteen. Check a laptop and a landscape tablet. Rotate with the preview open. The camera may move, but the proposed coordinates must remain unchanged.
- Drag a sample, skip a photo, and place the remainder. Check that the next row follows that location. Pan and use **Bring sample here**. Check collisions with earlier images and folder tiles, cancellation, manual zoom and keyboard movement.
- Try all three starting actions, cancel before adding, then reopen each action on Staging. Verify filters, original positions and the absence of a repeated welcome after Undo and reload.
- Select several images. Request Color and Subject separately. Check that the selected examples stay on the board, missing references are reported and only eligible candidates appear. The automated Subject checks use controlled inference.
- Review a large draft on a narrow board. Change a checkbox, return to the board, confirm the subset and undo. At the right edge, check automatic reveal, Escape and a deliberate manual pan. Repeat on a physical touch device.
- Observe manual and assisted passes with researchers before deciding to publish. Verify the count and destination they predict against the actual result.

Retain the 0.3.2 checks when changing storage or interaction.

- Simulate a read failure after a successful rename and after Undo. Check the persisted name and the history after each operation. Reject concurrent renames to the same path and an import into a deleted folder.
- Select an image from a filtered browser, choose **View image** and advance. Confirm that the counter and next filename follow the filter. Press Escape inside a move dialog with a button focused.
- Check **New folder** at 640 by 360 and the project **Export** menu at 460 pixels wide. Verify that controls remain reachable with touch.

Retain the 0.3.1 recovery checks when changing storage or placement.

- Select a parent containing two backups with identical relative image paths and different equal-size bytes. Expect a refusal and an unchanged active project. Open one directory separately and compare its original bytes.
- Check that a nested `_unassigned` cannot move to Staging. Restore an older project with that top-level name and verify its hierarchy and original bytes after another save and import.
- Give a folder 400 images. Place 200 at x = 32 and y = 227 + 428i for i from 0 to 199. Leave the other half unplaced. Open it at 390 px wide on 0.3.0 and save a copy. Upgrade in place, then separately import that saved copy. Check 400 distinct in-range positions on opening the board, all original bytes, all assignments and every previously valid position. Verify existing browser IDs before importing a new copy.
- Arrange staged photos in one tab, assign one to a folder in another and try Undo in the first. Check that the warning appears and every stored placement remains as it was after the assignment.

Record the baseline, candidate commit, results, warnings and untested environments. If inference changes, include the [opt-in model check](docs/WORKFLOW.md#folder-naming-and-image-similarity). Validate device-specific fixes on the affected hardware. Stop for unexpected data changes or failed checks.

After creating a clean local checkpoint, rehearse the Pages manifest step on its production build. Verify the revision and the file list against the build.

```sh
git status --short
GITHUB_REPOSITORY=dpfu/FolderSort GITHUB_SHA="$(git rev-parse HEAD)" python3 scripts/pages-manifest.py dist
```

## Publish only with approval

1. Review the local checkpoint and obtain approval for integration. Reconcile with current `main`, date the changelog for the release and repeat the checks on the final commit. Refresh the baseline if Pages changed.
2. **A push to main or a manual run of Test and publish can deploy Pages.** Obtain approval for the push and deployment first. The workflow tests Chromium, builds with `/FolderSort/` and generates `site-manifest.json` before uploading. The three-engine upgrade rehearsal is a local release check.
3. Confirm the deployment succeeded, verify the live manifest revision and asset hashes, and smoke-test Help, reopening and saving in a disposable profile. With approval, tag that exact commit and publish the GitHub Release with changes, compatibility notes and known limits.
4. If verification fails, pause distribution. Preserve browser data and diagnose with a copy. Redeploy a known good build only if it can read the current storage safely and deployment is approved. Otherwise prepare a forward fix and rehearse it against the affected build. Never ask users to clear site data to recover.
