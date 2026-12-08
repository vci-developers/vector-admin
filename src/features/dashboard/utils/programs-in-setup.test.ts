import { describe, expect, it } from 'vitest';
import type { ProgressProgramData } from './build-progress';
import { programsInSetup } from './programs-in-setup';

const program = (
    programId: number,
    imageCounts: number[],
): ProgressProgramData => ({
    program: { programId, name: `Program ${programId}`, country: 'Nigeria' },
    snapshot: {
        programId,
        sites: [],
        sessions: [],
        specimenCounts: imageCounts.map((imageCount, index) => ({
            sessionId: index + 1,
            specimenCount: imageCount,
            imageCount,
            groups: [],
        })),
        collectionCycles: [],
        fetchedAt: 0,
    },
});

describe('programsInSetup', () => {
    it('lists Programs that have never uploaded an image', () => {
        expect(
            programsInSetup([
                program(10, [0]),
                program(9, [0, 4]),
                program(11, []),
            ]),
        ).toEqual([10, 11]);
    });
});
