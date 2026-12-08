import type { ProgressDashboard } from '@/api/progress/validation/progress-schema';
import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { buildProgressReport } from './build-progress-report';
import type { SpecimenBreakdownRow } from './build-specimen-breakdown';

const GENERATED_AT = Date.UTC(2026, 9, 9, 16);
const progress: ProgressDashboard = {
    devices: [
        {
            programId: 7,
            active: 6,
            target: 12,
            targetMonth: '2027-02',
            monthly: [],
        },
    ],
    programs: [
        { programId: 7, name: 'Uganda reporting', country: 'Uganda' },
        { programId: 9, name: 'Excluded program', country: 'Ghana' },
    ],
    selectedProgramIds: [7],
    failedProgramIds: [],
    setupProgramIds: [],
    from: '2026-08',
    to: '2026-09',
    reportingLocations: 3,
    coverageByProgram: [{ programId: 7, unit: 'household', count: 3 }],
    uniqueScans: 8,
    uniqueSpecimens: 5,
    species: [
        { name: 'Anopheles gambiae', specimens: 3 },
        { name: 'Non-mosquito', specimens: 1 },
        { name: null, specimens: 1 },
    ],
    sentinelSitesByProgram: [{ programId: 7, count: 2 }],
    stephensi: [],
    scansByProgram: [{ programId: 7, scans: 8, specimens: 0 }],
    monthly: [
        { month: '2026-08', uniqueScans: 5 },
        { month: '2026-09', uniqueScans: 3 },
    ],
    lastUpdatedAt: GENERATED_AT - 60_000,
    latestReceivedAt: GENERATED_AT - 120_000,
    districts: [
        {
            key: 'uganda:gulu',
            programId: 7,
            programIds: [7],
            parentKey: null,
            country: 'Uganda',
            name: 'Gulu',
            reportingLocations: 2,
            coverageByProgram: [{ programId: 7, unit: 'household', count: 2 }],
            uniqueScans: 8,
            uniqueSpecimens: 5,
            species: [],
            speciesMonthly: [],
            reportingMonths: ['2026-08', '2026-09'],
            asOf: [],
            sentinelSitesByProgram: [{ programId: 7, count: 2 }],
            scansByProgram: [{ programId: 7, scans: 8, specimens: 0 }],
            monthly: [
                { month: '2026-08', uniqueScans: 5 },
                { month: '2026-09', uniqueScans: 3 },
            ],
            position: { latitude: 2.8, longitude: 32.3 },
            latestReceivedAt: GENERATED_AT - 120_000,
        },
        {
            key: 'uganda:lira',
            programId: 7,
            programIds: [7],
            parentKey: null,
            country: 'Uganda',
            name: 'Lira',
            reportingLocations: 1,
            coverageByProgram: [{ programId: 7, unit: 'household', count: 1 }],
            uniqueScans: 0,
            uniqueSpecimens: 0,
            species: [],
            speciesMonthly: [],
            reportingMonths: [],
            asOf: [],
            sentinelSitesByProgram: [],
            scansByProgram: [{ programId: 7, scans: 0, specimens: 0 }],
            monthly: [
                { month: '2026-08', uniqueScans: 0 },
                { month: '2026-09', uniqueScans: 0 },
            ],
            position: null,
            latestReceivedAt: null,
        },
    ],
};

const specimens: SpecimenBreakdownRow[] = [
    {
        country: 'Uganda',
        species: 'Anopheles gambiae',
        specimens: 3,
        sex: { female: 2, male: 1, unknown: 0 },
        abdomen: { unfed: 1, fullyFed: 0, gravid: 1, unknown: 0 },
    },
    {
        country: 'Uganda',
        species: 'Non-mosquito',
        specimens: 1,
        sex: null,
        abdomen: null,
    },
    {
        country: 'Uganda',
        species: null,
        specimens: 1,
        sex: null,
        abdomen: null,
    },
    {
        country: 'Ghana',
        species: 'Culex',
        specimens: 99,
        sex: { female: 99, male: 0, unknown: 0 },
        abdomen: { unfed: 99, fullyFed: 0, gravid: 0, unknown: 0 },
    },
];

/** The rows under the first header row starting with `header`, to a blank. */
function rowsUnder(sheet: ExcelJS.Worksheet, header: string) {
    let start = 0;
    sheet.eachRow(row => {
        if (!start && row.getCell(1).value === header) start = row.number + 1;
    });
    const values: ExcelJS.CellValue[][] = [];
    for (let index = start; start > 0 && index <= sheet.rowCount; index++) {
        const row = sheet.getRow(index);
        if (!row.hasValues) break;
        values.push(
            Array.from(
                (row.values as ExcelJS.CellValue[]).slice(1),
                value => value ?? null,
            ),
        );
    }
    return values;
}

async function written() {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(
        await buildProgressReport(
            progress,
            specimens,
            GENERATED_AT,
        ).xlsx.writeBuffer(),
    );
    return workbook;
}

describe('buildProgressReport', () => {
    it('has the four stakeholder sheets and no plans or internal metrics', async () => {
        const workbook = await written();
        expect(workbook.worksheets.map(sheet => sheet.name)).toEqual([
            'Summary',
            'Monthly scans',
            'Areas',
            'Species',
        ]);
        expect(
            workbook.getWorksheet('Summary')!.getRow(2).getCell(1).value,
        ).toBe('Aug 2026 – Sept 2026 · data as of 9 Oct 2026');
    });

    it('sums each selected country on the Summary, leaving out unselected programs', async () => {
        const summary = (await written()).getWorksheet('Summary')!;
        expect(rowsUnder(summary, 'Country')).toEqual([
            ['Uganda', 8, 0, 2, 2, 6],
            ['Total', 8, 0, 2, 2, 6],
        ]);
        expect(rowsUnder(summary, 'Species')).toEqual([
            ['Anopheles gambiae', 3],
            ['Non-mosquito', 1],
            ['Calibration specimens', 1],
            ['Total', 5],
        ]);
    });

    it('lays scans out by month and country with totals', async () => {
        const monthly = (await written()).getWorksheet('Monthly scans')!;
        expect(rowsUnder(monthly, 'Month')).toEqual([
            ['Aug 2026', 5, 5],
            ['Sept 2026', 3, 3],
            ['Total', 8, 8],
        ]);
    });

    it('gives each area its type, reporting dates and counts, busiest first', async () => {
        const areas = (await written()).getWorksheet('Areas')!;
        expect(rowsUnder(areas, 'Country')).toEqual([
            [
                'Uganda',
                'Gulu',
                'District',
                'Aug 2026',
                '9 Oct 2026',
                2,
                8,
                5,
                2,
            ],
            ['Uganda', 'Lira', 'District', '–', '–', 0, 0, 0, 0],
        ]);
    });

    it('splits species by sex and abdomen, with a dash where they never apply', async () => {
        const species = (await written()).getWorksheet('Species')!;
        expect(rowsUnder(species, 'Country')).toEqual([
            ['Uganda', 'Anopheles gambiae', 3, 2, 1, 0, 1, 0, 1, 0],
            ['Uganda', 'Non-mosquito', 1, '–', '–', '–', '–', '–', '–', '–'],
            [
                'Uganda',
                'Calibration specimens',
                1,
                '–',
                '–',
                '–',
                '–',
                '–',
                '–',
                '–',
            ],
            ['Total', null, 5, 2, 1, 0, 1, 0, 1, 0],
        ]);
    });
});
