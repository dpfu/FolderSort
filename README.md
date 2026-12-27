# Folder Sort

Sort images into folders and subfolders, then export the originals in that structure. Images and projects stay in your browser.

[Open Folder Sort](https://dpfu.github.io/FolderSort/)

[Roadmap](ROADMAP.md) / [Changelog](CHANGELOG.md) / [Release process](RELEASING.md)

**Folder Sort 0.4.3 (local candidate)** keeps related images clear of earlier work and helps you find a selection or the result of Undo. Open Help on either screen to check the running version. Projects live in the browser profile and site where you created them. Keep a saved copy before changing browsers or clearing site data.

**In planning.** [Folder Sort 0.5.0 / Beautiful Human Interface Edition](docs/RELEASE_0.5.0.md) will focus on reviewing names across several folders while keeping the board in view.

## Start or continue sorting

An empty project offers **Random sample**, **Choose an image** and **Browse all**. You can also skip this screen. Use **Add images** at the bottom of Staging to return to any of these actions. Opening a collection or selecting an example leaves the project unchanged until you add images.

**Follow rows** places the next random preview below the last sample during the current workspace session. Drag **Move sample** to position the group, or focus it and use the arrow keys. Hold Shift for larger steps. Use **Place 3 here** to confirm three images, or **Review** to check a compact preview. Unchecked images stay available for future samples. Skipping the first image preserves the starting column of the next row.

The camera pans first and zooms out when necessary to show the previous sample and the new preview. If you reduce the quantity, the preview can return to its original scale. Manual zoom and pan take priority. You can pan to another part of the board and choose **Bring sample here**. If the sample overlaps existing work, move it or choose **Move below**. Escape cancels the preview and restores the earlier view unless you navigated manually. One Undo reverses the addition.

Select one image and press **+**, or select several images on the same board and choose **Find similar**. Color works without a model. Subject requires CLIP. Each candidate is ranked by its closest selected example. The first group starts to the right of the example when clear. If images or folders block that space, the preview moves together to a clear row below. Further groups follow the last batch for the same selection. If the previews cannot all be inspected together, choose **Review** to see a scrollable list. Uncheck any image to skip it for this batch only. **Add** places the included images. One **Undo** reverses the batch.

If you drag related images over existing work, **Move below** clears the obstruction. Choose **Allow overlap** only for deliberate layering. Changing the position or included images requires fresh confirmation. Both Add and Review use the same draft.

## Move a selection on the board

1. Shift-click images and folder tiles, or choose **Select** and draw a box. On touchscreens, choose **Select** and tap the items. A green check marks each selected item.
2. With folders selected, choose **Done** if Select mode is active. Drag a selected image or a folder header to move everything together. You can also choose **Arrange** and pick **Row**, **Column** or **Collage**.
3. Press Escape to cancel a drag. Use **Undo** to restore the previous positions after a move.

Click the selected count to **Show selection** on the current board. This can zoom out to show the group. **Fit board** includes everything on the board. If Undo restores items entirely out of sight, the view pans to them at the current zoom. Choose **Back to previous view** to return. For items restored on another board, choose **Show in** followed by its name.

A folder counts as one tile. Its contents and internal layout stay intact. Dropping a mixed selection over another folder only changes positions on the current board. To change assignments, deselect the folders and work with images alone.

## Run locally

```bash
npm ci
npm run dev
```

Changes save automatically in this browser. Use **Download project copy** to download a `.sortboard` file and **Open project** to continue in another browser or device. It includes original images, folders, board positions, saved views, browser preferences and sorting shortcuts. Existing project backup ZIPs still open.

Use **Export** for original images arranged in folders with an assignments CSV, board PNGs, or the folder structure as Markdown/JSON. These are research outputs; the `.sortboard` file is the resumable project.

### Duplicate paths

Adding the same relative path again skips it, including overlapping imports in two tabs. If you delete an image, import a replacement at that path and undo the deletion, Folder Sort keeps both. The replacement keeps its name and the restored image gets a free name such as `case (2).svg`.

Older projects with repeated paths are recovered when opened. The first entry keeps its path. Each additional image keeps its own original bytes, folder and position. Expand the duplicate path notice on the project screen to see the new names. The assignments CSV retains the source path in `original_path`. Save a new project file to take the recovered names with you.

### Import and export integrity

Folder Sort checks the ZIP checksums in project files before importing them. If a check fails, the current project stays open. Try another copy of the backup. A project folder has no ZIP checksums. Choose a single backup folder with its own `project.json`. If you previously opened a parent directory containing several backups, compare the images with the originals. Reopen the intended backup separately if needed. The app cannot identify a previous mix-up from file sizes alone.

**Keep subfolders** preserves spaces at the edges of source labels. For sorted ZIP and folder exports, Folder Sort assigns distinct destination names when spelling, capitalization or Unicode normalization would cause a collision. Use `assignments.csv` to match original paths and folder labels to the exported files.

Once the app has loaded, both board PNG exports work offline.

### Recover a project from an earlier version

Keep your old backup. If it failed to open because of a reserved folder name or a position beyond the board, try opening it in 0.3.1. Older top-level folders named `_unassigned` keep their names and contents. To move a nested folder with that name to Staging, rename it first.

Open the affected board to place any images that the old automatic grid pushed beyond the board limit. Folder Sort keeps valid positions, assignments and originals. Save a new copy and reopen it to check the result.

Edit a project in one tab at a time. If another tab changes an image’s position or assignment, Arrange and its Undo refuse the conflicting edit. Reload the project to see the latest saved state. Concurrent editing is still unsupported.

### Unavailable previews

Folder Sort checks originals locally in the background, including images outside the current view and projects with CLIP disabled. Expand the preview warning on the project screen or in the image browser to see the file paths. The project total includes these files. Unsupported files and duplicate paths skipped during import are counted separately.

A missing preview can reflect browser support or a damaged file. Check the original before removing it. Folder Sort keeps the original bytes and assignments in saved projects and exports. Reopening the project retries failed checks.

### Comparing assignments over time

Both sorted exports include one `assignments.csv` row per image. Read it as UTF-8 CSV and keep identifiers as text.

| Column | Meaning |
| --- | --- |
| `original_path` | Source path. Two recovered images can share a path. |
| `category` | Full folder path in the project, including the original spelling. |
| `exported_path` | Location in this export, including any suffix added to prevent a filename collision. |
| `image_id` | Image record in the local project. Use this to compare repeated exports. |
| `status` | `waiting` in the unsorted queue, `staged` on Staging, or `assigned` in a folder. |
| `folder_id` | Assigned folder, blank for waiting and staged images. |
| `parent_folder_id` | Immediate parent of the assigned folder, blank for top-level folders and unassigned images. |

The IDs already exist in browser storage. They survive reloads, folder renames and moves within that project. Opening a saved file creates an independent project with fresh IDs. A newly imported replacement also has a different image ID, even if it uses the same filename.
