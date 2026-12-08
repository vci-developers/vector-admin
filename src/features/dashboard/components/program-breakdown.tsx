import type { Program } from '@/api/program/validation/program-schema';
import { groupRowsByCountry } from '@/features/dashboard/utils/group-rows-by-country';
import { cn } from '@/utils/cn';
import type { ReactNode } from 'react';
import BreakdownList from './breakdown-list';
import SetupInProgress from './setup-in-progress';
import styles from './progress-view.module.css';

const rowStyles = {
    coverage: {
        row: styles.coverageRow,
        country: styles.coverageCountry,
        program: styles.coverageProgram,
    },
    scan: {
        row: styles.scanRow,
        country: styles.scanCountry,
        program: styles.scanProgram,
    },
};

/**
 * A headline tile's lines, one per country with a country's several Programs
 * nested under its subtotal.
 */
export default function ProgramBreakdown<Row extends { programId: number }>({
    rows,
    programs,
    label,
    tone,
    figure,
    muted,
    inSetup,
}: {
    rows: readonly Row[];
    programs: ReadonlyMap<number, Program>;
    label: string;
    tone: keyof typeof rowStyles;
    /** The figure for one Program, or for all of a country's Programs. */
    figure: (rows: readonly Row[]) => ReactNode;
    /** Rows shown greyed out, e.g. a Program with no data in the period. */
    muted?: (row: Row) => boolean;
    /** Programs still being set up: listed last, under their own heading. */
    inSetup?: (row: Row) => boolean;
}) {
    const setupRows = inSetup ? rows.filter(inSetup) : [];
    const liveRows = inSetup ? rows.filter(row => !inSetup(row)) : rows;
    const allMuted = (group: readonly Row[]) =>
        muted !== undefined && group.every(row => muted(row));
    const classes = rowStyles[tone];

    const programName = (row: Row) => {
        const name = programs.get(row.programId)?.name;
        return (
            <p className={classes.program}>
                <span className={styles.programName} title={name}>
                    {name}
                </span>
            </p>
        );
    };

    return (
        <BreakdownList label={label}>
            {groupRowsByCountry(liveRows, programs).map(
                ({ country, rows: group }) => {
                    const heading = (
                        <p
                            className={classes.country}
                            title={country ?? undefined}
                        >
                            {country ?? 'Reporting program'}
                        </p>
                    );
                    if (group.length === 1)
                        return (
                            <li
                                className={cn(
                                    classes.row,
                                    allMuted(group) && styles.muted,
                                )}
                                key={group[0].programId}
                            >
                                <div className="min-w-0">
                                    {heading}
                                    {programName(group[0])}
                                </div>
                                {figure(group)}
                            </li>
                        );
                    return (
                        <li
                            key={country}
                            className={cn(allMuted(group) && styles.muted)}
                        >
                            <div className={classes.row}>
                                <div className="min-w-0">
                                    {heading}
                                    <p className={classes.program}>
                                        {group.length} programs
                                    </p>
                                </div>
                                {figure(group)}
                            </div>
                            <ul className={styles.countryPrograms}>
                                {group.map(row => (
                                    <li
                                        className={cn(
                                            classes.row,
                                            allMuted([row]) && styles.muted,
                                        )}
                                        key={row.programId}
                                    >
                                        <div className="min-w-0">
                                            {programName(row)}
                                        </div>
                                        {figure([row])}
                                    </li>
                                ))}
                            </ul>
                        </li>
                    );
                },
            )}
            {setupRows.length > 0 && (
                <li className={styles.setupHeading}>In setup</li>
            )}
            {groupRowsByCountry(setupRows, programs).map(
                ({ country, rows: group }) => (
                    <li
                        className={cn(classes.row, styles.setupRow)}
                        key={`setup-${country}`}
                    >
                        <div className="min-w-0">
                            <p
                                className={classes.country}
                                title={country ?? undefined}
                            >
                                {country ?? 'Reporting program'}
                            </p>
                            {group.length === 1 ? (
                                programName(group[0])
                            ) : (
                                <p className={classes.program}>
                                    {group.length} programs
                                </p>
                            )}
                        </div>
                        <SetupInProgress />
                    </li>
                ),
            )}
        </BreakdownList>
    );
}
