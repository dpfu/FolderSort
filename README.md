# Folder Sort

Sort images into folders and subfolders, then export the originals in that structure. Images and projects stay in your browser.

[Open Folder Sort](https://dpfu.github.io/FolderSort/)

[Roadmap](ROADMAP.md) / [Changelog](CHANGELOG.md) / [Release process](RELEASING.md)

**Folder Sort 0.3.0** is a local release candidate. The published version is 0.2.0. Open Help on either screen to check the running version. Projects live in the browser profile and site where you created them. Keep a saved copy before changing browsers or clearing site data.

## Move a selection on the board

1. Shift-click images and folder tiles, or choose **Select** and draw a box. On touchscreens, choose **Select** and tap the items. A green check marks each selected item.
2. With folders selected, choose **Done** if Select mode is active. Drag a selected image or a folder header to move everything together. You can also choose **Arrange** and pick **Row**, **Column** or **Collage**.
3. Press Escape to cancel a drag. Use **Undo** to restore the previous positions after a move.

A folder counts as one tile. Its contents and internal layout stay intact. Dropping a mixed selection over another folder only changes positions on the current board. To change assignments, deselect the folders and work with images alone.

## Run locally

```bash
npm ci
npm run dev
```

Use **Save project** to download a `.sortboard` file and **Open project** to continue in another browser or device. It includes original images, folders, board positions, saved views, browser preferences and sorting shortcuts. Existing project backup ZIPs still open.

Use **Export** for original images arranged in folders with an assignments CSV, board PNGs, or the folder structure as Markdown/JSON. These are research outputs; the `.sortboard` file is the resumable project.

### Duplicate paths

Adding the same relative path again skips it, including overlapping imports in two tabs. If you delete an image, import a replacement at that path and undo the deletion, Folder Sort keeps both. The replacement keeps its name and the restored image gets a free name such as `case (2).svg`.

Older projects with repeated paths are recovered when opened. The first entry keeps its path. Each additional image keeps its own original bytes, folder and position. Expand the duplicate path notice on the project screen to see the new names. The assignments CSV retains the source path in `original_path`. Save a new project file to take the recovered names with you.

### Import and export integrity

Folder Sort checks the ZIP checksums in project files before importing them. If a check fails, the current project stays open. Try another copy of the backup. A project folder has no ZIP checksums.

**Keep subfolders** preserves spaces at the edges of source labels. For sorted ZIP and folder exports, Folder Sort assigns distinct destination names when spelling, capitalization or Unicode normalization would cause a collision. Use `assignments.csv` to match original paths and folder labels to the exported files.

Once the app has loaded, both board PNG exports work offline.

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
