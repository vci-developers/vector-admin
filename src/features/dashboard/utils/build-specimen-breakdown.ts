import { prepareProgressData, stakeholderSpeciesName } from './build-progress';
import type { ProgressProgramData } from './build-progress';
import type { ResolvedRange } from './resolve-reporting-range';

/**
 * One country's specimens of one species, split by sex and, for females, by
 * abdomen status. Null where the field can never apply (VectorCam's N/A): sex
 * and abdomen of a non-mosquito or a calibration specimen.
 */
export type SpecimenBreakdownRow = {
    country: string;
    /** Null for calibration specimens, which have no species. */
    species: string | null;
    specimens: number;
    sex: { female: number; male: number; unknown: number } | null;
    /** Females only. */
    abdomen: {
        unfed: number;
        fullyFed: number;
        gravid: number;
        unknown: number;
    } | null;
};

const isMosquito = (species: string | null) =>
    species !== null &&
    species.toLowerCase().replace(/[\s_-]/g, '') !== 'nonmosquito';

const normalized = (value: string | null | undefined) =>
    value
        ?.trim()
        .toLowerCase()
        .replace(/[\s_-]+/g, ' ') ?? '';

/**
 * Specimens per country and species in the period, from the same sessions as
 * the dashboard: most specimens first within a country, calibration last.
 */
export function buildSpecimenBreakdown(
    programs: ProgressProgramData[],
    range: ResolvedRange,
): SpecimenBreakdownRow[] {
    const rows = new Map<string, SpecimenBreakdownRow>();
    for (const { program, sessions, groupsBySession } of prepareProgressData(
        programs,
        range,
    ).programs) {
        for (const session of sessions) {
            for (const group of groupsBySession.get(session.sessionId) ?? []) {
                const species = stakeholderSpeciesName(group.species);
                const key = `${program.country}\u0000${species ?? ''}`;
                const mosquito = isMosquito(species);
                const row = rows.get(key) ?? {
                    country: program.country,
                    species,
                    specimens: 0,
                    sex: mosquito ? { female: 0, male: 0, unknown: 0 } : null,
                    abdomen: mosquito
                        ? { unfed: 0, fullyFed: 0, gravid: 0, unknown: 0 }
                        : null,
                };
                rows.set(key, row);
                row.specimens += group.count;
                if (!row.sex || !row.abdomen) continue;
                const sex = normalized(group.sex);
                if (sex === 'female') {
                    row.sex.female += group.count;
                    const abdomen = normalized(group.abdomenStatus);
                    if (abdomen === 'unfed') row.abdomen.unfed += group.count;
                    else if (abdomen === 'fully fed')
                        row.abdomen.fullyFed += group.count;
                    else if (abdomen === 'gravid')
                        row.abdomen.gravid += group.count;
                    else row.abdomen.unknown += group.count;
                } else if (sex === 'male') row.sex.male += group.count;
                else row.sex.unknown += group.count;
            }
        }
    }
    return [...rows.values()].sort(
        (a, b) =>
            a.country.localeCompare(b.country) ||
            Number(a.species === null) - Number(b.species === null) ||
            b.specimens - a.specimens ||
            (a.species ?? '').localeCompare(b.species ?? ''),
    );
}
