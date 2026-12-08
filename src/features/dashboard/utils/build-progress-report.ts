import type {
    ProgressDashboard,
    ProgressDistrict,
} from '@/api/progress/validation/progress-schema';
import { UNKNOWN_DISTRICT } from './build-progress';
import type { SpecimenBreakdownRow } from './build-specimen-breakdown';
import { monthsInRange } from './month-key';
import ExcelJS from 'exceljs';

const GREEN = 'FF1F5F4A';
const LIGHT = 'FFEAF3EF';
const BAND = 'FFF7FAF8';
const GREY = 'FF6B7280';
const BORDER = 'FFD5E3DC';
const FONT = { name: 'Calibri', size: 11 };
const NOT_APPLICABLE = '–';
const CALIBRATION = 'Calibration specimens';

type Cell = string | number | null;

const solid = (argb: string): ExcelJS.Fill => ({
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb },
});

/** "2026-01" as "Jan 2026". */
function monthLabel(month: string): string {
    const [year, index] = month.split('-').map(Number);
    return new Date(Date.UTC(year, index - 1)).toLocaleString('en-GB', {
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
    });
}

const dayLabel = (time: number) =>
    new Date(time).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
    });

const sum = (values: (number | null | undefined)[]) =>
    values.reduce<number>((total, value) => total + (value ?? 0), 0);

/** The name a reporting area's level goes by in its country. */
function areaType(district: ProgressDistrict): string {
    if (district.name === UNKNOWN_DISTRICT) return NOT_APPLICABLE;
    switch (district.country) {
        case 'Kenya':
            return district.parentKey === null ? 'County' : 'Sub-county';
        case 'Burundi':
        case 'Cameroon':
            return 'Health district';
        case 'Colombia':
            return 'Department';
        default:
            return 'District';
    }
}

function addTitle(sheet: ExcelJS.Worksheet, title: string, subtitle: string) {
    const titleRow = sheet.addRow([title]);
    titleRow.font = { ...FONT, bold: true, size: 16, color: { argb: GREEN } };
    titleRow.height = 26;
    sheet.addRow([subtitle]).font = {
        ...FONT,
        italic: true,
        color: { argb: GREY },
    };
    sheet.addRow([]);
}

function addCaption(sheet: ExcelJS.Worksheet, caption: string) {
    sheet.addRow([]);
    sheet.addRow([caption]).font = {
        ...FONT,
        bold: true,
        size: 12,
        color: { argb: GREEN },
    };
}

type TableOptions = {
    /** 1-based column where numbers start; earlier columns are labels. */
    numbersFrom: number;
    /** A last row adding up every number column. */
    totals?: boolean;
    /** Freeze the header and label columns (one table per sheet). */
    freeze?: boolean;
    /** Wrap the label columns' text. */
    wrap?: boolean;
    /** A line above the first row of each new value in column 1. */
    groupLines?: boolean;
};

