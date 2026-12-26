import type * as React from 'react';
import type { BoardEdit } from './boardEdit';
import type { SimilarMatch } from './imageAnalysis';
import type { SimilarityMethod } from './SimilarImageAdd';
import type { LibraryImage, LibraryCategory } from './libraryStore';
import type { ContentIndex } from './useContentAnalysis';
import type { ImageAnalysis } from './useImageAnalysis';
import type { BoardMove } from './useImageIntake';
import { imageOnScopeBoard } from './stashBoard';
import { similarityCandidates, similarityReferences } from './similarityScope';
type Options = {
  busy: boolean;
  saving: boolean;
  scopeId: string | null;
  imagesRef: React.MutableRefObject<LibraryImage[]>;
  clipEnabled: boolean;
  similarityMethod: SimilarityMethod;
  analysis: Pick<ImageAnalysis, 'ensure' | 'client' | 'colors'>;
  content: Pick<ContentIndex, 'progress' | 'ensureReferences' | 'similar'>;
  currentStash?: LibraryCategory;
  framedFolders: Set<string>;
  intake: { settle: (moves: BoardMove[]) => void };
  setAnalysisNotice: (notice: string) => void;
  raiseIncoming: (ids: string[]) => void;
  onPlaceOnBoard: (moves: BoardMove[]) => BoardEdit;
};
/** Only explicitly selected board images contribute to a preview. */
export function useWorkspaceMatching(options: Options) {
  const {
    busy,
    saving,
    scopeId,
    imagesRef,
    clipEnabled,
    similarityMethod,
    currentStash,
    framedFolders,
    intake,
    setAnalysisNotice,
    raiseIncoming,
    onPlaceOnBoard,
  } = options;
  const { ensure: ensureAnalysis, client: analysisClient, colors } = options.analysis;
  const {
    progress: clipProgress,
    ensureReferences: ensureClipReferences,
    similar: similarContent,
  } = options.content;
  const drawSize = 3;
  const findSimilarImages = async (
    examples: string[],
    method: SimilarityMethod = similarityMethod,
    count = drawSize,
  ): Promise<SimilarMatch[]> => {
    if (method === 'color') await ensureAnalysis('color');
    const current = imagesRef.current;
    const references = similarityReferences(current, scopeId, new Set(examples));
    if (!references.length || references.length !== examples.length) throw new Error('The selected examples changed. Select them again.');
    const candidates = similarityCandidates(
      current,
      scopeId,
      new Set(references.map((image) => image.id)),
      false,
    ).filter((image) => !imageOnScopeBoard(image, scopeId));
    if (!candidates.length) return [];
    if (method === 'clip') {
      if (!clipEnabled) throw new Error('Subject similarity is off in project settings.');
      const referenceIds = await ensureClipReferences(references.map((image) => image.id));
      if (referenceIds.length !== references.length) throw new Error('Could not read every selected example. Check the selection and try again.');
      // Prepare a bounded starter pool on first use. Matching a single indexed
      // candidate is arbitrary; a small cohort makes the first add meaningful
      // without waiting for a large corpus to finish indexing.
      let matches = await similarContent(
        candidates.map((image) => image.id),
        referenceIds,
        count,
      );
      if (
        (clipProgress.done < Math.min(imagesRef.current.length, 13) || !matches.length) &&
        !['paused', 'error'].includes(clipProgress.phase)
      ) {
        await ensureClipReferences(candidates.slice(0, 12).map((image) => image.id));
        matches = await similarContent(
          candidates.map((image) => image.id),
          referenceIds,
          count,
        );
      }
      return matches;
    }
    const samples = colors(references);
    if (samples.length !== references.length) throw new Error('Could not read every selected example. Check the selection and try again.');
    return analysisClient().similarColors(colors(candidates), samples, count);
  };
  const acceptSimilarPreview = async (
    matches: SimilarMatch[],
    moves: BoardMove[],
  ): Promise<BoardEdit> => {
    if (
      busy ||
      saving ||
      !matches.length ||
      matches.length !== moves.length
    )
      return { status: 'unchanged' };
    const current = imagesRef.current,
      byId = new Map(current.map((image) => [image.id, image]));
    const references = new Set(matches.map((match) => match.referenceId));
    const allowed = new Set(
      similarityCandidates(current, scopeId, references, false)
        .filter((image) => !imageOnScopeBoard(image, scopeId))
        .map((image) => image.id),
    );
    // A stale draft must never take an image that has since been moved elsewhere.
    if (
      matches.some(
        (match) =>
          !allowed.has(match.id) ||
          !byId.get(match.referenceId) ||
          !imageOnScopeBoard(byId.get(match.referenceId)!, scopeId),
      ) ||
      moves.some((move) => !matches.some((match) => match.id === move.id))
    )
      return { status: 'unchanged' };
    const edit = onPlaceOnBoard(moves);
    if (edit.status !== 'accepted') return edit;
    framedFolders.add(scopeId || 'root');
    intake.settle(moves);
    raiseIncoming(moves.map((move) => move.id));
    setAnalysisNotice(
      `${scopeId ? 'Moved' : 'Added'} ${moves.length} ${moves.length === 1 ? 'image' : 'images'} ${scopeId ? 'into ' + currentStash?.name.split('/').at(-1) : 'to Staging'}.`,
    );
    return edit;
  };
  return { findSimilarImages, acceptSimilarPreview };
}
