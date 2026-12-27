# FolderSort workflow

## Purpose

Sort a local image collection into named, nested folders. Export the original images into the corresponding folders.

First user test: desktop **import → create folders → sort → export**.

## Terminology

| Former label | Current label | Meaning |
| --- | --- | --- |
| Stash / stashes | Folder / folders | Each image has one location; a folder can contain images and subfolders. |
| Sub-stash | Subfolder | A folder inside another folder. |
| Stash selected images | New folder | Create a folder containing the selection. The accessible label includes the image count. |
| Move to stash | Move to folder | Change the selected images’ folder. |
| Enter / browse stash | Open folder | Navigate into it without moving images. |
| Content similarity | Subject similarity | Compare normalized MobileCLIP image embeddings using cosine similarity; related subjects and scenes are suggestions, not labels or classifications. |
| Visual similarity | Pattern similarity | Compare 64-bit DCT perceptual hashes of a 32×32 grayscale sample using Hamming distance. The browser orders images by a nearest-neighbor walk. |
| By color | Color | Compare 48-bin RGB color histograms, independent of where colors occur. |

Use **Staging** for the working board of unsorted images and top-level folders. Imported images first wait in the browser; they are not yet staged. **Image browser** is a project-wide view; **board** is the working surface for the open folder. A folder tile shows direct image counts and immediate subfolder counts. Totals that include subfolders say so explicitly.

Folders match nesting, exclusive membership and exported directories. Collections suggests images could belong to multiple groups; stacks describes only the overlapping preview. Opening, moving images and moving the folder tile remain distinct actions. Their Undo labels are **Undo image move** and **Undo folder move** respectively.

