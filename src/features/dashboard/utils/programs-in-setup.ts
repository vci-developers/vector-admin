import type { ProgressProgramData } from './build-progress';

/**
 * Programs still being set up: none of their Sessions has ever uploaded an
 * image, whatever the period. They leave setup with their first scan.
 */
export function programsInSetup(programs: ProgressProgramData[]): number[] {
    return programs
        .filter(({ snapshot }) =>
            snapshot.specimenCounts.every(counts => counts.imageCount === 0),
        )
        .map(({ program }) => program.programId)
        .sort((a, b) => a - b);
}
