# Folder Sort 0.5.0 / Beautiful Human Interface Edition

**Release plan, 27 December 2026.** Proposed work based on the 0.4.2 local candidate at `ea9687c`. The [roadmap](../ROADMAP.md) tracks sequencing. The [workflow](WORKFLOW.md#folder-naming-and-image-similarity) describes what works today.

## The moment to design for

A researcher has arranged twelve images into four folders. One holds three bridges. **Suggest names** puts *Bridges* on that tile. The researcher switches to a study vocabulary and sees *Crossings* instead. The researcher types *River crossings*, skips the folder they are still thinking about and chooses **Apply 3 names**. The images stay exactly where they put them. One **Undo folder names** restores the earlier labels.

The question for a first trial is whether someone can explain which names will change, why those terms appeared and how to get back to their own arrangement.

## Before 0.5 / Keep the board predictable

Two cases reproduced on 0.4.2 with synthetic images in Chromium, Firefox and WebKit motivate the 0.4.3 fixes. Turn both cases into regression tests.

| Reproduce | Expected behavior after the fix |
| --- | --- |
| Place three random images in a row. Select the leftmost and add three related images using Color. Two existing card centers were covered in all nine runs across 1024, 1280 and 1440 px widths. | Start to the right when clear. Otherwise preview the intact group in the next clear row below, aligned to the reference. Check occupied images and folder tiles again on Add and Review. Offer **Move below** for a manual overlap and require confirmation to keep the overlap. Keep existing work in place. |
| Arrange three staged images in a column, pan until the board looks empty, then Undo. At 1280 x 800 the database restored the row in all three engines while every image stayed offscreen. | Reveal an entirely offscreen result on the same board with minimal pan at the current scale. Offer a way back to the previous view. For another board, offer **Show in folder** and let the researcher choose. |

Also make the selection count a shortcut to **Show selection**. Distinguish **Saved in this browser**, **Download project copy** and **Export**. Confirm local writes before reporting success.

## 0.5.0 scope

### 1. Review names in place

- **Name folders** works on selected sibling folders on the current board. With no selection, offer all eligible folders on that board and show the count. For a mixed selection, show the eligible folder count and leave images alone. With only images selected, disable this command.
- Only folders explicitly marked `unnamed` qualify. Respect a researcher who typed “Untitled folder” as a name. Keep the existing single-folder editor available.
- Open a side inspector. Keep the board visible, mark provisional labels **Draft** and show each folder's current name, representative images and number of readable images used, including descendants. Report unavailable previews separately.
- Allow manual entry immediately, including for empty folders and with CLIP disabled. **Suggest names** starts ranking only on request. Offer up to three alternatives per folder. A skip lasts for this pass only.
- Changing vocabulary refreshes untouched suggestions. Preserve typed edits, chosen alternatives and skips. Never let a late response overwrite newer input. Cancel discards the draft, restores focus and leaves project data and history untouched.

### 2. Make the vocabulary explicit

Today CLIP ranks a built-in list of 97 terms by mean similarity across readable images in a folder branch. The prototype uses scripted examples. It provides no evidence that the model understands a term like *Crossings*.

Start with the existing ranker. Offer **Built-in** and **Study terms** as distinct sources. For the first trial, paste one term per line and keep the list in memory for the active project session. Explain that lifetime before entry. Clear it on project switch. Keep unused terms out of backups and exports. Accepted names become ordinary folder names and will appear in outputs.

Check terms against the worker's current 160-label limit before ranking. Explain invalid or excess entries without silently truncating the list. If the model is unavailable, keep the list usable for manual selection. Test concrete and interpretive terms separately before enabling automatic ranking of study terms.

### 3. Apply and undo as one change

Validate the proposed final sibling names together, including conflicts with untouched folders. Show each conflict beside its field. Keep edits available for correction. The action label counts included changes.

Recheck the active project, folder IDs, parent relationships, affected branches and draft inputs at commit. Reject stale work. Write all affected names, descendant paths and naming flags in one transaction. A loop of independent single-folder renames can leave a partially named project.

Record one independent history entry after success. Undo restores the previous names and naming flags together without rolling back unrelated metadata. Refuse a conflicting Undo safely. Preserve originals, IDs, memberships, hierarchy, shortcuts, board positions and saved views. No storage migration or export format change is planned.

### 4. Carry the design across the workspace

Use the [interface principles](WORKFLOW.md#interface-principles) on the project screen, board, image browser and inspector. Start with the controls used while sorting.

| Surface | Visible change | Check |
| --- | --- | --- |
| Workspace bar | Keep location, zoom and Undo in predictable places. Show the operation name in the Undo menu item. | Selecting a mixed group or opening the inspector leaves navigation reachable. |
| Selection | Keep **Selecting / Done** visible while the tool is active. Show mixed counts such as **2 images, 1 folder**. | People can predict whether the next drag selects or moves. |
| Image actions | Use **Find similar** for one or many examples. Group **Return to waiting** with movement actions. | People can identify the destination before removing an image from Staging. |
| Board and inspector | Use a neutral canvas, restrained mint accents, system type, visible focus, checks for selection and dashed outlines for previews. | The states remain distinguishable in grayscale. Full images retain their proportions. Opening the inspector never rearranges tiles. |

## Build and verification order

1. **Manual pass first.** Build selection, draft editing and cancellation with CLIP off. Test keyboard navigation, Escape, touch, reduced motion and focus return before adding inference.
2. **Persistence and Undo.** Test nested paths, duplicate names, deliberately named folders, concurrent edits, interrupted writes, Undo and reload. Inject a failure during the batch and compare the stored records before and after.
3. **Assisted pass.** Reuse the current worker. Exercise delayed results, mixed readable and unreadable images, offline use, vocabulary changes and project switches. Check actual rankings separately from mocked browser tests.
4. **Visual and upgrade review.** Compare the same synthetic collection on a laptop and landscape tablet, including rotation with a draft open. Run the [release checks](../RELEASING.md#prepare-and-verify-locally) against the then-published version. Reopen populated browser projects in place and verify originals, IDs, assignments, names, flags and positions before any edits.
5. **Research trial.** Alternate manual and assisted naming across comparable sets. Include an ambiguous folder and an unsuitable vocabulary. Ask which suggestions changed the interpretation. Record accepted, edited and skipped names with consent. If study terms mislead, retain manual choice and defer their automatic ranking.

## Release decision

Hold the candidate for any unexplained project change, partial rename, unsafe Undo or loss of the manual workflow. Record the baseline, tested devices, model results, unresolved limits and proposed scope cuts. Update Help, README, changelog and package versions when the candidate exists. Publication requires a separate decision.

Pinning a reference for comparison, named snapshots, replay, general Redo and automatic grouping remain separate proposals. None is needed for the naming pass.