User-entered names are single leaf labels. `/`, `\`, control characters and `.`/`..` show inline validation and keep the form editable; names are never silently substituted or interpreted as nesting. Rename derives the existing parent from the current stored folder. Imports, backups and internal subtree moves retain the existing path format.

Command-A/Ctrl-A selects images in the focused area: current board membership, or the filtered image browser. Text inputs retain native Select All. Select mode draws a lasso on blank-board drag; Space-drag and the middle button still pan. Escape clears selection and exits Select mode. Escape, blur and modifier commands release Space hand mode. Board image moves commit directly to their dropped world coordinates; the image-shaped ghost supplies drag feedback, and saved positions do not spring after release.

Folder-tile action menus use native popovers where available: they keep a readable size outside the transformed canvas and fit inside the window, retaining their DOM/tab order. Selecting Rename must not scroll the board to an offscreen scaled menu item. Browsers without popover support retain the existing disclosure.

Filename ordering uses the filename alone. Original paths and browser database keys remain intact. See [Comparing assignments over time](../README.md#comparing-assignments-over-time) for the current CSV fields and the scope of local IDs.

## Workspace

**View image** uses the order of the area where you selected the image. From the image browser, Previous and Next follow the current filter and displayed order. If a new filter has hidden the selected image, it opens on its own. From the board, navigation stays on the current board.

The single-image reviewer fills the screen and opens its **Move to folder** panel on the right. Folder names assign only the displayed image; chevrons expand the hierarchy without changing the board. **Images** counts direct members; Staging excludes images still Waiting. Search narrows destinations, not the captured review queue. New folder creates and assigns in the original board's folder context. **Next after move** is optional and remembered per project; it advances only after the save succeeds, and Undo returns to the moved image and restores its exact previous location.

A reviewer-created folder replaces its source's saved position when the image is on that parent board. For a Waiting image or an image from another board, it appears in the visible parent-board view; when unmounted, the saved parent camera supplies a deterministic fallback. The new tile is anchored before refresh, without moving other items or automatically fitting/panning the board. Creation Undo restores the image's previous membership and exact position.

The reviewer's **Key** column contains dotted green add controls for unassigned shortcuts and beige keycaps for assigned letters, numbers or symbols. Click a keycap and press a printable key; duplicate bindings are rejected with the existing destination shown. Escape clears only the shortcut being edited, while Tab, blur or clicking outside cancels editing. Elsewhere Escape closes the reviewer. Navigation keys, typing fields and browser commands retain their normal behavior. Shortcuts act only while focus is inside the reviewer, with no Keyboard shortcuts checkbox. Bindings use stable folder IDs, survive rename/nesting and reload, and remain per-project presentation preferences outside project records and export schemas. Shortcut changes share Undo with image moves. Original-image context menus remain native.

The right-hand **Folders** sidebar starts collapsed for a new project. Its folder-tree button opens the complete saved hierarchy, including empty folders. Chevrons expand branches without navigating; folder names open their boards, and Staging is pinned above the tree. The active folder is highlighted and revealed when the panel opens. Width, expansion and open/closed choices are remembered per project as local presentation preferences. Opening or resizing the tree preserves saved board coordinates and the camera center and zoom. On smaller screens the tree overlays the board and closes after navigation; an expanded image browser retains its full screen space.

Drag whole folders from the tree or board headers onto tree rows to nest them; Staging makes them top-level folders. Tree folders can also drop onto board folders or the open board. These use the existing atomic subtree move, retaining descendant IDs, image memberships, internal positions, cameras and anchors; self/descendant moves are rejected. The existing Move folder chooser remains available from each row for keyboard use. Board and browser image selections, closed-folder top images and individual previews can also drop into tree folders or Staging without navigating. Preview drops keep their refill/Undo behavior. Hovering the collapsed rail opens it, hovering a closed branch expands it, and long trees scroll near the pointer's edges. A successful folder move reveals its new parent. Invalid/outside drops and Escape do not create layout or history edits. Every accepted membership move uses the existing Undo action.

- **Image browser:** starts collapsed for new projects. Reopening a project keeps the saved panel preference; Explore images opens it directly. Shows the whole project, with All, Unsorted and Sorted filters. Search filenames or folder names; filter a folder branch or the current folder's direct members. Inside a folder, Current folder only excludes subfolder members. On Staging this option is called Unsorted only, including waiting and staged images. On board marks images placed on the current working surface. Change image order and thumbnail size. Optionally show one to three large previews. Expand or collapse the browser; resize its width on desktop. Retain order, direction, random sequence and scroll position when reopening or reloading.
- **Staging is the working overview.** New unsorted imports wait in the image browser until added in batches or individually. Staging shows those added images and top-level folders. A folder board contains every directly assigned image and its immediate subfolders. Adding to a folder always moves membership there; folder boards never contain borrowed images. Existing saved Staging layouts remain visible.
- **Navigation:** the current folder and its parent remain accessible during selection. Opening a folder changes the board, while browser filters stay as chosen.
- **History:** Undo is always in the menu bar. Recent actions highlight it briefly; recovery does not expire with the highlight.

### Board selection and arrangement

Shift-click a board image or folder tile to toggle it. Shift-drag from empty space to extend a selection. With **Select** active, draw a box with a mouse or pen, or tap individual tiles on a touchscreen. Visible photograph bounds and full folder rectangles determine the hits. Browser range selection and Select all remain image-only.

A check mark and outline identify each selected item. When folders are included, **Done** exits Select mode while retaining the selection. Drag a selected photograph or folder header to translate the group. All members share one offset, even at a board boundary or non-default zoom. Escape cancels a drag. A mixed drop on another tile changes only positions. Dropping outside the board cancels. Deselect folders to use image assignment, removal or folder creation commands.

Image-only groups retain their previous behavior. Dropping staged images in the image browser sends them back to waiting. Dropping folder members there cancels. Dropping an image selection into a folder assigns it to that folder.

**Arrange** is available for two or more selected tiles on the current board. Row preserves left-to-right order and Column preserves top-to-bottom order. Both align centres with 12 px gaps. Collage packs visible photo rectangles and whole folder tiles without resizing or rotating them. The packing algorithm is adapted from Mapbox potpack (ISC licence in `packRectangles.ts`). Layouts stay near the original selection, within the board limits. Repeating an unchanged layout adds no history entry. Arrangement exits Select mode and leaves the group ready to drag.

Missing image sizes are read only for selected images with at most two concurrent decoders. Unreadable placeholders occupy a square. Escape, selection changes and navigation cancel preparation. Reduced motion skips the transition.

One Undo restores all affected positions. Arrange and its Undo check the current board membership and original coordinates of every selected image inside the write transaction. If a target has changed, the entire edit fails. Image-only arrangements leave browser preferences untouched. For a layout containing folders, the app also checks folder parents and tile positions before committing. Images retain their existing IndexedDB records and folder coordinates stay in the project’s browser preferences. A rejected preference write aborts the image transaction. If the transaction subsequently fails, the app attempts to restore the previous preferences. These stores have no shared crash transaction. Save a project copy before clearing browser data.

On small screens the browser sits below the board and can expand to fill the workspace. Zoom and Export move into the same bar’s ⋯ menu; project settings and less frequent board actions stay there.

### First batch

An empty new Staging offers **Random sample**, **Choose an image** and **Browse all**. The first action previews 1–24 waiting images. The first three thumbnails illustrate the sample. Choose an image lets the researcher select one waiting example. Browse all shows the whole collection in pages of 48, including images already on Staging or in folders. Only waiting images can be added here. The picker has its own filename search and leaves browser filters alone. Adding images, selecting them in the image browser or dismissing the welcome finishes it for this project. Emptying Staging, Undo and reopening do not repeat it.

The **Add images** menu at the bottom of Staging offers the same three actions. The adjacent shuffle button previews the displayed number of random images matching the browser filters. Use the arrow to change the batch size or **Reset filters** to recover when none match. The control is hidden inside folders. Choose more images in the browser or use the selected image’s **+** to preview related images beside it. Accept the preview group to add it to Staging or move it into the open folder. The **−** beneath it removes that image to the unsorted waiting queue. Staging uses a charcoal canvas with neutral dots; named folders retain the green canvas and dots. Board PNGs use the same scope-specific backdrop. Selected queued images use **Add to staging**; existing board images use **Locate on board**. Creating a folder works directly from the browser too. Importing more images queues them without disturbing the working board. **Remove from staging** returns selected staged images to the queue; dropping staged images back into the browser does the same. One Undo restores the whole batch and its positions. Folder tiles remain. In a named folder, **Remove from “Folder name”** returns its selected direct members to the same unsorted waiting queue. The selected image has a large − directly below similarity’s +, with the same location-specific meaning; the menu bar uses Image minus. Undo restores folder membership, stack order and exact positions. Removal does not delete originals or the folder itself.

Check supported files and duplicate source paths before creating import folders. Reimporting only known images changes neither folders nor assignments. For a mixed import, create source folders only for new supported originals and report duplicate paths separately from unsupported files.

After import, **Show imported images** on the project screen opens a temporary browser view containing that batch. Keep the current board and assignments. Label the temporary filter **Imported N**; removing it restores the previous filters and scroll position. Returning to the regular board also retains the saved browsing context. Explicitly choosing a new assignment/search filter ends the temporary view. Keep this shortcut for the last successful import during the project session.

With **All + Current folder only**, distinguish an actually empty folder from a folder with subfolders but no direct images. A browser with no selection offers no disabled Move to [folder] action; reserve stable space so selecting images does not shift the thumbnail grid. After deleting the current empty folder, return to its parent and focus the available Undo action once saving finishes.

On the project screen, clicking a folder name opens that folder's board, including for nested or empty folders. Keep Rename in a separate folder action menu. Rename edits the final name while retaining its parent; show validation errors in the dialog.

Adding a mixed selection keeps the entire group selected, including images already on that board. Only missing members move or receive new positions. Creating a folder afterwards uses the whole group and leaves it untitled without taking focus. An immediate explicit rename from its tile may still belong to creation for Undo; accepting or cancelling that rename ends this grouping. Naming after opening the folder and all later renames have their own Undo action.

The folder-import choice reports the total supported images, the subset in subfolders and any images in the main folder separately. Unsupported files do not count as images.

CLIP progress, statistics, pause, retry and rebuild live in **Project settings**. The active CLIP-index badge opens those settings; it disappears when indexing finishes. On compact layouts it appears as CLIP embeddings inside ⋯. There is no separate Activity page. Board-image export progress, Cancel and error dismissal stay under **Export → Current board**. Storage and export errors still open the board menu so they remain visible on phones.

## Touch and zoom

- Drag an image with one finger. Drag empty board space with one finger to pan.
- Pinch with two fingers to zoom the board between 5% and 200%; moving both fingers pans. Keep the same world point under the finger midpoint. Ignore rotation and extra fingers.
- A second finger cancels an image or folder drag before taking over navigation. Lift all fingers before starting another image drag. Navigation must not create assignments, folders or layout-history entries.
- Keep the workspace interface at its normal size during gestures. The image browser retains native one-finger vertical scrolling. Editable fields use at least 16px type on phones to reduce input-focus magnification.
- Trackpad pinch and Ctrl-wheel over the board use the same anchored camera. Keep ordinary wheel scrolling. Fit and zoom buttons remain available as gesture alternatives.
- Save the camera with the current folder's browser preferences. Coalesce gesture updates to animation frames and preserve thumbnail virtualization.
- Scope native-zoom suppression to the workspace. Do not add a global `user-scalable=no` or `maximum-scale` viewport restriction. Browser/OS accessibility magnification is outside the app's control.

## Interface principles

Use **perceived stability** as a design and review criterion. A researcher should be able to point to the current selection, predict the next action and find its result. These are design targets. The [0.5.0 plan](RELEASE_0.5.0.md) identifies gaps in the current workspace.

- **Respect the arrangement.** Keep existing images and folder anchors fixed when tools open. If a change needs to be revealed, pan only as far as necessary, preserve context and yield to manual navigation. Keep navigation separate from edit history.
- **Show the consequence.** Distinguish a draft from a committed change. Show the destination, item count and operation that Undo will reverse. Keep manual work possible when computational help is off or unavailable.
- **Make interaction visible.** Show the active tool near the affected work. Pair color with a check, outline or text. Keep keyboard focus visible, restore it on dismissal and provide a touch alternative to hover. Respect reduced motion.
- **Give images priority.** Use neutral surfaces, consistent system typography and a restrained accent. Reserve translucency for controls where contrast remains sufficient. Never tint or crop a research image to indicate state.

These principles adapt Apple's [Macintosh guidelines on modes](https://vintageapple.org/inside_o/pdf/Inside_Macintosh_Volume_I_1985.pdf#page=41), [scrolling and split views](https://vintageapple.org/inside_o/pdf/Inside_Macintosh_Volume_I_1985.pdf#page=61), [perceived stability](https://andymatuschak.org/files/papers/Apple%20Human%20Interface%20Guidelines%201987.pdf#page=22), [color](https://andymatuschak.org/files/papers/Apple%20Human%20Interface%20Guidelines%201987.pdf#page=46) and [Undo](https://vintageapple.org/macprogramming/pdf/Macintosh_Human_Interface_Guidelines_1992.pdf#page=134) to a browser workspace.

## Visual structure

Use the [free-board visualization](https://foldersort-free-stashes.daniel-pfurtscheller.chatgpt.site/) as the desktop visual reference.

- Use one workspace bar: project return, Staging and folder ancestry, a reserved image-action slot with an explicit selected count and equal-weight Move/New folder actions, then grouped Zoom/Fit, Undo, labelled desktop Export and ⋯. The root breadcrumb has no leading separator. Do not repeat the current folder title above the canvas.
- With no selection show Select and New folder. For images alone show the count, Move to folder, New folder and Deselect. With folders selected show the count, Done while selecting, Arrange for multiple items and Deselect. The New folder tooltip states how many selected images it will contain. Keep navigation and utility positions stable. Zoom contains minus/plus and Fit; Export opens the real image, hierarchy and backup actions directly.
- Image-browser filters and Move to [folder] remain in the browser. Move to [folder] names the destination and uses the folder-arrow icon. For selections already in this folder it becomes Locate on board, which frames the selection without changing membership, positions or Undo. On board marks placed images; folder filtering uses membership, including waiting unsorted images. Move and Deselect live in the shared bar. Creating a folder from browser selections puts it in the visible board without jumping to their old positions. Creating from the expanded browser returns to the board for inline naming.
- Select all in the browser replaces the selection with the filtered results; it does not retain hidden selections from other folders. Apply the batch in one state update, including for large collections.
- Shift-click selects a range from the last individually selected browser image in the current displayed order, including virtualized rows and respecting filters. Further Shift-clicks extend or shrink that range; Ctrl/Command-click retains independent selections. Board Shift-click and lasso selection remain unchanged.
- The browser starts at roughly one-third of the desktop width, with readable type and consistent thumbnail slots. Its Size slider stays visible beside Filters & view and supports keyboard adjustment. Contain the full image; do not crop documents or stretch photos.
- On desktop the browser can grow to 1,200 px or 70% of the window, reserving at least 400 px for the board. Preserve its preferred width across reloads and temporarily constrain it in smaller windows. Pointer/keyboard resizing and fullscreen changes preserve the board camera center and all image positions.
- Show short folder names in neutral captions. Preserve the full path in tooltips and project data. Selection uses the strong mint outline; assignment does not add a competing colored frame.
- Folders use compact neutral panels. Drag the folder-and-name header to move the folder; keep its color on the folder icon. The ⋯ disclosure holds Rename, direct image counts and totals including subfolders. The slim footer shows direct images and immediate subfolders; click it or the image stack to enter. Keep entry free of redundant instructions; its count hint explains direct versus inclusive counts. Gently open the footer folder on hover or keyboard focus (150 ms); switch states without motion when reduced motion is requested. Touch enters immediately. Preserve movable positions and top-image extraction.
- Keep dropdown styling consistent across browsers while retaining native select semantics. Respect reduced motion. Keep original images, assignments and saved layout independent from presentation preferences.

## Interaction rules

Use the selected count to reveal board images and folders together. A fully visible selection leaves the camera still. Undo pans only for an entirely offscreen restored group on the current board. Preserve scale and show one actual tile when the group exceeds the viewport. Offer **Back to previous view** after a reveal and **Show in** for a different destination. Camera actions do not consume Undo history.

| Action | Result |
| --- | --- |
| Add or drag a browser image onto the board | Move it into that folder, removing its previous membership. Moving to Staging removes any folder assignment and puts the image on the working board. |
| Locate on board | Reveal selected members in place. Change only the camera; do not add a history entry. |
| Quickly drop an image over another image | Place them together in the current folder, without creating a new folder. |
| Hold an image over another for about 600 ms, then release | Create a folder from the dragged selection and target; name it inline. |
| Drop onto a named folder | Move the images into it, exclusively; new additions appear on top. |
| Drag a folder header onto empty board space, or nudge it with arrow keys | Move the stack's position on this board. |
| Drop a folder header onto another folder | Nest the whole folder there, keeping all images and descendants together. |
| Drop a folder header on an ancestor breadcrumb or Staging | Move the whole folder out to that level. |
| Move folder… in a tile, open-folder or project-list menu | Choose a new parent, or Staging for a top-level folder. Current location, self and descendant destinations are disabled. |
| Drag the top image out of a closed folder onto the board | Move it to the current parent and place it at the drop point. |
| Drag a top image into another folder | Move its membership; put it on top. |
| Drag a top image into the Image browser | Cancel the move from a folder preview; use Staging or the parent breadcrumb to move out. Staged loose images dropped in the browser return to the waiting queue. |
| Drag a loose board image into the Image browser | From Staging, return it to waiting with Undo. From a named folder, cancel and retain its membership and position; use its explicit − or Remove from “Folder name” action to return images to waiting. |
| Move to Staging | Move into Staging, where the image appears on the overview board. |
| Delete empty folder from a folder menu, its centre trash icon, or the project list | Delete only that empty container. Inside it, return to its parent. Undo restores its name and position. Folders with images or subfolders cannot be deleted this way, including parents whose subfolders are empty. |
| Delete from project in image review | Remove that project image; keep the source file. Undo can restore the project copy. |

Use **+** on one selected image or **Find similar** with several images selected on one board. Color and Subject rank candidates by distance to their closest selected example. Mixed image and folder selections remain layout-only. The first draft starts to the right of the rightmost example when clear. If blocked, it starts below that example and moves down as a group to clear images and folder tiles. A new draft chooses up to three columns to suit the current width and zoom. Use Subject or Color and choose 1–12 suggestions, defaulting to 3 and remembering the last choice for this project. Quantity changes extend the grid downward without relocating its existing slots; overlaps are allowed. One lightly tinted dashed frame surrounds the pending batch. The compact toolbar sits above it: drag its grip to move the entire draft, or focus the grip and use arrow keys (Shift for larger steps). **+ Add 3** accepts those exact preview coordinates on Staging or in the open folder. Suggestions use unsorted images only; Staging excludes images already on its board, and other folders’ assignments remain untouched. There is no other-folder checkbox in this picker. Successive accepted batches for the same source and board start below the last accepted batch, including manual draft positioning. This placement memory lasts for the current workspace session; cancellation and quantity changes do not advance it, and Undo excludes undone batches. Follow rows pans and, if necessary, reduces zoom to show the new batch with the previous batch or the rightmost example. A distant reference can fall outside the view. Image and folder coordinates remain fixed. Escape restores the previous view if the researcher has not navigated since. Use **Review** for clipped or overlapping previews. The scrollable list and the board edit the same draft. Back to board keeps the choices. Only new photos make the short in-place settling motion, with reduced motion respected. Previewing, dragging a draft, changing method/count and dismissing with X or Escape do not change membership, layout or Undo history. Completed background indexing never replaces a visible cohort. A draft is discarded when its reference/layout changes. One Undo restores former folders, waiting state, positions and stack order.

**Follow rows on Staging.** The first random preview starts near the current view center. Samples form a grid of up to three columns. The next batch starts below the last placed sample in this workspace session. The confirmed preview sets the starting column for the next row, even if its first image was skipped. The same rule applies to related suggestions for the same selection. The group can move down to clear an obstruction. Earlier batches, the images in them and folder tiles stay put. Reloading preserves placed images and starts a fresh placement sequence.

Drag **Move sample**, or focus the handle and use the arrow keys. Shift increases the step. The handle can switch sides after release. Releasing it leaves the sample in preview. Pan to another area and use **Bring sample here** to center the sample there. If retained photos overlap an existing image or folder, reposition the draft or use **Move below** before accepting. A different quantity keeps the current starting point, subject to board limits. When you reduce the quantity, the camera returns toward the original zoom if the smaller group fits. Panning or zooming manually takes precedence.

The random starter and Staging intake remember their own quantity per project, independently of related-image previews. When the starter quantity exceeds the three illustrated thumbnails, a +N more badge shows the remainder; the number field and action retain the exact total.

Random, Subject and Color previews have individual inclusion checkboxes. Clicking a photo or its checkbox toggles inclusion; excluded photos remain faint in their slots. The quantity picker requests candidates. **Place N here** for random samples and **Add N** for suggestions accept only retained images at the preview coordinates. Exclusion alone makes no project or history changes. Quantity changes keep choices for the remaining candidates; a new method or shuffle starts fresh. Skipped images remain eligible in later batches.

Drag any preview photo, including an excluded one, directly onto the current board, a folder tile or an ancestor breadcrumb to place just that image. A successful saved drop refills only that slot with the next eligible candidate; other previews retain their coordinates and inclusion choices. Exhausted slots stay vacant. Invalid drops, drops back onto a preview and Escape leave the draft unchanged. Each drop has its own Undo; while that draft stays open, Undo restores the prior occupant and inclusion state. Board drops use the pointer position, folder drops retain normal folder placement, and neither moves existing images or the camera. The shared grip still moves the whole related-preview layout without committing it. Preview placement uses the existing image history and stored formats.

Inside a folder with direct images and CLIP enabled, **Order → Similarity to this folder** ranks the project against the equal-weight mean of every readable direct member’s normalized MobileCLIP embedding. Subfolders do not contribute to the reference. A worker scores every indexed candidate using mean cosine similarity; it does not use a nearest-member match, approximate shortlist or all-pairs matrix. Browser filters apply afterwards, so **Unsorted** finds potential additions without changing the folder profile. Unreadable candidates stay at the end of the list.

The ranking stays fixed until **Refresh**, re-entering this order or navigating to another folder. Membership changes and newly imported images show a refresh reminder. Refresh keeps the current view until ready, preserves browser scroll, and waits for an active drag to end before applying results. Switching order or folder ignores late results. Empty folders and Staging do not offer this order; disabling CLIP falls back to Random. All ordering is a viewing preference: it never moves images, changes membership or pans/zooms the board. Saved projects retain the chosen order and recompute it on reopening. The old **Find similar to board** action is removed; selected-image + previews remain available. CLIP indexing still follows the Subject similarity setting.

The entire-project export includes originals and a CSV. Waiting originals go into `_Unsorted` and staged originals into `_Staging`. Each image appears once. These names are reserved only in output. Colliding folder names receive safe suffixes without changing the saved project. Export also offers visible and whole-board PNGs for the open board and the folder structure as Markdown or JSON. Use **Download project copy** for a resumable copy.

During hold-to-create, place the cue above the touch point with room for a finger. Fit the measured cue within the workspace and use a clear side when the upper edge leaves insufficient space. Keep the hold duration and release requirement independent of presentation.

Use the compact **Create folder** capsule: fill its background left to right across the 600 ms hold, then align the miniature images and show a check. Keep its label and size steady. Cancelling or changing targets resets the fill; a full capsule still requires release. Settle the new folder without opening or focusing a name input. Offer naming on its first entry instead. Respect reduced motion and keep the progress cue off the finger.

## Data and persistence

Search and folder filters remain visible as removable chips when Filters is closed. After a matching group is sorted, Continue with unsorted clears the selection and those restrictive filters, retaining Unsorted across the whole project. Images selected on the current board keep their useful selection and are labelled on board. Staging can be found by either Staging or Unsorted in the move chooser. Rename errors belong beside the name; they do not open Board actions.

Inside a folder, Unsorted plus Current folder only explains the empty result rather than presenting it as completed sorting. Show this folder’s images switches to All and keeps the current-folder filter. Continue with unsorted explicitly switches to the project-wide queue. Neither action changes memberships or image positions.

New folders are placed within the actual board viewport after saving. Returning from a folder minimally reveals its stack, preserving its anchor and the saved zoom whenever it fits. Desktop Fit is directly available in the single menu bar; mobile keeps it under Board view.

- Each image is either waiting, on Staging, or in one named folder. Waiting and staged images both count as unsorted. Parents may contain direct images and subfolders.
- Whole-folder moves rename the path prefix atomically, preserving folder IDs, direct image memberships, descendant metadata, board coordinates, folder anchors and saved cameras. Self/descendant destinations, cross-project moves and case-insensitive collisions are rejected without partial changes. The current parent is a no-op. One Undo restores the entire previous path subtree, without overwriting newer metadata. Escape cancels a header drag without saving or adding history. Stored and exported formats remain unchanged.
- Folder membership owns folder contents and export. The legacy `rootOnBoard` field records whether an unsorted image has been added to Staging; missing values preserve legacy boards. Queue state, originals, positions and analysis survive Undo and backups. Legacy `boardScope` still mirrors membership, never an independent folder location.
- Browser filters never move images or change their folder, order, layout or analysis. Browser order and position are local viewing preferences, saved separately from project data; scroll preference writes wait for scrolling to settle.
- Browser projects persist across updates on the same origin. **Download project copy** captures originals, assignments, working positions and saved analysis in a `.sortboard` file, along with folder tiles, views, browser preferences and sorting shortcuts.
- **Open project** restores an independent copy with new IDs. Research exports are separate. See the [release process](../RELEASING.md) for the upgrade check.
- Undo records up to 50 recent edits in memory. Project switching and reload end the history.
- Large collections use virtualized views and bounded thumbnail decoding. Showing a collection must not mount one element or decode one full image per project record.

## Acceptance checks

1. Import a folder; choose Keep subfolders or Start unsorted.
2. Browse all images, including assigned images; filter to Unsorted and back without losing data.
3. Compare images, create two folders, rename them and move an image between them.
4. Create and open a subfolder; return to its parent. Confirm direct and inclusive counts.
5. Extract a top image; verify its placement and new membership. Cancelled drops keep the previous state.
6. Move an image after creating a folder. The next Undo restores the movement, keeping the folder.
7. Move a browser image into an open folder, then back to Staging. Undo each move and reload. Membership, board contents and saved positions remain consistent; dragging from a folder into the browser cancels; dragging from Staging returns to waiting, with Undo.
8. Export sorted images and inspect folders, originals and CSV. Save a project file, open it in a fresh profile and check positions and views.
9. Browse and bulk-add 3,000 images with bounded rendered elements; confirm no invalid positions or duplicated records.
10. On touch, pinch over board images, pan, add/lift an extra finger and cancel a drag with a second finger. Confirm stable interface size, unchanged memberships/positions, working browser scrolling and restored camera after reload.
11. Inside a populated folder, choose Similarity to this folder with Unsorted. Confirm that images matching the combined direct contents rank first and descendants do not influence the reference. Drag an addition onto the board, retain the displayed order, then Refresh. Undo restores membership and exact positions; refresh again to restore the original profile. Check filename/status filters, Reverse, folder navigation, empty folders, disabled CLIP, a pending request and Save/reopen. Existing board positions and camera must remain unchanged by ordering.
12. Select an off-screen folder member and Locate on board. Create a folder from browser-selected off-screen images; confirm the new tile is visible and the camera stays steady. Fit, enter/return and reopen the project; retain the saved view.
13. Start from a blank Staging, change the default count, add a random batch and Undo. The welcome stays dismissed and the bottom control can add another batch. Try a small collection, skip to manual intake, create a folder, choose more images in the browser and export every original, including queued images. Reload preserves the queue and saved positions.
14. Search for Staging and Unsorted in the move chooser. Try a duplicate and blank folder name; keep validation local and recover without opening Board actions. Delete an empty folder from its tile menu, inside it and from the project list; Undo and reload. Protect populated folders and parents with empty children.
15. Close Filters while a query is active; keep it visible and removable. Move the last matching unsorted group into a folder, then Continue with unsorted. Clear the finished selection and query, retain Unsorted and show the remaining project images. Double-click a filtered image in the expanded browser without losing the thumbnail area.
16. Select two existing board images and two waiting images, then Add. Keep all four selected and the existing positions unchanged. Create a folder with all four. Rename it again; Undo restores the previous name and keeps its contents. A second Undo reverses creation.
17. Combine Unsorted with the current-folder filter inside a folder. Show its direct images locally, then continue with the global unsorted queue; keep memberships unchanged. Import a folder containing both loose and nested images and verify the separate counts before choosing how to start.

## Decisions retained for the test

- Single folder membership; no overlapping tags.
- Parent folders can hold direct images alongside subfolders.
- A folder is a movable object on the free board. The optional folder sidebar shows the same hierarchy for navigation and movement; it does not replace or rearrange the board.
- Source-folder interpretation is an import decision. Browser ordering is only a way to browse, not an automatic assignment.

## Context help

The Order selector has compact info help for every ordering option. Subject similarity and Pattern similarity use one short explanation plus a Uses reference to MobileCLIP-S0 or pHash. Help supports hover, focus, touch, Escape, outside dismissal, reduced motion and keyboard access to external links.

Additional help placements in project settings, matching, folder counts, filters, backups and Undo remain design drafts. This terminology release changes their wording without adding those popovers.

Filename ordering compares only the filename, with natural numeric order and stable ties; original source paths remain unchanged. Metadata ordering captions change with direction. Pixel count means width multiplied by height, and File modified remains the file modification timestamp.

## Staging acceptance checks

- Test each welcome action and its counterpart in **Add images** on Staging. The random sample follows the displayed waiting count and browser filters. Verify that cancelling a draft leaves assignments and Undo history intact and that the welcome stays dismissed after emptying Staging.
- Remove one or multiple staged images by button and drag. Undo restores saved positions; reload retains queue state.
- A named folder labels removal with its own name; only selected direct members return to waiting. Subfolders, other members and folder tiles stay intact. A waiting or mixed-location selection offers no current-board removal action.
- ZIP and directory exports put each original exactly once in `_Unsorted`, `_Staging` or a named folder. Project backups retain the existing v2 format and stage flags, including legacy missing flags.

The contextual +/− pair stops card drag/click propagation, remains a fixed screen size as the board zooms, and uses 44 px targets on phones. While previews are open, the compact suggestion controls replace the image’s +/− pair; closing returns those controls. The preview toolbar stays readable at every zoom and within the board pane. Staging intake and Fit reserve the bottom control area; folder boards use the full canvas. Fit never changes saved coordinates.


Selected-image previews form one coherent group near their reference in the current view. Use the grip to adjust placement. If included images overlap existing tiles, choose **Move below** or explicitly **Allow overlap**. Review cannot commit newly conflicting choices without approval. Acceptance preserves the preview camera and saves the exact draft coordinates. Existing objects keep their positions. The selected image and its +/− controls sit above neighboring folder tiles, while an open folder menu remains on top. Parent navigation may pan minimally to reveal the returned folder; it preserves the folder anchor and initialized contents.

## Intake and restore checks

When browser filters exclude the waiting queue, show **No matching images** with **Reset filters**. Use **No waiting images** only when that queue is actually empty. Later random batches follow the preceding sample. Test automatic framing and deliberate navigation separately. Existing image positions remain unchanged and Undo restores the prior state.

Backup imports retain the manifest’s image MIME type as well as the original bytes, so SVG thumbnails and originals decode after a ZIP round trip. Older untyped restored assets receive their declared type when read. This does not rewrite originals, migrate the database or change the v1/v2 archive formats.


## In-place image intake

### Folder naming and image similarity

CLIP enablement prepares the image and text encoders together on the active project page, even with no images. Both use `Xenova/mobileclip_s0` at revision `757d59c9c6870a76a4b0306f05f5061bca15c39f`, with L2-normalized 512-dimensional projections. The image encoder stays fp32, preserving saved image vectors and their cache key. The text encoder uses q8 on worker CPU, one prompt at a time, reducing combined weight downloads from about 215 MB to 88 MB (runtime and working memory are additional). Text scores can vary slightly with quantization. Transformers.js caches downloads. The text encoder scores the built-in folder labels. Images stay local.

A tab-scoped session marker records resident CLIP models. Ordinary page navigation or worker disposal clears it. If a tab is restored with the marker still present, model loading stops with an interrupted-session status until **Retry** in Project settings. Cached image ranking and ordinary sorting remain available; recovery never clears project data or saved vectors. This is a recovery heuristic, not proof of a browser crash. If the browser disallows session storage, CLIP still works without this safeguard.

The regular browser suite mocks inference. For an opt-in real-model check in WebKit and Chromium, run `node scripts/smoke-clip.mjs /path/to/cat-photo.jpg` with a disposable test photo of a cat. It downloads weights, checks matching, folder order and folder labels, rejects fp32 text downloads and verifies that worker disposal clears the session marker. Desktop WebKit cannot establish physical iPhone memory limits.

Use the selected-image picker to preview related images. The image browser can order candidates by their mean similarity to the images directly in the open folder. Filename filtering is independent of CLIP. Free-text CLIP queries have been removed.

Create-on-board uses **Untitled folder**, with suffixes for duplicate names, and does not open a naming input. Explicit optional `unnamed` and `namingPrompted` flags distinguish a default name from a researcher deliberately choosing the same words. First entry into an unnamed folder opens a compact nonmodal naming panel anchored to the title. Three candidate names are ranked by mean cosine similarity across every readable image in that folder branch, using the documented vocabulary in `folderLabels.ts`; these are vocabulary-based suggestions, not generated captions. The first is selected; arrows choose, typing edits, Enter saves and Escape keeps the folder untitled. Dismissal is remembered; its title reopens the panel. Named folders do not prompt. CLIP being disabled or unavailable still permits manual naming. The existing v2 manifest accepts and preserves the optional flags, and old manifests need no migration.

- **Random sample** opens a preview. Change the count or choose **Try other random images** before accepting. If the board is crowded, choose **Review** to check every image before adding.
- Existing image positions and folder anchors never change when adding. Both related previews and random samples can adjust the view. Manual navigation takes priority. Acceptance preserves the displayed positions.
- One shared dashed frame with a faint tint identifies the whole preview batch. Accepting fades only that decorative frame over 220 ms; the photos become opaque with a tiny 2 px lift and settle. Saved card frames stay at their previewed coordinates and can be dragged immediately. The fading frame never intercepts input. Dismissal removes it immediately, and reduced motion skips the fade and settling effects.
- The selected image's +/− controls stay inside the visible board. They flip to the photo's left when its right edge has no space, with no image movement or camera adjustment.
- Leave 6 px around the preview frame and 12 px between related cells. Keep controls within the visible board at each zoom.
- New images appear on top. Select an unwanted image and use its **−** to return it to waiting, or remove a selected batch from the menu bar. Originals, analysis and previous coordinates remain available; Undo restores the exact board state.
- The initial random sample uses the same preview and explicit acceptance as later samples. The image browser still supports direct moves and drag-and-drop.

### Context menus

Right-click offers the same commands as the visible controls. Menu/Shift+F10 opens the menu for the focused image, folder or blank region. Arrow keys, Home/End and typing navigate; Enter/Space activates; Escape restores focus. Menus stay inside the viewport, outside the zoomed canvas, and close on outside clicks, scrolling, navigation or dragging. Editable fields, links, the original image viewer and Shift-right-click retain the browser menu. On macOS, Control-click opens the app menu; Command-click toggles selection.

| Target | Actions |
| --- | --- |
| Board image | View image; Preview related images; Move to folder…; New folder; Remove from staging / “folder name” |
| Selected board images | Arrange, Move to folder…, New folder, Remove when all are on the current board, Deselect images |
| Image in a mixed selection | Row, Column, Collage, Deselect items |
| Browser image(s) | View image (single); Add to staging / Move to staging / Move to “folder name”, or Locate on board if already there; Move to folder…; New folder; Remove when all are on the current board; Deselect images (multiple) |
| Folder tile or sidebar row | Open; Rename; Move; New subfolder; Delete empty folder (disabled with an explanation until images and subfolders are removed). Tree rows also expand/collapse. |
| Preview image | View image; Add here; Move to folder…; Exclude/Include in batch |
| Blank board | New empty folder at the click position; Preview random images (Staging only); Select all direct board images; Fit board; Undo |
| Staging sidebar row | Open staging; New top-level folder |
| Blank folder hierarchy | New top-level folder; Expand all; Collapse all |
| Blank image browser | Select all displayed images using current filters; Deselect images when selected; Clear filters when active |

Right-clicking an image in the selection preserves the entire selection. Right-clicking an unselected image targets only that image. Opening or dismissing a menu does not reorder images, change saved positions or move the camera. The whole folder tile, including its cover photo, targets the folder. Creating a blank folder ignores image selection.

Preview Add here saves exactly the displayed slot position. Moving one preview uses the normal folder chooser without closing the draft. After a successful save, only that slot refills; Undo restores its previous image and inclusion choice while the draft is open. Viewing a preview or cancelling the chooser keeps all draft positions and inclusion choices. Excluding a preview is temporary and creates no Undo entry. Folder moves keep descendants and use the existing cycle checks and Undo history.