/** A table: a green header, banded rows, and optionally a totals row. */
function addTable(
    sheet: ExcelJS.Worksheet,
    header: string[],
    rows: Cell[][],
    options: TableOptions,
): void {
    const { numbersFrom } = options;
    const headerRow = sheet.addRow(header);
    headerRow.height = 22;
    headerRow.eachCell((cell, column) => {
        cell.font = { ...FONT, bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = solid(GREEN);
        cell.alignment = {
            vertical: 'middle',
            horizontal: column >= numbersFrom ? 'right' : 'left',
            wrapText: true,
        };
    });
    rows.forEach((values, index) => {
        const row = sheet.addRow(values);
        const newGroup =
            options.groupLines && index > 0 && values[0] !== rows[index - 1][0];
        for (let column = 1; column <= header.length; column++) {
            const cell = row.getCell(column);
            cell.font =
                cell.value === NOT_APPLICABLE
                    ? { ...FONT, color: { argb: GREY } }
                    : FONT;
            if (index % 2) cell.fill = solid(BAND);
            cell.border = {
                top: newGroup
                    ? { style: 'thin', color: { argb: GREEN } }
                    : undefined,
                bottom: { style: 'thin', color: { argb: BORDER } },
            };
            if (column >= numbersFrom) {
                cell.numFmt = '#,##0';
                cell.alignment = { horizontal: 'right' };
            } else if (options.wrap) {
                cell.alignment = { wrapText: true, vertical: 'top' };
            }
        }
    });
    if (options.totals) {
        const totals = header.map((_, index) => {
            const column = index + 1;
            if (column === 1) return 'Total';
            if (column < numbersFrom) return null;
            const values = rows.map(row => row[index]);
            return values.some(value => typeof value === 'number')
                ? sum(values.map(v => (typeof v === 'number' ? v : null)))
                : null;
        });
        const row = sheet.addRow(totals);
        for (let column = 1; column <= header.length; column++) {
            const cell = row.getCell(column);
            cell.font = { ...FONT, bold: true };
            cell.fill = solid(LIGHT);
            cell.border = { top: { style: 'thin', color: { argb: GREEN } } };
            if (column >= numbersFrom) {
                cell.numFmt = '#,##0';
                cell.alignment = { horizontal: 'right' };
            }
        }
    }
    if (options.freeze)
        sheet.views = [
            {
                state: 'frozen',
                ySplit: headerRow.number,
                xSplit: numbersFrom - 1,
                showGridLines: false,
            },
        ];
}

function setWidths(sheet: ExcelJS.Worksheet, widths: number[]) {
    widths.forEach((width, index) => {
        sheet.getColumn(index + 1).width = width;
    });
}

/**
 * The Stakeholder export: a Summary, scans per month, one row per reporting
 * area, and specimens by species, sex and abdomen status. Observations only;
 * rollout plans stay on the dashboard.
 */
export function buildProgressReport(
    progress: ProgressDashboard,
    specimens: SpecimenBreakdownRow[],
    generatedAt: number,
): ExcelJS.Workbook {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'VectorCam';
    workbook.created = new Date(generatedAt);
    workbook.modified = new Date(generatedAt);

    const selected = new Set(progress.selectedProgramIds);
    const programs = progress.programs.filter(program =>
        selected.has(program.programId),
    );
    const countryOf = new Map(
        programs.map(program => [program.programId, program.country]),
    );
    const countries = [
        ...new Set(programs.map(program => program.country)),
    ].toSorted();
    const byCountry = <T extends { programId: number }>(
        rows: T[],
        country: string,
    ) => rows.filter(row => countryOf.get(row.programId) === country);
    const districtsOf = (country: string) =>
        progress.districts.filter(district => district.country === country);
    const months = monthsInRange(progress.from, progress.to);
    const period =
        progress.from === progress.to
            ? monthLabel(progress.to)
            : `${monthLabel(progress.from)} – ${monthLabel(progress.to)}`;
    const asOf = `data as of ${dayLabel(progress.lastUpdatedAt ?? generatedAt)}`;

    // Summary
    const summary = workbook.addWorksheet('Summary', {
        views: [{ showGridLines: false }],
    });
    addTitle(summary, 'VectorCam in the field', `${period} · ${asOf}`);
    addCaption(summary, 'By country');
    addTable(
        summary,
        [
            'Country',
            'Scans',
            'Specimens',
            'Reporting areas',
            'Sentinel sites',
            `Active devices (${monthLabel(progress.to)})`,
        ],
        countries.map(country => {
            const devices = byCountry(progress.devices, country);
            return [
                country,
                sum(
                    byCountry(progress.scansByProgram, country).map(
                        r => r.scans,
                    ),
                ),
                sum(
                    byCountry(progress.scansByProgram, country).map(
                        r => r.specimens,
                    ),
                ),
                districtsOf(country).filter(d => d.name !== UNKNOWN_DISTRICT)
                    .length,
                sum(
                    byCountry(progress.sentinelSitesByProgram, country).map(
                        r => r.count,
                    ),
                ),
                devices.some(row => row.active !== null)
                    ? sum(devices.map(row => row.active))
                    : null,
            ];
        }),
        { numbersFrom: 2, totals: true },
    );
    addCaption(summary, 'Specimens by species');
    addTable(
        summary,
        ['Species', 'Specimens'],
        progress.species.map(row => [row.name ?? CALIBRATION, row.specimens]),
        { numbersFrom: 2, totals: true },
    );
    addCaption(summary, 'What the figures mean');
    const definitions = summary.rowCount + 2;
    addTable(
        summary,
        ['Term', 'Meaning'],
        [
            [
                'Scan',
                'One photo of a specimen. Several photos of one specimen count as several scans.',
            ],
            [
                'Reporting area',
                'District in Uganda and Ghana, sub-county in Kenya, health district in Cameroon and Burundi, department in Colombia.',
            ],
            [
                'Sentinel site',
                'A collection site that sent data in the period. Repeat visits count once.',
            ],
            [
                'Calibration specimens',
                'Specimens with no species: reference specimens used to check devices, not field catches.',
            ],
            [
                'Active devices',
                "The rollout plan's device count for the period's last month.",
            ],
        ],
        { numbersFrom: 99, wrap: true },
    );
    for (let n = definitions; n <= summary.rowCount; n++)
        summary.mergeCells(n, 2, n, 6);
    setWidths(summary, [24, 16, 16, 18, 16, 24]);

    // Monthly scans
    const monthly = workbook.addWorksheet('Monthly scans');
    addTitle(monthly, 'Scans per month', `${period} · by country`);
    addTable(
        monthly,
        ['Month', ...countries, 'All countries'],
        months.map(month => {
            const scans = countries.map(country =>
                sum(
                    districtsOf(country).map(
                        district =>
                            district.monthly.find(row => row.month === month)
                                ?.uniqueScans,
                    ),
                ),
            );
            return [monthLabel(month), ...scans, sum(scans)];
        }),
        { numbersFrom: 2, totals: true, freeze: true },
    );
    setWidths(monthly, [14, ...countries.map(() => 13), 15]);

    // Areas
    const areas = workbook.addWorksheet('Areas');
    addTitle(areas, 'Reporting areas', `${period} · one row per area`);
    addTable(
        areas,
        [
            'Country',
            'Area',
            'Area type',
            'Reporting since',
            'Latest data',
            'Months reporting',
            'Scans',
            'Specimens',
            'Sentinel sites',
        ],
        countries.flatMap(country =>
            districtsOf(country)
                .toSorted(
                    (a, b) =>
                        Number(a.name === UNKNOWN_DISTRICT) -
                            Number(b.name === UNKNOWN_DISTRICT) ||
                        b.uniqueScans - a.uniqueScans ||
                        a.name.localeCompare(b.name),
                )
                .map(district => [
                    country,
                    district.name,
                    areaType(district),
                    district.reportingMonths[0]
                        ? monthLabel(district.reportingMonths[0])
                        : NOT_APPLICABLE,
                    district.latestReceivedAt === null
                        ? NOT_APPLICABLE
                        : dayLabel(district.latestReceivedAt),
                    district.reportingMonths.length,
                    district.uniqueScans,
                    district.uniqueSpecimens,
                    sum(district.sentinelSitesByProgram.map(row => row.count)),
                ]),
        ),
        { numbersFrom: 6, freeze: true, groupLines: true },
    );
    setWidths(areas, [12, 22, 16, 16, 14, 17, 10, 11, 14]);

    // Species
    const species = workbook.addWorksheet('Species');
    addTitle(
        species,
        'Specimens by species, sex and abdomen status',
        `${period} · one row per country and species · abdomen status is for females only`,
    );
    addTable(
        species,
        [
            'Country',
            'Species',
            'Specimens',
            'Female',
            'Male',
            'Sex unknown',
            'Unfed',
            'Fully fed',
            'Gravid',
            'Abdomen unknown',
        ],
        specimens
            .filter(row => countries.includes(row.country))
            .map(row => [
                row.country,
                row.species ?? CALIBRATION,
                row.specimens,
                ...(row.sex
                    ? [row.sex.female, row.sex.male, row.sex.unknown]
                    : [NOT_APPLICABLE, NOT_APPLICABLE, NOT_APPLICABLE]),
                ...(row.abdomen
                    ? [
                          row.abdomen.unfed,
                          row.abdomen.fullyFed,
                          row.abdomen.gravid,
                          row.abdomen.unknown,
                      ]
                    : [
                          NOT_APPLICABLE,
                          NOT_APPLICABLE,
                          NOT_APPLICABLE,
                          NOT_APPLICABLE,
                      ]),
            ]),
        { numbersFrom: 3, totals: true, freeze: true, groupLines: true },
    );
    setWidths(species, [12, 24, 12, 10, 10, 13, 10, 11, 10, 18]);
    species.eachRow(row => {
        const cell = row.getCell(2);
        if (row.number > 4 && String(cell.value).startsWith('Anopheles'))
            cell.font = { ...FONT, italic: true };
    });

    return workbook;
}
