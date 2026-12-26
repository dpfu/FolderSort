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

**Next, validate with researchers.** Observe a manual, inductive pass and a suggestion-led pass over the same small collection. Use existing random batches, related-image previews and folder ordering as the starting point.

- Can someone begin with a random sample, build categories and finish without enabling a model?
- Can someone begin with examples, review a guided batch, reject individual suggestions and switch back to manual work without losing context?

Use observed friction to choose changes to batch controls and previews. Require an explicit action to accept suggestions. Verify that dismissing a preview leaves the board and assignments unchanged.

## 0.5.0 / Record how categories evolve

**Explore.** Test whether folder descriptions, short research memos or named snapshots answer the question “What changed between these two passes?” Prototype the smallest useful comparison. Decide with researchers which provenance to retain and how to keep sensitive notes out of shared exports by default.

## 1.0 / Validated research use

Plan a stable release after independent researchers can complete repeated sessions, recover from an interruption and interpret the outputs. Document supported browsers, tested collection sizes, backup and recovery limits, and the compatibility commitments supported by those trials.
