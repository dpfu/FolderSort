# Changelog

## 0.4.3 / 27 December 2026

- Related suggestions move together below the example when existing work blocks the space to its right. Choose **Move below** or explicitly **Allow overlap** for a conflicting draft.
- Use the selected count to **Show selection**. Undo reveals offscreen results at the same scale and offers **Back to previous view**. For a different board, choose whether to follow the restored items.
- **Saved in this browser** confirms a local board write. **Download project copy** creates a resumable .sortboard file. Export remains separate.
- Includes the 0.4.2 candidate changes below. Storage, saved project and export formats are unchanged.

### 0.4.2 / Included in 0.4.3

- Skipping the first image keeps the next row aligned with the preview. This applies to random samples and related images.
- Reducing the preview count returns toward the opening zoom as space allows. Manual pan and zoom take precedence.
- **Move sample** stays on the same side during a drag. It can switch sides after release to stay on screen.
- Browser storage, saved projects, exports and similarity ranking are unchanged.

## 0.4.1 / 27 December 2026

- Follow rows keeps each random sample together below the previous batch. Drag the sample handle or use the arrow keys. Move the preview before confirming if it overlaps an image or folder.
- Pan and choose **Bring sample here** to work in a different area. The new placement becomes the starting point for the next sample.
- The camera follows the latest preview and its nearby reference or preceding batch. It can zoom out to make room and reframes the open preview when the window changes size. Cancel restores the prior view unless the researcher took over navigation.
- Browser storage, projects, backups, exports and similarity ranking retain their 0.4.0 formats and behavior.

## 0.4.0 / 26 December 2026

- Start from a random sample, pick an example or browse the whole collection. Use **Add images** on Staging to switch later. The first random batch now opens a preview before adding.
- Ask for similar images using one or several selected examples on the same board. Each candidate is compared with its closest selected example.
- Pan to reveal related previews when the batch fits and use fewer columns on narrow boards. Cancelling restores the previous view unless the researcher took over navigation.
- Review crowded previews in a scrollable list. Both views share the same choices. An exclusion applies only to the current batch.
- Keep existing browser projects, storage versions, saved file formats and exports unchanged.

## 0.3.2 / 26 December 2026

- Keep Undo in sync with completed folder edits and image deletions if the view fails to reload. A failed write still leaves the last Undo available. If a change was saved but the view could not refresh, reload before continuing.
- Reject conflicting folder names during concurrent renames. Stop an import if its destination has disappeared. Undoing folder creation now leaves images moved elsewhere in place and reports the conflict. Continue to edit each project in one tab.
- Keep the grabbed point on the image when WebKit shifts a thumbnail during focus.
- Make **View image** follow the filtered image browser order. Escape dismisses the active move dialog without clearing the underlying selection.
- Keep folder creation and project export reachable on small screens. Preserve readable labels in deep folders, respect reduced motion and improve hover contrast.
- Remove obsolete workspace and library styles and redundant browser test helpers. Check rendered card positions, scrolling, virtualized images and the newly restored project in regression tests.
- Browser storage, saved projects and exports retain their formats.

## 0.3.1 / 26 December 2026

- Open one project folder at a time. Folder Sort rejects ambiguous selections and duplicate files before import and looks for originals only inside the chosen backup. If an earlier import mixed two backups, reopen the correct source separately.
- Keep existing top-level `_unassigned` folders readable, including their descendants. Rename a nested folder with this reserved name before moving it to Staging.
- Widen automatic layouts when occupied slots would push images beyond the board limit. Recover earlier overflow positions on opening the board, preserving valid positions and assignments. The same recovery works for saved v2 projects.
- Check every selected image’s stored board and position when arranging images or undoing an arrangement. A conflict cancels the entire operation. Continue to edit each project in one tab.
- Preserve the browser database, project file and export formats.

**Local verification on 26 December 2026.** Both production builds, 306 unit and component tests and 282 Chromium workflows passed. Firefox and WebKit each passed 41 arrangement, recovery, preview and save checks. All three engines upgraded two synthetic projects from the verified 0.3.0 release at `46c849a`. In a separate 400-image example, each engine recovered 133 overflow positions from both an existing browser project and an older backup, retained the other 267 positions and verified the originals. Touch was emulated. Physical devices and real model inference were outside this run.

## 0.3.0 / 26 December 2026

- Select images and folder tiles together using Shift-click, a selection box or taps in Select mode. Selected folders have a check mark and outline. Choose Done to finish tapping and keep the selection.
- Drag a selected image or folder header to move the group on one board. Spacing stays fixed at the board edges. Dropping the group over another folder keeps the existing hierarchy and assignments.
- Apply Row, Column or Collage to mixed selections or several folders. Each folder occupies one full tile. One Undo restores the previous positions.
- Keep image-only commands out of a mixed selection. Normal folder creation exits Select mode so the new folder opens on the next tap.
- Preserve the existing browser database, project file and export formats. A mixed layout checks the stored positions and folder relationships before saving.

**Local verification on 26 December 2026.** Both production builds, 300 unit and component tests and 281 Chromium workflows passed. Chromium, Firefox and WebKit each passed 13 mixed-selection and 15 recovery checks. In each engine, two synthetic browser projects upgraded from the published 0.2.0 files at `c0eb310`. The tests checked the originals, assignments, image positions, a moved folder tile and a browser preference. Touch was emulated. The browser database and preferences have separate storage, so a hard crash between writes remains a limitation.

## 0.2.0 / 26 December 2026

Changes since the published build at `b383a08`. The [release process](RELEASING.md) explains how to check the running version and verify upgrades.

