# Folder Sort roadmap

Folder Sort helps researchers develop categories by looking at images, trying arrangements and revising assignments. Researchers should be able to work entirely by hand, ask for suggestions when useful and return to the same project after an update.

The sequence below describes priorities. Version 0.2.0 is the first versioned release. Later milestones can change after research sessions. See the [changelog](CHANGELOG.md) for implemented changes and the [release process](RELEASING.md) for verification and publication.

## 0.2.0 / Reliable research workspace

**Released 26 December 2026.** Protect work already stored in the browser. Make it clear where an image went, how to resume work and what an export contains.

- Reopen existing projects in place. Recover duplicate paths without losing originals or moving images. Flag unreadable previews separately from skipped files.
- Keep **Save project** and **Open project** separate from research exports. Include assignment status and local record IDs in the one assignments CSV.
- Support Row, Column and Collage for selected images and similarity ordering for the open folder. Keep manual sorting available with CLIP off.

The release checks cover upgrades from the previous published build, recovery, saving and reopening, export and interaction. An unexplained change to a stored original, membership, position or project identity blocks release.

## 0.3.0 / Move images and folders together

**Released 26 December 2026.** Researchers can move a cluster of images and folders together on Staging or inside a folder.

1. Begin with lasso and Shift-click across images and folder tiles on the same board. Show what is selected and make cancellation predictable.
2. Drag the selection as a group, preserving the offsets between tiles. Extend Row, Column and Collage to mixed selections with each folder treated as one tile.
3. Check overlapping tiles, nested folders, zoom, touch, cancellation and reload. A single Undo must restore all moved tiles. Contents, internal layouts, parent relationships and assignments stay intact.

This version limits mixed selections to layout on one board. Moving a mixed selection into another folder remains a separate design decision.

## 0.4.0 / Different ways to start and continue sorting

**Released 26 December 2026.** Folder Sort is a spatial workspace. Researchers decide which examples matter, where images belong and when to ask for computational help. The full manual workflow must work with model assistance off.

- Offer three actions on first entering an empty Staging board with waiting images. **Random sample** previews a chosen number of waiting images. **Choose an image** lets someone deliberately pick a starting example. **Browse all** opens the collection for inspection without placing anything. Allow dismissal. Resume existing projects directly where the researcher left off.
- Keep the same actions available from **Add images** on Staging throughout the project. Preserve board positions and browser filters. Show the eligible count for sampling and distinguish images already placed from those still waiting. Browsing alone never changes assignments.
- Let a researcher select one or several images on a board and explicitly request **Find similar**. Keep the examples identifiable. Test how researchers expect several examples to influence results before settling on a ranking method.
- Keep previews spatial. When needed, pan the board once by the smallest distance that reveals the suggestions and their controls while retaining the reference where possible. Leave zoom and tile coordinates alone. If the group cannot fit, try a narrower layout or a scrollable review of the same draft. Respect manual navigation and reduced motion. Cancel restores the prior view unless the researcher took over navigation.
- Unchecking skips an image for this batch only. Never infer a lasting preference. Show the included count and destination, require explicit acceptance and support one Undo. Cancellation leaves records and Undo history intact.

Validate both manual and assisted passes on the same collection. Include edge positions, small screens, keyboard and touch, cancel, Undo and reopening a browser-local project after an upgrade. Check that researchers can predict what will move and can resume manual work at any time.

## 0.4.1 / Follow rows

**Released 27 December 2026.** Random samples follow the previous batch down the board during the current session. Move the preview before confirming to start a new row elsewhere. The camera follows the latest rows while preserving manual navigation and existing image positions. Reloading preserves placed images and starts a fresh sequence.

## 0.4.2 / Keep placement predictable

**Included in 0.4.3 on 27 December 2026.** Keep rows aligned through repeated exclusions. Restore the opening scale when a smaller preview fits and preserve manual navigation. Keep the handle under the pointer during a drag. Test the same sequence on a laptop and a landscape tablet, including a change of orientation. Row history still lasts for one workspace session.

## 0.4.3 / Keep work in sight

**Released 27 December 2026.** Keep related previews clear of existing images and folder tiles unless the researcher confirms an overlap. Reveal an offscreen result after Undo and let researchers locate a selection without fitting the entire board. Distinguish saving in this browser from downloading a project copy and exporting research outputs. See the [reproductions and expected behavior](docs/RELEASE_0.5.0.md#before-05--keep-the-board-predictable).

## 0.5.0 / Beautiful Human Interface Edition

**Planned release.** After arranging images by hand, review names for several untitled folders in place. Compare built-in suggestions with study terms, edit or skip individual drafts and apply the chosen names together. One Undo restores the previous names. Manual naming stays available with CLIP off.

Carry the same visual language through the project screen, workspace, image browser and naming inspector. Keep the images prominent and preserve spatial landmarks. See the [release plan and acceptance checks](docs/RELEASE_0.5.0.md) and [interface principles](docs/WORKFLOW.md#interface-principles).

## After 0.5.0 / Research trials

The following targets are provisional. A trial can change the sequence or scope.

- **0.5.1 / Pin and compare trial.** Hold one reference in view while browsing another folder. Return to the original board, selection and scale without copying or moving images. Evaluate the prototype before assigning a public feature release.
- **0.6.0 / How did the categories evolve?** Try folder descriptions, short memos and named snapshots. Follow an image through a split, merge or reassignment across sessions. Keep replay read-only and private notes out of shared exports by default.
- **Toward 1.0 / Would proposed groups help?** Explore optional clusters and preliminary sorting alongside a manual arrangement. Study whether early suggestions steer interpretation. Researchers must be able to inspect, revise and discard a proposal without disturbing their own work.

## 1.0 / Validated research use

Plan a stable release after independent researchers can complete repeated sessions, recover from an interruption and interpret the outputs. Document supported browsers, tested collection sizes, backup and recovery limits, and the compatibility commitments supported by those trials.
