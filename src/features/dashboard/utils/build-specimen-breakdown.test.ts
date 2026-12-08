import { describe, expect, it } from 'vitest';
import type { ProgressProgramData } from './build-progress';
import { buildSpecimenBreakdown } from './build-specimen-breakdown';

const SEPTEMBER = Date.UTC(2026, 8, 15, 12);

const group = (
    species: string | null,
    sex: string | null,
    abdomenStatus: string | null,
    count: number,
) => ({ species, sex, abdomenStatus, count });

const data: ProgressProgramData[] = [
    {
        program: { programId: 4, name: 'Kenya reporting', country: 'Kenya' },
        snapshot: {
            programId: 4,
            sites: [
                {
                    siteId: 1,
                    name: null,
                    locationHierarchy: { County: 'Turkana' },
                },
            ],
            sessions: [
                {
                    sessionId: 1,
                    siteId: 1,
                    submittedAt: SEPTEMBER,
                    collectionDate: SEPTEMBER,
                    deviceId: 1,
                    type: 'SURVEILLANCE',
                    latitude: null,
                    longitude: null,
                },
            ],
            specimenCounts: [
                {
                    sessionId: 1,
                    specimenCount: 13,
                    imageCount: 13,
                    groups: [
                        group('Anopheles stephensi', 'Female', 'Gravid', 2),
                        group(
                            'Anopheles stephensi (suspected)',
                            'Female',
                            'Fully Fed',
                            1,
                        ),
                        group('Anopheles stephensi', 'Female', null, 1),
                        group('Anopheles stephensi', 'Male', 'Unfed', 3),
                        group('Anopheles stephensi', 'Unknown', null, 1),
                        group('Non-Mosquito', 'Female', 'Unfed', 2),
                        group(null, null, null, 3),
                    ],
                },
            ],
            collectionCycles: [],
            fetchedAt: SEPTEMBER,
        },
    },
];

describe('buildSpecimenBreakdown', () => {
    it('splits a species by sex, and only its females by abdomen status', () => {
        expect(
            buildSpecimenBreakdown(data, { from: '2026-09', to: '2026-09' }),
        ).toEqual([
            {
                country: 'Kenya',
                species: 'Anopheles stephensi',
                specimens: 8,
                sex: { female: 4, male: 3, unknown: 1 },
                abdomen: { unfed: 0, fullyFed: 1, gravid: 2, unknown: 1 },
            },
            {
                country: 'Kenya',
                species: 'Non-Mosquito',
                specimens: 2,
                sex: null,
                abdomen: null,
            },
            {
                country: 'Kenya',
                species: null,
                specimens: 3,
                sex: null,
                abdomen: null,
            },
        ]);
    });

    it('leaves out sessions outside the period', () => {
        expect(
            buildSpecimenBreakdown(data, { from: '2026-10', to: '2026-10' }),
        ).toEqual([]);
    });
});