- Continue working with projects in the same browser. Repeated imports and Undo preserve unique paths. Older duplicate paths are recovered on opening, with a notice and the original source paths available in the CSV.
- Save a resumable `.sortboard` file with originals, folder positions, views and shortcuts. Open a file as an independent project. Check ZIP integrity before restoring and keep the active project intact on failure.
- Preserve folder label whitespace and avoid collisions between exported names, including Unicode variants. Export both board PNG views offline after loading the app.
- Find unavailable previews on the project screen and in the image browser. Keep the originals in the project and exports.
- Compare exports from the same project with four additional `assignments.csv` fields, `image_id`, `status`, `folder_id` and `parent_folder_id`. Opening a saved file creates new local IDs. See the [column definitions](README.md#comparing-assignments-over-time).
- Arrange selected images in a row, column or collage with Undo. Improve desktop gestures, folder placement, name validation and transitions between projects.
- Order the image browser by similarity to the open folder. Remove free-text CLIP queries from the preview picker. Filename filtering, image similarity and suggested folder names remain available.
- Show the application version in Help on both screens.

**Local verification on 26 December 2026.** Both production builds, 296 unit and component tests and 268 Chromium workflows passed. A focused set of 15 recovery, preview, export and save checks passed in each of Chromium, Firefox and WebKit. Each engine also upgraded two synthetic projects from the eight verified Pages files at `b383a08` and preserved all eight originals, folder assignments, board positions and the tested browser preference. The upgrade used disposable profiles with CLIP disabled. Real-model inference and physical devices were outside this run.

## Earlier development notes

The entries below describe earlier builds. Features such as free-text search changed during development.

## CLIP memory and interrupted-session recovery

- Replace the newly added 170 MB fp32 text encoder with the matching 43 MB q8 text encoder on the worker CPU. Keep image embeddings, their checkpoint/cache key and image-to-image ranking unchanged. Enabling CLIP still prepares both encoders; total model weights are now about 88 MB, excluding runtime and working memory.
- Encode folder-label prompts individually and serialize inference to bound temporary allocations. Never fall back to the larger fp32 text model.
- Detect a restored tab with an interrupted resident-model session and wait for Retry in project settings. Keep ordinary sorting and cached image ranking available, without deleting projects, layouts, originals or saved image vectors. Normal reloads and worker disposal clear the marker.
- Verify actual model loading, cat-image text search, full-vocabulary folder naming and repeated search in desktop WebKit and Chromium. Both requested the quantized text weights and retained the existing image cache key. Physical iPhone memory limits have not been reproduced locally.
- Verification: build, 161 unit/component tests, 13 focused Chromium workflows and four persistent-profile WebKit workflows passed, including interrupted-session recovery, explicit Retry, normal reload, saved-vector reuse and unchanged board coordinates.

## Text search and folder naming

- Enabling CLIP in an active project prepares both matching MobileCLIP-S0 fp32 encoders and caches downloads in the browser, including before images are imported. Disabling releases the worker; saved image embeddings remain reusable.
- The selected-image preview picker offers Text search. Search text stays local; results use existing image embeddings, unsorted candidates and the same anchored, draggable, in-place acceptance. Debounced queries discard late responses and never change assignments or the camera.
- Keep the naming panel compact: no explanatory footer below the suggested names.
- Synchronize saved image embeddings into an already-preloaded worker when a project loads, so restored projects can immediately search and suggest names without re-indexing.
- Board-created folders start as Untitled folder without an input taking focus. First entry offers three vocabulary-based name suggestions from all readable images in the folder branch. Arrow keys choose; typing edits; Enter saves; Escape keeps it untitled. The title reopens the prompt. Explicitly named folders do not prompt.
- Optional naming metadata round-trips in existing v2 backups; older backups remain compatible. Undo restores both the prior name and its naming state. Original files, folder exclusivity and existing similarity/sorting algorithms are unchanged.
- Verification: build and 155 unit/component tests passed. All 166 Chromium workflows passed across the full run and focused reruns after updating creation-time naming expectations; the three new flows also passed in Firefox and persistent-profile WebKit (six checks). A manual local check loaded the actual models on an empty project, ranked cat photos first for “cats”, accepted their exact preview positions, suggested Cats/Animals/Cooperation for their folder and saved with Enter.

## In-place preview intake

- Related-image drafts now start to the right of their source in three fixed columns. Quantity changes keep the existing slots; overlaps are allowed and neither existing objects nor the camera move automatically.
- A small grip moves the entire uncommitted batch and its toolbar, including at zoomed views and viewport edges. Arrow keys also move the draft. Acceptance saves those exact coordinates with the existing settle animation.
- Successive accepted batches for the same source and board continue below the previous batch, including a manually moved draft. This is session-only placement memory; cancellation does not advance it and Undo excludes undone batches.
- Compact related controls use **+ Add 3**, without the other-folder checkbox. Suggestions use unsorted images only, preserving assignments in other folders. The random preview action also uses **+ Add 3**. Similarity algorithms, project storage and archive/export formats are unchanged.

- Random and related-image previews share one lightly tinted dashed frame. Accepting fades that frame away in 220 ms while the new photos lift 2 px and settle at their unchanged preview coordinates. Existing objects and the camera stay fixed; reduced motion skips both effects.
- Selected-image +/− controls flip left near the board's right edge and stay within its visible area, without moving the image or camera.
- Tightened new intake drafts: 6 px shared-frame padding, 12 px grid gaps, 4 px toolbar padding and 32 px desktop controls; touch controls remain 44 px. Existing board positions are unchanged.

- Staging's random + now previews a batch before adding it; adjust the count, refresh or dismiss without changing the project.
- Random and related-image drafts accept exactly where previewed. Overlaps are allowed, with no automatic camera adjustment or movement of existing images/folders.
- Accepted photos make a short in-place settle, respect reduced motion, remain immediately draggable and appear above earlier images. Paired minus and Undo retain originals and positions.


## 2026-11-05

### Fresh-project workflow checks

- Distinguish a filtered-out waiting queue (No matching images, with Reset filters) from an exhausted queue (No waiting images). Match the accessible label to the visible state.
- Keep later random batches clear of existing images and folder tiles. When the visible area is full, extend the layout and frame the batch; retain previous positions and Undo.
- Restore the saved image MIME type when importing ZIPs, so SVG originals and regenerated thumbnails remain readable. Recover older untyped restored assets when reading them, without rewriting their bytes or changing backup formats.
- Manually checked a fresh port with 18 mixed-aspect SVG images: import, batch intake, single/group dragging, removal/Undo, subject/color previews, large quantities, filtering/reset, nested folder creation/removal, rename, duplicate import, sorted ZIP export and backup restore. The sorted ZIP contains each original exactly once.
- Verification: production build, 147 unit/component tests, 20 focused Chromium workflows and nine WebKit checks passed. The publishing workflow runs the complete Chromium suite before deployment.


### Related-image previews on the board

- The selected image’s + opens a group of dashed previews beside it, with compact method, quantity and acceptance controls. Choose Subject or Color and 1–12 images, starting at 3.
- Add these images to Staging or move them into the open folder at their exact preview coordinates. Acceptance keeps the camera and photo geometry unchanged. One Undo restores former locations.
- Previewing and dismissal never assign images. Background embedding updates preserve the visible draft; changing selection/layout invalidates it. Staging never suggests duplicates already on its board. Other-folder moves remain explicitly enabled.
- Retain the existing matching algorithms, board-wide Find behavior, project storage and import/export formats.
- Verification: production build, 145 unit/component tests, all 147 Chromium workflows across the full suite and focused reruns, and six WebKit checks in isolated persistent profiles. Placement checks compare saved coordinates and on-screen photo geometry before/after acceptance on desktop and mobile. Manually verified the preview/accept/Undo flow.

## 2026-11-04

### Restore persistent random intake on Staging

- Restore the bright mint Add random images control at the bottom of Staging, with an adjustable batch size starting at 3. Keep it available with selected images and a collapsed browser; hide it inside folders. The centered starter handles the first batch once per project; clearing Staging keeps the bottom control available without repeating the welcome.
- Respect browser filters and queued membership, offer Reset filters, preserve Undo, and reserve room for the control during intake and Fit. Keep image +/− controls and the charcoal/green board distinction.
- Verification: build, 143 unit/component tests and 31 focused Chromium workflows passed, including desktop/mobile batch controls, filters, keyboard focus, removal, Undo and reload.

### Fresh-project workflow review

- Review a new project through import, random/manual intake, single and bulk removal, Undo, folder creation, similar-image additions, empty-folder deletion, reload and sorted export. Check mixed aspect ratios, spaces and accented filenames.
- Keep new similarity matches clear of existing images and subfolder tiles. Extend and frame the layout when the visible area is full; retain memberships, ranking algorithms and Undo behavior.
- Keep the selected image’s bright mint + and − above neighboring folder tiles, while open folder menus stay above the image controls.
- Update browser checks for the collapsed default, compact CLIP menu access and parent navigation that reveals a folder near the viewport edge. Preserve the folder anchor and its initialized layout.
- Check the manual six-image export against the imported bytes: four in the folder, one staged, one waiting, and six CSV records. Preserve project/backup compatibility.
- Verification: production build and 143 unit/component tests passed; all 139 Chromium workflows passed across the full suite and focused reruns, including the crowded-folder and obscured-controls regressions.

### Consistent image controls and distinct Staging canvas

- Keep + and − beside selected images on Staging and inside folders. The similarity trigger stays a + even when its action is finding existing matches; labels continue to describe the action accurately.
- Remove the persistent batch Add control and its reserved Fit space. Retain browser intake and the centred starter on empty Staging; offer the starter again after clearing the board without stealing focus from Undo.
- Give Staging a charcoal dotted canvas and retain green inside folders. Apply the same distinction to board PNGs without changing image exports, memberships or saved project formats.
- Verification: build and 141 unit/component tests passed; 28 focused Chromium workflows passed, including desktop/mobile restart, paired controls, filtering, folder moves, Undo, reload, ZIP export and pixel-checked visible/whole-board PNGs.

### Clear removal actions and a quieter workspace bar

- Replace the stack-return icon with Image minus. Label the toolbar action Remove from staging or Remove from “Folder name”; show it for selections belonging to the current board.
- Pair the contextual similarity + with a large − beside the selected image. One click/tap removes that image from Staging or its named folder and returns it to the unsorted waiting queue. Keep original images and folder containers. One Undo restores membership, stack order and exact positions.
- Make selected counts explicit, group selection actions, give Move and New folder equal weight, remove the leading slash, group Zoom with Fit and label desktop Export. Keep the compact menu reachable on narrow screens.
- Fit reserves space above Staging’s persistent Add control. Similarity previews avoid covering the new +/− pair on phones.
- Keep stored project and backup formats unchanged; preserve the staging-only storage entry point and reject mixed/foreign source-folder removals atomically.
- Verification: build and 141 unit/component tests passed, plus 26 focused Chromium workflows (with layout reruns) and 12 persistent-profile Firefox/WebKit checks. Covered paired and bulk removal, Undo, stack order, reload, named-folder protection and 320–1440 px menu layouts.

### Start with the image browser collapsed

- Start new projects with the image browser collapsed, leaving Staging and its batch-add control visible. Retain saved open/collapsed preferences; Explore images still opens the browser directly.
- Verification: production build and 12 focused desktop/mobile workflows passed; manually checked the first-use layout, saved open preference after reload and direct Explore navigation.

### Staging working board

- Renamed Root to Staging throughout navigation, move destinations, feedback and help.
- Kept random batch intake at the board’s lower edge, available while images are selected or the browser is collapsed. Batch size defaults to 3 and follows browser filters; Reset filters recovers hidden waiting images.
- Added Remove from staging for one or multiple images, plus drag back into the image browser. Images return to the waiting queue; Undo restores the whole batch and its positions. Named folders are untouched.
- Sorted ZIP and directory exports now separate `_Unsorted` (waiting) and `_Staging` (on the working board), with collision-safe named folders and one copy per original.
- Preserved existing project records, saved layouts, analysis, originals and v2 project backup compatibility.
- Verification: production build, 140 unit/component tests and all 134 Chromium workflows across the full suite and focused reruns; six focused workflow checks in persistent Firefox/WebKit profiles. Checked desktop/mobile intake, bulk removal, drag-back, Undo, reload, protected folder contents, ZIP/directory output and export-name collisions.

### Publish the agreed folder terminology

- Publish the previously local terminology pass: Folder / Subfolder, New folder, Move to folder and Open folder across the project screen, board, menus, breadcrumbs, dialogs, drag cues, empty states, errors and help.
- Use natural image/folder counts and name totals including subfolders. Distinguish image movement from folder-tile movement in Undo. Keep Subject similarity / Pattern similarity / Color simple and make Find, Add and Move labels match their action.
- Align browser filters, Locate on board, destination-specific movement and export labels; keep PNG button names consistent with their visible text.
- Preserve existing folder names, exclusive membership, algorithms, identifiers, storage keys, project/JSON/CSV formats and legacy export filenames. Human-readable Markdown and board-image captions use folder terminology.
- Keep extra context-help placements as local drafts; the published info dots remain focused on Order.
- Verification: production build, 136 unit/component tests and all 131 Chromium workflows passed. Checked for obsolete interface labels and manually verified New folder, singular counts, inline naming, entering/returning and the Move to folder chooser.

### Image browser order help

- Add a compact info dot beside the Order selector for every ordering option. Keep explanations short; Subject similarity and Pattern similarity include a quiet Uses reference to MobileCLIP-S0 or pHash.
- Support hover, keyboard focus and touch, with Escape/outside dismissal, reachable external references, viewport-aware placement and reduced motion. Keep the native select and its saved values.
- Use the agreed simple similarity labels and Pixel count; make direction captions follow the reverse-order control. Sort Filename by the filename alone, preserving natural numeric order and stable ties without rewriting original paths or export formats.
- Keep this release focused on image browser ordering. Broader terminology and contextual-help changes remain under review.
- Verification: production build and 136 unit/component tests passed; 15 focused Chromium workflows passed across the initial run and corrected hover-dismissal rerun. Four desktop checks passed in persistent Firefox/WebKit profiles. Manually inspected the built Order selector and compact linked help.

## 2026-11-03

### Move selected images together

- Move the visible selected images together throughout a board drag, keeping their spacing and zoom. Clamp the whole group at the world boundary so individual images cannot bunch up at the edge.
- Commit the dropped layout immediately, removing the delayed catch-up animation. Keep a single saved move and Undo action; moving the pointer only updates the visual preview.
- Freeze the gesture's selection for grouping and stash drops. Clear companion previews on release, rejected drops, Escape, touch cancellation and unmount. Keep the board virtualized and perform frame updates outside React rendering.
- Add a regression that reproduces the former stationary-companion preview, plus lasso, stash drop/Undo, zoom/boundary, cancellation and native touch checks.
- Verification: strict TypeScript/production build, 135 unit/component tests and all 128 Chromium workflows passed. The three group-drag scenarios passed nine repeated Chromium runs and six desktop checks in persistent Firefox and WebKit profiles; the final focused Chromium run also passed after strengthening the boundary-save assertion. Native touch cancellation was checked in Chromium.

## 2026-10-25

### Import recovery and empty-folder clarity

- Check duplicate paths and supported files before creating source-folder stashes. Duplicate-only imports leave the project unchanged; mixed imports introduce stashes only for new originals. Separate duplicate and unsupported-file counts, and extract import planning from the project screen controller.
- Add Show imported images beside the project entry actions. Open just the last imported batch in a temporary, labelled browser view while retaining the current board, memberships and saved filters. Clearing the Imported filter restores the previous browsing context; choosing a new filter explicitly ends the temporary view.
- Distinguish an empty stash from a folder containing only sub-stashes. Remove the inactive Move here button when nothing is selected and reserve stable footer space to keep the grid still during selection.
- Restore keyboard focus to Undo after empty-stash deletion, waiting for saving and menu changes to finish.
- Add storage and desktop regressions for duplicate/mixed imports, source-folder creation, skip counts, original ZIP contents, imported-batch discovery and sorting, filter restoration, stable selection geometry and keyboard recovery.
- Verification: strict TypeScript/production build, 135 unit/component tests and all 125 Chromium workflows passed. The three new desktop flows passed in persistent Firefox and WebKit profiles (six checks). Manual review covered renamed-folder reimport, filtered batch discovery and grouping, empty-stash deletion and keyboard Undo; the exported ZIP contained all 18 byte-identical originals, separate same-named files, the empty child folder and correct CSV paths.

## 2026-10-24

### Keep comparison groups and predictable Undo

- Preserve the entire selected comparison group when adding waiting images or moving a mixed selection into the open stash. Intake changes only missing members; images already there retain their positions and stay selected for the next Stash action.
- Group only the creation form's initial name with stash creation. Later renames, including after accepting or cancelling the default name, receive a separate Undo rename action. Finish the initial naming session explicitly so a remounted tile cannot reopen it. Keep the initial-name commit before empty-stash deletion and correct the saved rename status.
- Explain that Unsorted plus In this folder only has no results inside a stash. Offer Show this stash’s images without changing folder contents, alongside the project-wide Continue with unsorted action. Keep the local filter when showing stash images; clear it only for the explicit global continuation.
- Separate total imported images, images in subfolders and images in the main folder. Exclude unsupported files from these counts and preserve the Keep subfolders / Start fresh choice.
- Add regressions for mixed Root and stash intake, unchanged existing positions, move Undo, repeated renaming and two-step Undo, default-name acceptance/cancellation, local versus global empty-state recovery, and accurate mixed-import counts.
- Verification: strict TypeScript/production build, 133 unit/component tests and all 122 Chromium workflows passed. The three new interaction scenarios also passed in persistent Firefox and WebKit profiles (six checks). Manual review confirmed the 15-image mixed import counts, four-image comparison selection, separate rename Undo and local/global empty-state actions.

### Desktop sorting flow refinements

- Keep stash creation from triggering automatic framing of its temporary layout. Measure placement after saving and browser collapse; minimally reveal new stacks and the stack returned from without rearranging saved anchors. Put Fit directly in the desktop menu bar, keeping compact mobile controls.
- Find Root using either Root or Unsorted in the move chooser, ignoring surrounding spaces and case. Explain unmatched stash searches.
- Keep rename validation and storage errors in the active form. Use stash language, disable empty-name saves, place inline errors above previews, and restore name-field focus after an error. Renaming no longer opens the global board menu or duplicates its error.
- Offer the same Delete empty stash action on a stash tile, inside that stash and in the project list. Keep the centre trash shortcut, atomic empty-only checks and Undo; parents containing even an empty sub-stash cannot be deleted.
- Show removable search/folder filter chips while Filters is closed. Distinguish a sorted matching group from an unmatched search. Continue with unsorted clears the completed selection and restrictive filters while retaining Unsorted. Keep useful board selections, naming their location instead of calling them hidden.
- Avoid duplicating filter chips while the filter form is open. Position the expanded browser directly beneath the menu bar, recovering thumbnail space and reliable double-click inspection on shorter desktop windows.
- Add desktop regressions for repeated creation and return at a smaller viewport, searchable Root moves and Undo, recoverable rename conflicts, empty-only deletion at all entry points and completing a filtered group.
- Verification: strict TypeScript/production build and 133 unit/component tests passed. The full 119-workflow Chromium run passed; all nine desktop continuity flows also passed after the final saved-camera guard. The five new flows passed in persistent Firefox and WebKit profiles (ten checks), with camera reopening/reload rechecked in both. A manual 18-image import/sort run covered duplicate-name recovery and filtered inspection; its ZIP contained 18 byte-identical originals in three folders and 18 CSV records.

### Browser continuity and project stash navigation

- Apply browser filters to random intake and its waiting count. Disable intake for Sorted, stash-only and unmatched views; dismiss the first-use starter when choosing filters, and recheck queued Root membership before adding a batch.
- Make In this folder only use direct folder membership, including images still waiting in Root. Retain the old saved filter preference and rename the placement badge to On board.
- Remember browser order, direction, random sequence and scroll position per project across reopening and reload. Keep scrolling virtualized, save its position after settling, and append new imports without reshuffling existing images. Extract ordering preferences from the workspace.
- Open the selected stash from its name on the project screen. Put Rename in a separate menu and use a focused dialog that retains the parent and displays errors. Prepare the requested board before opening it, retaining saved cameras and image membership.
- Add desktop regressions for filtered batches, waiting Root members, direct versus nested membership, order and scroll restoration, explicit shuffle, project stash navigation and separate renaming.
- Verification: strict TypeScript/production build and 131 unit/component tests passed. All 114 Chromium workflows passed across the full run and focused reruns after updating two legacy Rename tests and framing the deliberate off-screen cancellation grab. The four new flows also passed in persistent Firefox and WebKit profiles (eight checks); the Root filter, disabled filtered intake and project Open/Rename controls were also checked manually.

## 2026-10-23

### A first batch on a blank board

- Following the blank-board direction, stage new unsorted imports in the image browser. Keep existing saved Root layouts and the rule that every stash shows its own direct members. Root additions preserve unsorted membership; moving into a stash still changes its folder.
- Offer one centred starter per project: Let’s start with a number picker (default 3), a small fan of real previews and a clear add action. Use a brief contraction and staggered photo arrival; commit the action immediately and support reduced motion, keyboard controls and skipping.
- Continue random batches in the image-browser footer. Draw distinct, unsorted images not already on Root. Manual selection dismisses the welcome; Undo and reload do not show it again. Keep the first manual drop under the pointer without automatic camera recentering. Keep the compact number field at 16px to prevent Safari focus zoom.
- Persist Root queue state through moves, Undo and project backups. Export includes queued originals. Root similarity adds queued matches first and still never takes images out of stashes. Subscribe the starter previews to their own thumbnail completion events.
- Add unit/storage coverage and desktop/mobile workflows for counts, one-time dismissal, Undo/reload, batching into stashes, similarity, exports and reduced motion. Adapt older layout tests to add their full Root collection explicitly.
- Verification: strict TypeScript/production build and 130 unit/component tests passed. The 104 existing browser workflows passed; all six starter flows passed in Chromium and persistent Firefox/WebKit profiles after correcting the immediate-commit interaction and preview subscription.

### Safer similarity and clearer folder navigation

- On Root, Find similar selects and reveals existing unsorted matches with their reference; it never changes folders, positions or history. In stashes, move only unsorted matches by default. Offer an explicit Include other stashes option, show each preview's current stash, reset the option on navigation and invalidate cached results when the search scope changes.
- Replace a disabled Move here with Show on board for existing folder members. Reveal the selection without moving it, including from the expanded browser. Place browser-created stashes within the current viewport and retain the camera; preserve deliberate drag/drop positions and existing layouts.
- Use search and folder-arrow icons for find and move actions, name the Move here destination, explain Root in navigation and replace Undo removal with a folder-move action. Label export scope as Entire project · images + CSV, show total/unsorted counts and explain `_Unassigned`; name the current board beside PNG exports.
- Correct browser Select all to replace hidden selections with the filtered results, using a single state update rather than one update per image.
- Keep at least one candidate in small Root board-wide searches; show the same reference set in the menu and the matching engine.
- Keep Root's accessible button name concise when showing its explanatory subtitle. Exercise the stash-menu return path explicitly, including camera restoration; this corrects the release check that failed when it used the compact navigation route.
- Add desktop regressions for read-only Root matching, default and explicit similarity scopes, cache refresh and preview origins, exact membership Undo, off-screen reveal, stable stash creation/cameras, and real nested ZIP/CSV exports.
- Verification: strict TypeScript/production build, 125 unit/component tests, all 103 initial Chromium workflows and six focused desktop checks passed. The five initial desktop flows also passed in persistent Firefox and WebKit profiles, including exported originals, CSV paths and saved cameras.

### Every board is a folder

- Make folder membership the single source of truth: Root shows unsorted images and top-level stashes; an open stash shows its direct images and sub-stashes. Adding, dropping or finding similar images moves them into the destination folder and onto the top of its stack.
- Repair older hidden and comparison-only locations once per project, preserving saved assignments, originals, analysis and valid positions. Normalize restored backups and keep folder movement atomic with layout changes.
- Rename browser intake to Move here and mark current-folder members Here. Remove Clear board, Clear sorted images and Remove from board. Dropping into the project-wide browser cancels; Root, parent breadcrumbs and the stash picker are explicit destinations.
- Keep Undo for folder and layout moves, including previous membership, stack order and coordinates. Preserve background analysis while applying and restoring moves.
- Add storage and desktop workflow regressions for membership, legacy repair, similar-image intake, nested parent moves, Undo, reload, folder exports and bounded rendering of a 3,000-image Root.
- Verification: strict TypeScript/production build and 122 unit/component tests passed. All 98 Chromium workflows passed, including a rerun after correcting an obsolete project-return test selector. Check the folder workflows in persistent Firefox and WebKit profiles, including legacy repair, similarity, selected batches, nested Root moves, top-image extraction, keyboard movement and large collections.

### Single workspace menu bar

- Bring the approved Sites layout into the app: one row for the project and stash location, image actions, zoom, Undo, Export and ⋯. Remove the repeated board title and second toolbar, giving the canvas that space.
- Swap Select / New stash for the selected count, Move to stash, Stash selected images and Deselect in a reserved slot. Keep utilities steady, use the folder-plus icon for stash creation, retain highlighted Undo, and put zoom/Fit and direct project exports in their own disclosures. Compact the same bar on phones; keep less frequent actions in ⋯.
- Keep a newly added batch selected for immediate grouping. Centralize Move and Deselect in the bar, retain browser filters and Add to board, restore keyboard focus after intake and selection actions, and return from the expanded browser when creating a stash for inline naming.
- Keep stash assignments, existing layouts, contextual similarity, drag/touch gestures, navigation transitions, history and original-image exports. Extract the selection controls, share zoom controls and make browser expansion a single workspace state.
- Add workflow checks for stable desktop controls, comparison intake followed by stash creation, assignment/Undo, expanded-browser naming, real ZIP contents, reload and keyboard focus. Update existing compact-layout, navigation, gesture and export checks for the new controls.
- Verification: strict TypeScript/production build, 119 unit/component tests and all 89 Chromium workflows passed. The main assignment/export and expanded-browser flows also pass in persistent Firefox and WebKit profiles. A native mobile WebKit flow covers real image intake, Add → Stash, one stable bar, moving, Undo, entry/return, zoom/Fit, sorted ZIP and reload. Fix the cross-browser focus race by waiting for saving and modality to finish before restoring a replaced selection action.

## 2026-10-22

### Compact stash tiles

- Bring the approved Sites design into the app: a colored folder and readable name form the drag header; move Rename and inclusive image totals into the ⋯ menu. Keep direct images and immediate sub-stashes in a slim entry row.
- Replace the footer arrow with a small folder whose front opens on hover or keyboard focus over 150 ms. Remove entry tooltips, enter immediately on touch, and switch icon states without animation for reduced motion.
- Retain top-image extraction, empty-stash deletion, Undo, saved anchors, assignments and navigation zoom. Let parents with only sub-stashes open from their preview area. Match the smaller tile geometry and board PNG presentation.
- Reuse the app's menu dismissal and focus handling; register outside-click listeners only while menus are open.
- Verification: strict TypeScript/production build, 119 unit/component tests and 38 focused Chromium workflows passed. Check the complete compact-tile flow in persistent Firefox and WebKit desktop profiles, plus real image intake and native mobile WebKit taps for Rename, entry, return and reload. The Pages workflow runs the full Chromium suite before publishing.
- The full-suite export check samples the shorter stash's neutral border and the backing below it; retain both checks against colored membership outlines. Reproduce its former background-only threshold locally before updating the geometry-sensitive expectation.


### Stash navigation zoom

- Bring the approved visualization into the workspace: a short 280 ms zoom towards a stash on entry, reversed on return. Keep the menu and Image browser stationary, restore each saved camera and briefly highlight the returned-to stash and current location.
- Isolate motion in a dedicated hook. Animate the viewport without cloning images, changing assignments or writing animation frames to storage. Use a short fade for reduced motion.
- Cancel a pending entry when Back is used, clean up animations on exit, and retain keyboard focus across nested navigation. Keep context actions from applying to the previous stash or interrupting an arriving form during the transition.
- Add navigation checks for saved layouts/cameras, browser filters, empty stashes, interruption, keyboard focus, native phone taps, reduced motion and reload.
- Verification: strict TypeScript/production build and 119 unit/component tests passed. Check navigation in Chromium, Firefox and WebKit, plus real image intake and touch navigation in a persistent mobile WebKit profile. The Pages workflow runs the complete Chromium regression suite before publishing.


### Preserve image proportions while dragging

- Constrain the temporary drag preview's grid tracks to its frame. Portrait photos now fit completely instead of enlarging to the preview width and being clipped into a square.
- Add a native mobile touch regression check for full portrait and landscape images while moving between board and Image browser preview sizes and after release. Confirm that it catches the original clipping before applying the fix.
- Verification: strict TypeScript/production build, 119 unit/component tests and six targeted Chromium workflows passed. A mobile WebKit check against the built app confirms complete portrait and landscape previews without injected styles; the new touch regression fails against the old preview sizing and passes with the fix.

### Simplify workspace status

- Remove the redundant Activity menu and its stretched status dot. Keep CLIP progress and controls in Project settings, accessible from the active content-index badge or the menu.
- Keep board PNG progress, Cancel and error dismissal beside the PNG actions under Export project. Continue surfacing errors in the main menu and preview-analysis notices in the Image browser.
- Verification: strict TypeScript/production build, 119 unit/component tests, 11 targeted Chromium checks and three Firefox checks passed. Inspect 320px, 390px and short landscape menus; check CLIP pause/settings access, large-export cancellation and PNG error dismissal/retry. A mobile WebKit smoke check in a fresh persistent profile confirms the simplified menu and settings/export access.
- Update the older CLIP backup/cache and failed-download workflows to inspect status in Project settings, retaining their original persistence and sorting checks.

### Stash capsule and empty-stash deletion

- Bring the approved prototype into the app: a compact, steady “Create stash” capsule fills left to right during the existing 600 ms hold. Its miniature images align and a check appears when ready; release still creates the stash. Keep finger clearance, reset on cancellation, and avoid per-frame React updates.
- Let new stash previews settle before focusing the inline name. Respect reduced motion and keep batch counts accessible.
- Show a centred trash button only for stashes with no images or sub-stashes. Recheck contents inside an atomic storage transaction; keep originals and image assignments. Restore the container, position and any comparison layout through the existing highlighted Undo control.
- Verification: strict TypeScript/production build, 119 unit/component tests and all 79 Chromium workflows passed, including native touch hold, finger clearance, drag cancellation, empty-stash deletion, Undo and reload. Five focused Firefox workflows passed. Desktop and mobile WebKit smoke checks passed in fresh persistent profiles; this automation build's private contexts cannot store image Blobs. Physical iPhone Safari remains a manual check.

### Stash creation feedback placement

- Position the hold/release cue relative to the touch or mouse contact. Prefer above a finger, reserve extra space for finger occlusion and choose a clear side near edges. Measure the rendered cue before paint so it remains within the workspace, including on smaller screens.
- Keep the existing 600 ms hold and release-to-create behaviour. Check native touch cue visibility and finger clearance alongside quick-overlap, cancellation and stash-creation workflows.

### Board touch navigation

- Add anchored two-finger zoom and pan to the board, with one-finger panning on empty space. Cancel active image and stash drags when a second finger takes over; ignore extra fingers and wait for all contacts to lift before accepting another image drag.
- Handle trackpad pinch/Ctrl-wheel on the board and Safari gesture events. Keep normal wheel scrolling, Fit, zoom buttons and saved per-stash cameras. Coalesce camera changes to animation frames.
- Prevent native pinch magnification within the workspace using scoped touch actions and Safari touch/gesture handling. Keep native image-browser scrolling, retain browser zoom outside the workspace and avoid global viewport restrictions. Use 16px mobile text inputs to reduce focus-triggered Safari zoom.
- Document gesture rules and add native Chromium multi-touch checks for midpoint anchoring, interface stability, extra-finger handling, drag cancellation, scrolling and camera restoration. Check the trackpad path and Safari event fallback across browser engines; these automated checks do not replace a physical iPhone Safari check.
- Verification: strict TypeScript/production build, 114 unit/component tests, the Chromium regression suite and five focused gesture workflows passed. Firefox and WebKit gesture checks pass in persistent profiles, including saved camera recovery and native-page-gesture cleanup after leaving the workspace.

### Mobile image browser

- Orient the collapse/show icon toward the bottom panel on mobile: down to hide, up to reopen. Keep the side-panel orientation on desktop.

### Match the workspace visualization

- Separate visible project/stash breadcrumbs and Undo from board controls. Put the board title, selection, zoom, Fit and Stash together above the canvas; retain parent drop targets, keyboard navigation, compact phone controls and secondary menus. Hide the content-index badge after indexing completes while keeping progress, pause and error states accessible. Keep keyboard focus inside submenus so Escape works after changing menu pages.
- Use the visualization's palette, lighter typography, spacing and wider image browser. Load foundation styles before component styles so legacy rules no longer override the new controls; give native selects consistent styling and a visible chevron. Respect the image viewer’s closed state and capture its opener before child autofocus, preserving focus restoration after review.
- Give browser thumbnails regular landscape slots containing the full image, with short neutral stash captions and full-path tooltips. Remove competing assignment borders and colored label fills. Migrate former default browser sizes while retaining filters and other saved sizing choices.
- Make movable stash stacks more compact, with neutral framing and small color identity marks. Keep direct and inclusive counts. Reframe an existing all-stack board once for the new presentation without moving its objects or changing memberships.
- Preserve the exact grabbed point when dragging from a rectangular browser slot to a square board frame. Arrange and fit a small initial batch when it cannot fit on a narrow canvas or beside existing stacks, rather than covering the images with inaccessible overlaps. Keep existing object positions and assignments intact.
- Match board PNGs to the quieter palette and compact stash previews; preserve full-resolution originals, export bounds and missing-image recovery. Document the visual rules in the workflow specification.
- Verification: strict TypeScript/production build, 112 unit/component tests and 70 Chromium workflows passed. Firefox and WebKit smoke checks cover import, browsing, stash creation and pointer assignment, Undo, clear, reload and sorted ZIP export. Inspect desktop, compact-stash and phone screenshots; check neutral membership captions, image-fit selection outlines, exact drag placement and bounded rendering of 3,000 images. UI inference checks use controlled fixtures.

## 2026-10-21

### Image browser and free board

- Replace the lower pile and separate overview dialog with a project-wide Image browser beside the free board. Keep All / Unsorted / Sorted counts, nested stash and filename filters, ordering, thumbnail sizing and optional one-to-three focus images together. Preserve browser filters across stash navigation; support expansion, collapse and keyboard width adjustment. Use a lower pane on phones.
- Keep original board dragging, hold-to-group, movable stash stacks and top-image extraction. Make selection share image records across browser and board. Keep stash navigation visible during selection; expose Create stash and Fit board directly. Adding for comparison keeps assignment unchanged; clearing keeps originals and stashes.
- Extract selection, navigation, intake, optimistic board actions and a bounded action history from the workspace coordinator. Record ordinary image and stash moves so the next Undo restores the latest edit. Preserve newer analysis when restoring placement; keep the compact Undo highlight after clears. Use the same rename handling in the workspace and project screen.
- Keep thumbnail demand from simultaneous views independent in the shared cache. Bound bulk placement for narrow boards, retain virtualization for 3,000 images and keep arriving image surfaces from intercepting other controls. Remove replaced pile components and their UI-specific tests; retain and adapt current import, storage, similarity, drag, touch, undo and export checks.
- Record the agreed interaction rules, persistence boundaries and user-test acceptance checks in [the workflow specification](docs/WORKFLOW.md), and the extraction boundaries in [the code audit](docs/CODE_AUDIT.md).
- A verification pass reproduced and fixed two more regressions: Undo now restores stash positions in the current workspace after leaving and reopening it; keyboard navigation includes both focus images and the continuous thumbnail grid. Keep independent anchors and project state intact, and verify exact layout recovery after clearing, returning to the project and reloading.
- Verification: strict TypeScript/production build, 108 unit/component tests and 69 Chromium workflows passed. Firefox and WebKit smoke flows cover import, browsing, stash creation and pointer assignment, Undo, clear, reload and sorted ZIP export in persistent profiles. Model inference in UI checks uses controlled fixtures; these checks do not cover the full real-model/device matrix.

## 2026-10-16

### Performance improvements

- Replace per-byte CLIP cache conversion with native base64 and Float32Array views where supported, retaining a portable fallback and validation. Existing saved embeddings and backup bytes stay compatible. In a paired Chromium benchmark of 3,000 vectors, validation improved 24.7× (225.0 → 9.1 ms), decoding 83.4× (191.9 → 2.3 ms), and encoding 51.5× (41.2 → 0.8 ms).
- Keep idle photos out of continuous Motion layout measurement; arm the original drag controls for the active gesture. Keep memoized photo props and event identities stable while handlers read current state.
- Update thumbnails through subscriptions for individual photos and previews. Calculate visible pile slots directly while preserving manual rearrangements and offscreen selections. Reuse occupied stash geometry and image ID lists between interaction frames.
- On the generated 3,000-image fixture, median reload through saved-index status fell from 987.8 to 210.0 ms (4.7×); selection, pile scrolling and board panning use about 2.7–3.3× less main-thread CPU. These are specific measured paths, not a universal 10× claim.
- Keep arriving photo surfaces from intercepting clicks on other images; modifier double-clicks retain selection behaviour. Stabilize overview grid rows when filters are hidden and capture the actual scroll position before closing. Make the CSS-selection browser check work with vendor-prefixed properties.
- Add repeatable browser profiling and paired cache benchmarks, correctness checks for native/fallback cache bytes, targeted thumbnail notifications, visible-slot geometry and current-state callbacks. Record methodology and limits in [the performance report](docs/PERFORMANCE.md). Verification covers 104 unit/component checks, strict TypeScript/build, 78 Chromium workflows and 37 WebKit checks.

### Refactor regression checks

- Fix project refresh ordering across both the project-list read and collection read. Protect optimistic board positions and project settings from stale responses, return no stale collection to callers, and coordinate initial loading with new-project/import refreshes. Verify development Strict Mode startup.
- Restore archive support when the app goes offline before its first backup. Keep `libraryStore` as the public API, move image/stash transactions to `imageStore`, and bundle the archive implementation again. This intentionally gives back the earlier 20% entry-size reduction: the current build is 570.25 kB (179.44 kB gzip), compared with 583.51 kB before the audit. The filename and batch-layout speed improvements remain.
- Compress SVG and other uncompressed image formats in backups and sorted ZIPs; avoid redundant compression for common compressed raster formats. Verify compact SVG backups with HTTP unavailable and byte-identical SVG/PNG originals.
- Reserve `assignments.csv` when naming exported stash folders, in addition to avoiding image/subfolder collisions.
- Abort and drain failed backup image/finalization transactions, including synchronous quota errors. Leave no orphaned originals, image/stash records or incomplete published project; retain the previous active project. Apply the same atomic helper to project creation.
- Keep borrowed comparison images clear when first arranging a stash, preserving their assignment and position.
- Preserve a control already focused during workspace entry instead of overwriting it on the next animation frame.
- Keep pointer focus and browser scroll anchoring from competing with the board camera. Check pickup and release of a partly visible image.
- Wait for Add files to become enabled after project creation in import tests. Make stash browser tests wait for visible selection and an actual drag start before the hold phase; document WebKit automation limits for offline Blob reads.
- Add reproductions for each discovered failure and update [the audit report](docs/CODE_AUDIT.md), including the corrected bundle-size comparison. Verification: 98 unit/component checks, strict TypeScript/build, 78 Chromium workflows and 29 WebKit checks, including first offline exports, fresh project creation, import/backup recovery, settings/indexing, stash moves, touch/Undo and reloads.

### Code audit and refactoring

- Audit the current screens, data flow, persistence, imports/exports, background analysis, interaction code, accessibility and deployment. Record fixed findings, module responsibilities, measurements and remaining work in [the code audit](docs/CODE_AUDIT.md).
- Remove unused closed-sort, Q-sort and workflow engines, prototype stack/surface handlers, obsolete media helpers and recording/widget types. Keep the original open-board dragging, lasso, camera, keyboard selection and touch recovery. Reduce the board component from 1,150 to 426 lines; retire tests for removed engines and check the current keyboard behaviour.
- Separate the database connection, backup validation and archive operations. Load ZIP code on demand; avoid recompressing original images. Reduce startup JavaScript from 583.51 to 466.34 kB (182.33 to 148.74 kB gzip).
- Share stash geometry and batch placement between initial layouts, the board and image review. Reserve default sub-stash positions, borrowed images and existing members; calculate one grid per destination. A local 3,000-image placement calculation dropped from about 1,163 ms to 4.3 ms. Reuse numeric filename collation; a local 3,000-path sort dropped from about 106 ms to 7.8 ms. These measurements cover calculation time, not end-to-end browser latency.
- Guard asynchronous project reads against switching projects and newer refreshes. Keep concurrent settings changes when renaming a project. Abort failed per-image intake transactions, show completed imports after a later storage failure, and prevent orphaned originals.
- Reject invalid/non-finite backup metadata and duplicate paths before writes. Preserve old backup compatibility and imported feature validation. Prevent exported image filenames from colliding with sub-stash directories. Describe backup layout coverage as image positions; stash tile anchors and cameras remain browser preferences.
- Recover CLIP indexing after failed cache reads or writes; remove unsaved features from the live cache so Retry actually saves them. Dispose inference inputs after failures as well as successful runs. Validate restored camera records.
- Update the vulnerable development dependency source-map-js to 1.2.2. The dependency audit now reports zero known vulnerabilities.
- Verification: strict TypeScript and production build, 89 unit/component checks, 75 Chromium workflows and 26 WebKit checks passed. Check injected import failure/rollback, lazy archive loading, project-read races, concurrent rename/settings writes, CLIP retry/tensor cleanup, exports and 3,000-image layouts. Retain native phone touch/Undo, keyboard focus, reload and backup checks. Wait for visible selections before creating the nested stash in its browser test; that WebKit case passed three consecutive isolated runs. Inspect project, stack and phone layouts visually; run the local stack/Undo/export smoke check without page errors.

## 2026-10-15

### Stashes that work as stacks

- Put each new addition on top of its stash, including batches, source-folder imports and re-added images. Save stack order with the project and in backups; restore it with Undo.
- Drag the top image out of a closed stash onto the board, another stash or the parent pile. Click or tap it to open the stash. Inside a stash, drop an image on Back to move it to the parent and reveal it there. Keep cancelled and same-stash drops unchanged, and retain the grabbed point on wide and tall images.
- Arrange all direct images in a compact grid the first time a new stash opens. Place later additions into free slots, avoiding images and named stacks. Preserve subsequent manual arrangements and clears; retain existing positions in older projects while arranging previously hidden contents. Keep large stashes virtualized.
- Restore membership, stack order and exact board or pile placement together when undoing a stash move. Keep newer image analysis intact. Save the initialized layout in backups without changing the existing project format or hierarchy rule.
- Reserve existing stash positions before placing new stacks, so a stash created from image review cannot appear underneath another stash.
- Ignore synthesized touch clicks after pointer handling so a drag cannot also open its source stash. Check the restored membership and current view explicitly in the phone Undo test. Wait for imported images rather than a temporary status message in the pile-navigation check.
- Skip optional Node GPU-provider downloads in CI. The static app uses the browser worker and WebAssembly runtime; publishing no longer depends on downloading unused native GPU files from NuGet.
- Release the stash preview's pointer capture before saving a drop. Run native touch extraction and Undo before the full Pages test suite, and retain synthetic test traces on failure for diagnosis.
- Keep the phone test's drag and subsequent Undo tap in one native CDP touch stream, with an enabled-button check and explicit assertions for restored membership, order and view.
- Capture the native touch event sequence on a failed phone check to distinguish an input-routing failure from a failed project restore.
- Preserve native pointer-down behaviour on stash previews, matching the original card drag code. Keep drag selection and touch scrolling controlled through CSS rather than cancelling the pointer event, so the next touch tap can generate its click.
- Finish the preview's native touch release before saving a drop, and open stashes through normal button activation. Suppress activation after a drag while retaining keyboard access; cancel pending drops when the preview unmounts.
- Pace the phone test's drag moves by animation frames and use the browser's native 60 ms tap gesture for Undo. Retain the same restored-state assertions and timeouts.
- Make Undo respond to a completed touch press even when a browser omits the synthesized click after dragging. Ignore moved or cancelled presses and duplicate clicks; keep mouse and keyboard activation unchanged.
- Compile the recovery tests with the project's automatic JSX runtime.

- Verification: 104 unit tests, 74 Chromium workflows and 13 WebKit stash checks passed, including phone touch extraction, cancelled drags, nested moves, exact drop placement, stack-order Undo, reloads, backup compatibility and 3,000-image virtualization. Check touch recovery without a synthesized click, cancelled presses, duplicate suppression, keyboard activation and changed or busy actions. Inspect closed stacks, opened contents and phone layouts visually. WebKit uses isolated persistent profiles; native touch gestures are tested in Chromium.

## 2026-10-14

### Automatic content indexing

- Start CLIP automatically for the active project when Content matching is enabled. Share one worker and index between the project page, board, browser and image review; navigating no longer restarts or stops indexing. Load saved features before downloading a model, and process only missing images after imports or reloads.
- Show indexed, waiting and skipped counts, download/indexing progress, Pause, Resume, Retry and Rebuild index in project settings. Keep a small progress ring in the board menu bar that opens the same settings. Rebuild content features without changing originals, stashes, positions or visual metadata; keep existing features when switching CLIP off.
- Include saved embeddings in project backups. Pick up files added during a running index, preserve an explicit Pause across navigation and imports, and retry after the browser comes back online. Keep inference in the worker, throttle progress updates and whole-pile ordering, and hold indexing/reordering during dragging.
- Use content matching by default. Keep Content and Color in Add similar; remove the misleading Shape/pHash matching option. Retain perceptual hashing as an experimental pile order, and label aspect-ratio ordering explicitly. Refresh content previews as more embeddings become available without changing the pile order when choosing a matching method.
- Restore directory input attributes when switching projects so folder imports and backup restores keep working with the shared project session.
- Verification: 96 unit tests, 70 Chromium workflows and eight WebKit settings/index checks, including incremental indexing, cached reloads, safe rebuild, pause/disable/resume, backup compatibility, folder intake, narrow layouts and 3,000-image virtualization. Run the real CLIP model on three local test images and verify distinct saved embeddings and a cached reload without model requests.

### Project controls and content matching

- Replace the project launch slogan and percentage panel with project contents and three direct actions: Open board, Browse images and Export. Keep image intake, supported formats, settings, stash administration, backup restore and help in distinct sections. Remove repeated collection counts and the stale Board saved message on returning from the workspace.
- Extract the project screen and its settings into reusable components. Keep project names, form labels and messages direct. Reset project-specific forms and old collection data when switching projects.
- Add a Content matching (CLIP) switch to project settings, enabled by default for new and existing projects. Save the choice with the project and include it in ZIP/directory backups; older backups default to enabled. Validate imported settings before creating project records.
- Recover an interrupted settings write after an immediate reload. Keep a small local preference journal until the IndexedDB transaction finishes; replay it when opening the project list.
- Load CLIP only when a content action is used. Turning it off cancels indexing/downloads, releases the worker and removes content matching and ordering choices across the board, pile and browser. Keep color/shape matching usable. Offer the same settings from the board menu without leaving the workspace.
- Put model download and local-processing information in settings. Remove that explanation and the method jargon from the similarity popover. Keep board menus above the intake strip so they cannot cover Explore.
- Verification: 95 unit tests and 68 Chromium workflows passed, including six new settings/page checks. All six new checks also passed in WebKit using isolated persistent profiles. Verify default values, project switching, reload and backup persistence, interrupted-save recovery, cancellation/restart, content-action gating, 3,000-image virtualization and narrow/desktop layouts.

### A quieter sorting interface

- Reserve one fixed top menu bar for navigation, selection and recovery. Selecting images replaces that bar's actions with Move to stash and Create stash. Remove floating selection, zoom, Tools, export and Undo panels from the canvas; gather secondary actions under the same menu on phones and desktop.
- Keep the lower strip for image intake: a compact +, adjacent batch count, pile toggle/count, Explore and pile options. Keep the contextual + and similarity previews beside a selected image. Use distinct icons for returning images to a pile, clearing the board and downloading exports.
- Keep Undo visible in the menu bar; briefly highlight it after a reversible change, then leave it available. Put explanations in tooltips, Help and Activity. Preserve the existing latest-action Undo rule and hierarchy rule: a parent may hold direct images and sub-stashes.
- Replace the paginated project library with a link to the shared, virtualized image browser. Use one original-image reviewer and stash chooser across the board and browser. Previous/next stays within the initiating collection; changing a stash or filter does not unexpectedly close review. Keep modal focus and screen reader access within the active dialog.
- Share ZIP, folder, CSV, hierarchy and PNG export actions between project and workspace menus. Keep project management and stash administration in compact disclosures. Hide repeated membership labels within the currently open stash; keep origin cues on borrowed images.
- Create and assign stashes atomically from every entry point, with the current stash as parent and recoverable image placement. Bring selected pile images onto their new stash's board. Preserve the parent when renaming a stash from its workspace menu.
- Remove obsolete drawer, export, card-library and Undo components. Reuse menu dismissal, keyboard handling and action icons. Preserve the original board dragging, thumbnail cache and virtualization. Capture pile scroll position before collapse and retain the bottom of the collection when resizing browser thumbnails.

- Verification: 91 unit tests, 62 Chromium browser workflows and 10 WebKit menu/pile checks, including narrow phones, short landscape, keyboard focus, stash creation/moves/renaming, recovery, 3,000-image virtualization and exports. Inspect the project, board, selection, browser and image-review screens visually. WebKit checks use isolated persistent profiles because temporary profiles on this Mac cannot store image blobs.

## 2026-10-13

### Adding images from the pile

- Replace scattered board + buttons and the detached 1 / 3 / 5 controls with one persistent pile bar. Put the batch picker beside Add; changing the count does not add images. Say Add random images, Add next images, Add remaining, or Pile empty according to the available images and current order.
- Collapse thumbnails with the toggle or by pulling the divider down; keep Add, counts and Explore available. Pull up to expand, restore the previous height and browsing position, and remember collapsed state per project. Support keyboard resizing and compact phone and landscape layouts.
- Gather ordering, reverse, shuffle, thumbnail size and pane height in Pile options. Keep the expanded pile browser one click away. Within a stash, draw from its direct pile and offer Browse project in the options; preserve existing stash assignments.
- Animate a small batch from visible thumbnails or the add control with a short, staggered arrival and a quiet confirmation. Keep drag and focus geometry stable, allow images to be picked up immediately, and respect reduced motion.
- Place batches within the visible, panned and zoomed board using an index of nearby occupied areas. Keep stash stacks and floating controls clear; allow image overlap when space is tight instead of adding images off screen. Keep the camera steady and the pile virtualized, with no thumbnail cards mounted while collapsed.
- Retain the contextual + for similar images and show the batch count in its preview. Fix a Safari focus interaction that could close Pile options before a button click completed.

- Verification: 90 unit tests and 57 Chromium browser checks passed, including six new pile-intake workflows, touch dragging, 3,000-image virtualization, backup compatibility and exports. All six intake workflows also passed in WebKit using separate persistent test profiles; temporary WebKit profiles on this Mac cannot store image blobs. Inspect desktop, phone and collapsed layouts visually.

### Stash board

- Replace the category sidebar and Free / Stacks / Linked switcher with one board. Stashes appear as named image stacks; open a stash to arrange its direct images and child stashes, then return through breadcrumbs or the parent button. Remember camera, zoom and stash positions in this browser. Find the first image cluster or sub-stash when opening a stash for the first time, including images from distant parts of the board.
- Hold an image over the centre of another for 600 ms to preview a new stash. Show matching image previews, a progress ring, image count and release instruction; commit on release. Quick drops place images freely, moving away cancels grouping, and dropping onto an existing stash moves the selection into it immediately. Support batches and touch dragging.
- Name new stashes inline. Offer Create stash and a searchable Move to stash chooser for touch and keyboard use. Use stash language throughout the project, image review, pile browser and exports; remove visual links and their controls.
- Show direct image counts and counts including sub-stashes. Keep the existing hierarchy rule: each image belongs directly to one stash, and a parent may contain images alongside sub-stashes. A leaf-only hierarchy remains an open product decision.
- Scope the lower pile to Unsorted at the overview and direct stash contents inside a stash. Browse the project or add similar images to compare outside images; keep their membership until an explicit move or grouping action. Save working-board scope independently and remap it when importing a project backup.
- Create stashes and move their images in one atomic transaction. Prominent Undo restores the previous memberships and exact image positions, removes the newly created stash, and returns to the parent when undoing from inside it. Clear board keeps stash membership and originals intact. Undo covers the most recent stash creation/move, clear/return or deletion; switching projects or reloading ends it.
- Keep stash positions stable when adding images. Render only visible images and stack previews, keep thumbnail loading bounded, count and preview branches with maps, and use one bulk read for large stash creations.
- Handle a fast pointer release before the first animation frame so Safari drops are saved reliably. Cancelled drags restore the displayed position without creating a stash or changing membership.
- Keep sorted folders, CSV, stash Markdown/JSON and board PNG exports available. Retain the existing JSON schema and project backup compatibility.

- Verification: 86 unit tests and 51 Chromium browser checks passed, including touch dragging, accurate drops at multiple zoom levels, 3,000-image virtualization, backup imports, nested stashes, clear/restore, original recovery and exports. The stash workflow also passed in Safari; its fast-drop regression passed repeated runs.

### Earlier undo improvements

- Show a prominent Undo prompt after clearing the board, returning an image to the pile, changing or removing a category, and deleting an image from the project. Keep it visible without a timer, support Ctrl/Cmd+Z outside text fields, and keep Undo available when moving between the board, expanded pile, image review and project overview.
- Restore the exact board positions after clearing or returning images to the pile. Keep category membership and originals intact; restore only the fields changed by the action so newer image analysis is preserved. Apply large clears and restores in one atomic transaction.
- Use clearer action labels: Clear board, Clear sorted images, Remove category, and Delete from project. Explain what is kept and what Undo restores. Delete directly from image review with recovery of the imported original, thumbnail, category and board position; source files on the device are kept.
- Make an independent recovery copy before deletion so Undo can restore image data in Safari as well as Chromium.
- Keep a collapsed stack in view after reviewing a very large group, and honor repeated navigation to the same location after panning elsewhere.
- Undo covers the most recent category change, clear/return or deletion. A newer action of those kinds replaces it; switching projects or reloading ends this Undo history. Category Undo restores membership and keeps the current board layout. Separate arrangement Undo remains available for Gather and Tidy stacks.
- Keep the hierarchy rule unchanged: each image has one direct category, and parent categories may hold images alongside subcategories. Whether stashes should require images to live only in leaf categories remains an open product decision. Stash navigation, separate direct/total counts and the simpler stash workflow remain upcoming work.

## 2026-10-07

- Put a small + beside the selected board image. Hover or focus to preview matching thumbnails, then click to add that batch beside the image. Offer direct CLIP, color and pHash add actions in the preview; keep existing categories and avoid duplicates.
- Keep the + readable at every board zoom and the preview inside the window. Support tap-to-preview, tap-to-add and keyboard dismissal. Prevent changing the loading icon from swallowing a quick click.
- Compare image palettes locally using small cached color histograms computed alongside pHash. Reuse valid legacy hashes, update color metadata only when needed, and keep the thumbnail cache bounded.
- Start CLIP only after an explicit choice, prepare a small starter pool for the first search, and let indexing continue in the background. Reuse the exact previewed results when adding images, and let a color or pHash choice replace an add that is still waiting for CLIP.

## 2026-10-04

- Export the complete category hierarchy as a readable Markdown outline or a versioned JSON tree, with direct and nested image counts. Offer the same downloads beside categories in the workspace, expanded pile and project library, including empty categories.
- Save the visible board or the whole arrangement as a clean PNG, with image proportions, category colors, stacks and links. Include off-screen layout images, preserve assignments and positions, and leave controls and the pile out of the image. Decode previews one at a time, cap output dimensions and pixel area, show progress and allow cancellation; mark unavailable previews in the output.
- Keep floating export and Tools menus above the board and pile boundaries so their actions remain reachable in short landscape windows.

- Open the sorting workspace after the first successful image import into an empty project, after any subfolder choice. Keep later additions and restored project backups in the project library, and focus the new workspace for keyboard use.
- Resize the bottom pile with a draggable, keyboard-accessible divider or the Size controls. Adjust image size independently, remember dimensions per project in this browser, and adapt to smaller screens without overwriting the saved preference. Preserve collection position, image-fit selection outlines and accurate drops while keeping large piles virtualized.

- Exercise category focus before dragging a reviewed stack, so browser checks respect the current board camera.
- Keep stack-review browser checks reliable when an expanded stack extends beyond the visible board and its images are virtualized.

- Give the project library a clear sorting launch, progress ring, compact image import, and expandable help and project management. Carry category colors into folder controls and library images.
- Use shared colors, surfaces, control sizes, focus states and icon roles across the library, Free/Stacks/Linked boards, expanded pile, category drawers and original-image review. Make selection wording consistent, improve touch targets and retain reduced-motion support.
- Gather occasional board actions into a Tools menu. Export sorted originals and their CSV directly from the workspace as a ZIP, or into a folder where supported. Use return-to-pile icons for clearing the board and reserve the trash icon for removing an image.
- Replace persistent board-save messages with a quiet saving indicator, expire action notices, and show a completion cue once every image has a category. Keep assignment undo available in the category pane.
- Align both original-image viewers, add previous/next and arrow-key navigation to library review, and contain and restore keyboard focus in original-review and folder-import dialogs. Handle unavailable originals gracefully and offer a way to clear empty library filters.
- Share the bounded thumbnail cache between library, board and pile instead of loading full originals for library tiles. Count category branches once, compact short landscape layouts and keep pile images inside the available height.


- Add Free, Stacks, and Linked board views. Gather categories into compact stacks, spread a stack out for review, or connect a category's images visually and move them together. Switching views preserves the free-board arrangement and assignments.
- Sort by dropping onto a category stack or an already categorized image. Select a whole board category from its label, move it by dragging the label or an image, and use Tidy stacks or Gather with arrangement undo to keep the board clear. Nested categories retain their own groups and export folders.
- Add a Next unsorted batch action and optional Auto next loop in Stacks. Show project sorting progress, clearer category colors, recipient previews during dragging, and a subtle settling pulse after assignment. Respect reduced motion and prevent grouped images from bouncing back on release.
- Remember board views, stack positions, open stacks, and Auto next locally for each project. Category focus reveals the group on the board; group Explore opens its branch in the overview. Keep mobile controls reachable and prevent focus from scrolling the whole workspace sideways.
- Virtualize expanded category stacks and linked connections, keep collapsed stacks to a few image previews, and save group movements in one atomic database transaction with queued writes.
- Make category assignment the main workspace flow: select images and click or tap a category. Show the selection and larger assignment targets together in the category pane, with create-and-assign and undo.
- Select several images with Shift/Cmd/Ctrl-click, Shift-drag a board area, or use a tap-friendly selection mode. Drop the selected group on a category to assign it together; keep existing board positions and place pile images on the board.
- Assign marked images or a previewed original directly from the expanded pile. Include images already on the board in category review without adding duplicates.
- Match category colors on folder icons, image labels, and edges that follow the actual image. Highlight a category and its nested folders on the board, then explore that branch from the same view.
- Keep pile images in place during multi-selection, close the mobile category picker after assignment or focus, and restore keyboard focus after choosing a category. Add S/Shift-S selection, Escape to clear, and Cmd/Ctrl-Z for assignment undo.
- Save batch assignments atomically, queue database writes together, read large selections in one request, and count category branches in one pass. Preserve originals, image analysis, saved positions, and folder export behavior.

## 2026-10-03

- Expand the lower image pile into a full-screen, continuously scrollable overview. Switch between a loose mess and an aligned grid, resize images, jump through the collection, and browse the pile or the whole project.
- Search filenames and categories, filter category branches or unassigned images, and mark individual images, ranges, or all matches. Preview originals with previous/next navigation, then add the marked set to the sorting board without changing categories or duplicating images already there.
- Share random, metadata, pHash and CLIP ordering between the strip and overview. Preserve marks, image size, layout and browsing position when returning to the board; keep CLIP pause/resume controls available in the overview.
- Cache small thumbnails locally, decode them in a worker with a browser fallback, bound concurrent loading and retained previews, and prioritize images near the viewport. Virtualize both the expanded overview and the sorting board for large collections, including bulk additions.
- Preserve the board camera when zooming or extending the board. Keep added similar images slightly inside the visible edges.
- Add keyboard navigation and marking, focus containment, reduced-motion support, and compact controls for phone and landscape views.
- Verify added images stay inside the board with a half-pixel tolerance for browser rounding, keeping deployment checks reliable during zoom and animation.
- Add optional content similarity with MobileCLIP: order the pile by related content and use CLIP or pHash to add similar images beside selected or existing board images.
- Keep CLIP inference and matching in a worker, use hardware acceleration when available with a CPU fallback, and cache embeddings and skipped originals in browser storage and project backups. The model downloads only when needed; images stay local.
- Show CLIP indexing progress with pause, resume, and retry. Prioritize board references, pause new inference during dragging, and allow sorting and searches over the images already indexed. Use bounded similarity ordering for large datasets and release model resources when switching to pHash.
- Order the image pile by visual similarity, file modified date, file size, resolution, aspect ratio, or filename. Reverse metadata orders or shuffle back to random; + follows the selected pile order.
- Add close visual matches beside a selected board image, or use all board images as references, with the same 1 / 3 / 5 image count.
- Analyze perceptual hashes and dimensions locally on demand, using a background worker and a browser fallback. Cache the results and file dates in the project, including ZIP and folder backups.
- Keep similar additions inside the visible board and keep the pile virtualized for thousands of images. Images that cannot be decoded are skipped by similarity matching.
- Fix a startup race that could leave a project unselected when images were imported immediately after loading the app.
- Keep manually dropped images at the chosen position, including when overlapping other images or working with a zoomed and panned board.
- Keep the dragged preview attached to the part of the image you grabbed and match its size to the destination.
- Dropping a pile image onto a category now assigns it and places it near the center of the visible board. Category and placement are saved together.

## 2026-10-01

- Show common image formats beside the import controls and give a more helpful message when a folder has no supported images.
- Explain that the board's + buttons add random images from the pile.
- Label the 1, 3, and 5 options as the number of images added per + click, including on mobile.

## 2026-09-30

- Initial public release of Folder Sort.
