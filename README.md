# Folder Sort

Sort images into folders and subfolders, then export the originals in that structure. Images and projects stay in your browser.

[Open Folder Sort](https://dpfu.github.io/FolderSort/)

[Changelog](CHANGELOG.md)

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
