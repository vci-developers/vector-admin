import type { ProgressSnapshot } from '@/api/admin/load-progress-snapshot';
import type { ProgressDashboard } from '@/api/progress/validation/progress-schema';
import type {
    ProgressSession,
    ProgressSessionCount,
} from '@/api/progress/validation/progress-snapshot-schema';
import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { buildProgress, type ProgressProgramData } from './build-progress';
import { buildSpecimenBreakdown } from './build-specimen-breakdown';
import { buildProgressReport } from './build-progress-report';

const JULY = Date.UTC(2026, 6, 15, 12);
const AUGUST = Date.UTC(2026, 7, 15, 12);
const SEPTEMBER = Date.UTC(2026, 8, 15, 12);
const GENERATED_AT = Date.UTC(2026, 9, 10, 12);

const counts = (
    sessionId: number,
    imageCount: number,
    specimenCount = imageCount,
): ProgressSessionCount => ({
    sessionId,
    specimenCount,
    imageCount,
    groups: [],
});

function collection(
    sessionId: number,
    siteId: number,
    submittedAt: number,
    type: ProgressSession['type'] = 'SURVEILLANCE',
): ProgressSession {
    return {
        sessionId,
        siteId,
        submittedAt,
        collectionDate: SEPTEMBER + 86_400_000,
        deviceId: 20,
        type,
        latitude: null,
        longitude: null,
    };
}

function program(
    programId: number,
    country: string,
    snapshot: Partial<ProgressSnapshot>,
): ProgressProgramData {
    return {
        program: { programId, country, name: `${country} reporting` },
        snapshot: {
            programId,
            sites: [],
            sessions: [],
            specimenCounts: [],
            collectionCycles: [],
            fetchedAt: GENERATED_AT - 60_000,
            ...snapshot,
        },
    };
}

const household = (siteId: number, district: string) => ({
    siteId,
    name: null,
    district,
    villageName: 'Collection village',
    houseNumber: `House ${siteId}`,
    locationHierarchy: {},
});

const data: ProgressProgramData[] = [
    program(1, 'Uganda', {
        sites: [
            household(1, 'Gulu'),
            household(2, 'Gulu'),
            household(11, 'Other'),
        ],
        sessions: [
            collection(1, 1, AUGUST),
            collection(2, 1, SEPTEMBER),
            collection(3, 2, SEPTEMBER),
            collection(4, 1, AUGUST, 'CALIBRATION'),
            collection(5, 11, AUGUST),
            collection(6, 1, JULY),
        ],
        specimenCounts: [
            counts(1, 2, 2),
            counts(2, 2, 1),
            counts(3, 0, 1),
            counts(4, 1),
            counts(5, 1),
            counts(6, 1),
        ],
    }),
    program(2, 'Colombia', {
        sites: [1, 2].map(siteId => ({
            siteId,
            name: null,
            district: 'Antioquia',
            villageName: 'Medellín',
            locationHierarchy: {},
        })),
        sessions: [collection(1, 1, AUGUST), collection(2, 2, SEPTEMBER)],
        specimenCounts: [counts(1, 2, 1), counts(2, 1)],
    }),
    program(3, 'Ghana', {
        sites: [household(1, 'Ada East')],
        sessions: [collection(1, 1, AUGUST), collection(2, 1, SEPTEMBER)],
        specimenCounts: [counts(1, 0, 1), counts(2, 2, 1)],
    }),
    program(4, 'Kenya', {
        sites: [household(1, 'Turkana')],
        sessions: [{ ...collection(1, 1, AUGUST), deviceId: null }],
    }),
    program(6, 'Cameroon', {
        sites: [1, 2].map(siteId => ({
            siteId,
            name: null,
            district: null,
            locationHierarchy: {
                Region: 'North',
                'Health District': 'Garoua',
                'Health Centre': `Centre ${siteId}`,
            },
        })),
        sessions: [collection(1, 1, AUGUST), collection(2, 2, SEPTEMBER)],
        specimenCounts: [counts(1, 1)],
    }),
];

/** The rows under the first header row starting with `header`, to a blank. */
function rowsUnder(
    sheet: ExcelJS.Worksheet,
    header: string,
): ExcelJS.CellValue[][] {
    let start = 0;
    sheet.eachRow(row => {
        if (!start && row.getCell(1).value === header) start = row.number + 1;
    });
    const rows: ExcelJS.CellValue[][] = [];
    for (let index = start; start > 0 && index <= sheet.rowCount; index++) {
        const row = sheet.getRow(index);
        if (!row.hasValues) break;
        rows.push(
            Array.from(
                (row.values as ExcelJS.CellValue[]).slice(1),
                value => value ?? null,
            ),
        );
    }
    return rows;
}

describe('downloaded progress workbook reconciliation', () => {
    it.each([
        {
            label: 'selected period',
            from: '2026-08',
            expectedScans: 10,
            ugandaScans: 4,
        },
        {
            label: 'all time',
            from: undefined,
            expectedScans: 11,
            ugandaScans: 5,
        },
    ])(
        'reconciles five programs for $label after writing and reading the XLSX bytes',
        async ({ from, expectedScans, ugandaScans }) => {
            const range = { from, to: '2026-09' };
            const progress: ProgressDashboard = {
                devices: [],
                ...buildProgress(data, range),
                programs: data.map(row => row.program),
                selectedProgramIds: [1, 2, 3, 4, 6],
                failedProgramIds: [],
                setupProgramIds: [],
            };
            const workbook = new ExcelJS.Workbook();
            await workbook.xlsx.load(
                await buildProgressReport(
                    progress,
                    buildSpecimenBreakdown(data, {
                        from: progress.from,
                        to: progress.to,
                    }),
                    GENERATED_AT,
                ).xlsx.writeBuffer(),
            );
            expect(workbook.worksheets.map(sheet => sheet.name)).toEqual([
                'Summary',
                'Monthly scans',
                'Areas',
                'Species',
            ]);

            const byCountry = rowsUnder(
                workbook.getWorksheet('Summary')!,
                'Country',
            );
            expect(byCountry.map(row => row.slice(0, 2))).toEqual([
                ['Cameroon', 1],
                ['Colombia', 3],
                ['Ghana', 2],
                ['Kenya', 0],
                ['Uganda', ugandaScans],
                ['Total', expectedScans],
            ]);
            expect(byCountry.at(-1)?.[1]).toBe(progress.uniqueScans);

            const monthly = rowsUnder(
                workbook.getWorksheet('Monthly scans')!,
                'Month',
            );
            expect(monthly.slice(0, -1).map(row => row.at(-1))).toEqual(
                progress.monthly.map(month => month.uniqueScans),
            );
            expect(monthly.at(-1)?.at(-1)).toBe(expectedScans);

            const areas = rowsUnder(workbook.getWorksheet('Areas')!, 'Country');
            expect(areas.reduce((sum, row) => sum + Number(row[6]), 0)).toBe(
                expectedScans,
            );
            expect(areas.some(row => row[1] === 'Other')).toBe(false);
            expect(areas.find(row => row[0] === 'Cameroon')).toEqual([
                'Cameroon',
                'Garoua',
                'Health district',
                'Aug 2026',
                '15 Sept 2026',
                2,
                1,
                1,
                2,
            ]);
        },
    );
});
